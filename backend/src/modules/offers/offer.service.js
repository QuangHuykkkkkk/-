import { HIRING_CONFIG, OFFER_DECLINE_REASONS } from '../../config/hiring.js';
import prisma from '../../config/prisma.js';
import { getCatalogLookup } from '../../services/catalogLookup.js';
import { idempotent } from '../../services/idempotency.js';
import { createOutbox } from '../../services/notifier.js';
import ApiError from '../../utils/ApiError.js';
import { dateOnlyToDb, isIsoDate, isoDatePlus, todayIso } from '../../utils/date.js';
import { applicationStatusToApi, OFFER_STATUS_TO_API, SALARY_UNITS, salaryUnitToDb } from '../../utils/enums.js';
import { isUniqueViolation, notFound, paginate, parsePaging, toId, validationError } from '../../utils/http.js';
import { normalizeText, trimText } from '../../utils/text.js';
import { formatDateVn, formatMoney, formatSalary, salaryUnitLabel, vnParts, vnStartOfDay } from '../../utils/vnTime.js';
import { employerActor, loadEmployerApplication } from '../applications/employerApplication.service.js';
import {
  auditOffer,
  changeApplicationStatus,
  closeOpenInterviews,
  concurrentChangeError,
  isExpiringSoon,
  OFFERABLE_FROM,
  openOfferOf,
  presentOffer,
  presentOfferVersions,
  transitionNotAllowed,
} from '../applications/hiring.js';
import { employerContext, jobSlug, resolveContent, rowToContent, scheduleSummary } from '../jobs/job.presenter.js';
import { ensureStudentProfile } from '../students/student.service.js';
import * as jobRepo from '../jobs/job.repository.js';
import { notifySavedStudents } from '../jobs/takedown.js';
import * as repo from './offer.repository.js';

/**
 * Đề nghị nhận việc (Đợt 3 — Bước 3).
 * - Nội dung bất biến sau khi gửi; sửa = phiên bản mới, bản cũ SUPERSEDED.
 * - Mỗi đơn tối đa 1 đề nghị đang mở. "Đã tuyển" CHỈ xảy ra khi sinh viên chấp nhận.
 */

export const NOTES = Object.freeze({
  schedule: 'Đây là thời gian dự kiến, không phải phân ca.',
  confirmSend: 'Sau khi gửi, nội dung không sửa trực tiếp được. Muốn thay đổi, bạn sẽ gửi phiên bản mới.',
  revise: 'Ứng viên sẽ nhận phiên bản mới và phải phản hồi lại từ đầu.',
  hired: 'Các bước tiếp theo bạn trao đổi trực tiếp với nhà tuyển dụng.',
});

const offerNotFound = () => notFound('Không tìm thấy đề nghị nhận việc');

// ---------------- Kiểm tra dữ liệu ----------------

/** "25.000" | "25000" | 25000 → 25000 */
const parseAmount = (value) => {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  const digits = String(value ?? '').replace(/[.\s,_đ]/g, '');
  return /^\d{1,12}$/.test(digits) ? Number(digits) : null;
};

const requireText = (fields, key, value, max, label) => {
  const text = trimText(value);
  if (!text) fields[key] = `Vui lòng nhập ${label}`;
  else if (text.length > max) fields[key] = `${label[0].toUpperCase()}${label.slice(1)} tối đa ${max} ký tự`;
  return text;
};

const optionalText = (fields, key, value, max, label) => {
  const text = trimText(value);
  if (text.length > max) fields[key] = `${label} tối đa ${max} ký tự`;
  return text;
};

export const parseOfferBody = (body = {}) => {
  const fields = {};
  const positionTitle = requireText(fields, 'positionTitle', body.positionTitle, 200, 'vị trí');
  const salaryAmount = parseAmount(body.salaryAmount);
  if (!salaryAmount || salaryAmount <= 0) fields.salaryAmount = 'Vui lòng nhập mức lương hợp lệ';
  const salaryUnit = SALARY_UNITS.includes(body.salaryUnit) ? body.salaryUnit : null;
  if (!salaryUnit) fields.salaryUnit = 'Vui lòng chọn đơn vị lương';
  const salaryNote = optionalText(fields, 'salaryNote', body.salaryNote, 200, 'Hình thức trả lương');
  const workLocation = requireText(fields, 'workLocation', body.workLocation, 500, 'địa điểm làm việc');
  const startDate = body.startDate;
  if (!isIsoDate(startDate)) fields.startDate = 'Vui lòng chọn ngày bắt đầu dự kiến';
  else if (startDate <= todayIso()) fields.startDate = 'Ngày bắt đầu phải sau hôm nay';
  const scheduleNote = requireText(fields, 'scheduleNote', body.scheduleNote, HIRING_CONFIG.offerScheduleNoteMax, 'thời gian làm việc dự kiến');
  const content = requireText(fields, 'content', body.content, HIRING_CONFIG.offerContentMax, 'nội dung đề nghị');
  const conditionsNote = optionalText(fields, 'conditionsNote', body.conditionsNote, HIRING_CONFIG.offerConditionsMax, 'Điều kiện');
  const days = body.expiresInDays === undefined || body.expiresInDays === null || body.expiresInDays === '' ? HIRING_CONFIG.offerDefaultExpiresInDays : Number(body.expiresInDays);
  if (!Number.isInteger(days) || days < HIRING_CONFIG.offerMinExpiresInDays || days > HIRING_CONFIG.offerMaxExpiresInDays) {
    fields.expiresInDays = `Hạn phản hồi từ ${HIRING_CONFIG.offerMinExpiresInDays} đến ${HIRING_CONFIG.offerMaxExpiresInDays} ngày`;
  }
  if (Object.keys(fields).length) throw validationError(fields);
  return { positionTitle, salaryAmount, salaryUnit, salaryNote, workLocation, startDate, scheduleNote, content, conditionsNote, expiresInDays: days };
};

/** Hạn phản hồi: hết ngày (23:59:59 giờ VN) của hôm nay + N ngày */
const expiresAtFor = (days, now = new Date()) => new Date(vnStartOfDay(now, days + 1).getTime() - 1000);

const toColumns = (input) => ({
  positionTitle: input.positionTitle,
  offeredSalary: input.salaryAmount,
  salaryUnit: salaryUnitToDb(input.salaryUnit),
  salaryNote: input.salaryNote || null,
  workLocation: input.workLocation,
  startDate: dateOnlyToDb(input.startDate),
  workSchedule: input.scheduleNote,
  message: input.content,
  conditionsNote: input.conditionsNote || null,
});

// ---------------- So sánh với tin đã đăng ----------------

const jobContentOf = (jobPost, lookup) => resolveContent(rowToContent(jobPost), employerContext(jobPost.employerProfile, lookup), lookup);

const salaryRangeText = (job) => {
  if (job.salaryNegotiable) return 'Thoả thuận';
  const unit = salaryUnitLabel(job.salaryUnit);
  if (job.salaryMin && job.salaryMax && job.salaryMin !== job.salaryMax) return `${formatMoney(job.salaryMin)}–${formatMoney(job.salaryMax)} đ/${unit}`;
  return formatSalary(job.salaryMin ?? job.salaryMax, job.salaryUnit);
};

/** Trường của đề nghị khác tin đã đăng: [{ field, jobValue, offerValue, direction? }] */
export const diffFromJob = (offer, job) => {
  const diffs = [];
  const same = (a, b) => normalizeText(a ?? '') === normalizeText(b ?? '');
  if (job.title && !same(offer.positionTitle, job.title)) diffs.push({ field: 'positionTitle', jobValue: job.title, offerValue: offer.positionTitle });
  const jobMin = job.salaryMin ?? job.salaryMax;
  const jobMax = job.salaryMax ?? job.salaryMin;
  if (!job.salaryNegotiable && jobMin !== null && jobMin !== undefined && offer.salaryAmount !== null) {
    const base = { field: 'salaryAmount', jobValue: salaryRangeText(job), offerValue: formatSalary(offer.salaryAmount, offer.salaryUnit) };
    if (offer.salaryUnit !== job.salaryUnit) diffs.push({ ...base, direction: 'unit' });
    else if (offer.salaryAmount < jobMin) diffs.push({ ...base, direction: 'lower' });
    else if (offer.salaryAmount > jobMax) diffs.push({ ...base, direction: 'higher' });
  }
  if (job.salaryNote && offer.salaryNote && !same(offer.salaryNote, job.salaryNote)) diffs.push({ field: 'salaryNote', jobValue: job.salaryNote, offerValue: offer.salaryNote });
  if (job.addressText && !same(offer.workLocation, job.addressText)) diffs.push({ field: 'workLocation', jobValue: job.addressText, offerValue: offer.workLocation });
  if (job.scheduleNote && !same(offer.scheduleNote, job.scheduleNote)) diffs.push({ field: 'scheduleNote', jobValue: job.scheduleNote, offerValue: offer.scheduleNote });
  return diffs;
};

/** Cảnh báo mềm khi NTD gửi: lương thấp hơn / khác đơn vị so với tin */
const salaryWarnings = (input, job) => {
  if (job.salaryNegotiable) return [];
  const jobMin = job.salaryMin ?? job.salaryMax;
  if (jobMin === null || jobMin === undefined) return [];
  if (input.salaryUnit !== job.salaryUnit) {
    return [{ code: 'SALARY_UNIT_DIFFERENT', message: `Đơn vị lương khác tin đã đăng (${salaryRangeText(job)})` }];
  }
  if (input.salaryAmount < jobMin) {
    return [{ code: 'SALARY_BELOW_JOB', message: `Mức lương thấp hơn tin đã đăng (${formatSalary(jobMin, job.salaryUnit)})` }];
  }
  return [];
};

// ---------------- Số lượng cần tuyển / trạng thái tin ----------------

/** Tin bị Admin gỡ (ẩn) hoặc NTD bị khoá → không được gửi / nhận đề nghị */
const jobBlockedError = (jobPost) => {
  if (jobPost?.status === 'HIDDEN') return new ApiError(409, 'JOB_HIDDEN', 'Tin tuyển dụng đã bị ẩn, không thể tiếp tục tuyển qua tin này');
  if (jobPost?.employerProfile?.user?.status === 'LOCKED') {
    return new ApiError(409, 'EMPLOYER_LOCKED', 'Tài khoản nhà tuyển dụng đang bị khoá, không thể tiếp tục tuyển');
  }
  return null;
};

/** Số người đã tuyển và số đề nghị đang mở (trừ đơn đang xét) của một tin */
const hiringCountsOf = async (db, jobPostId, { excludeApplicationId = null, now = new Date() } = {}) => {
  const others = excludeApplicationId ? { NOT: { id: excludeApplicationId } } : {};
  const [hired, openOffers] = await Promise.all([
    db.application.count({ where: { jobPostId, status: 'HIRED' } }),
    db.jobOffer.count({ where: { status: 'PENDING', expiresAt: { gt: now }, application: { jobPostId, status: 'OFFERED', ...others } } }),
  ]);
  return { hired, openOffers };
};

/** Cảnh báo mềm: đã tuyển đủ / số đề nghị đang mở đã bằng số lượng cần tuyển */
const headcountWarnings = async (db, application) => {
  const headcount = application.jobPost.headcount ?? 1;
  const { hired, openOffers } = await hiringCountsOf(db, application.jobPostId ?? application.jobPost.id, { excludeApplicationId: application.id });
  if (hired >= headcount) {
    return [{ code: 'HEADCOUNT_FILLED', message: `Tin đã tuyển đủ ${headcount} người. Nhận thêm sẽ vượt số lượng cần tuyển.` }];
  }
  if (hired + openOffers >= headcount) {
    return [{ code: 'HEADCOUNT_OFFERS_REACHED', message: `Đã tuyển ${hired}/${headcount} người và còn ${openOffers} đề nghị đang chờ phản hồi — có thể vượt số lượng cần tuyển.` }];
  }
  return [];
};

/** Sau khi tuyển: đủ số lượng cần tuyển → tự đóng tin (huỷ bản sửa đang chờ duyệt) và báo NTD */
const closeJobIfFilled = async (tx, jobPostId, outbox, now) => {
  const job = await tx.jobPost.findUnique({
    where: { id: jobPostId },
    select: { id: true, title: true, status: true, headcount: true, version: true, employerProfile: { select: { userId: true } } },
  });
  if (!job || !['PUBLISHED', 'PAUSED'].includes(job.status)) return false;
  const hired = await tx.application.count({ where: { jobPostId, status: 'HIRED' } });
  if (hired < (job.headcount ?? 1)) return false;
  const reason = 'Đã tuyển đủ';
  const count = await jobRepo.bumpJob(tx, job.id, job.version, {
    status: 'CLOSED',
    closedReason: reason,
    closedAt: now,
    workingCopy: jobRepo.JSON_NULL,
  });
  if (!count) return false;
  await tx.jobPostRevision.updateMany({ where: { jobPostId: job.id, status: 'PENDING' }, data: { status: 'WITHDRAWN', decidedAt: now } });
  await jobRepo.auditJob(tx, job.id, 'job_post.status_changed', {
    from: job.status,
    metadata: { reason, hired, headcount: job.headcount, auto: true },
    actor: 'system',
  });
  await outbox.notify(tx, {
    userId: job.employerProfile.userId,
    type: 'job.closed',
    title: `Tin đã tự đóng vì tuyển đủ: ${job.title}`,
    body: `Đã tuyển ${hired}/${job.headcount} người. Tin ngừng nhận hồ sơ. Muốn tuyển thêm, hãy nhân bản tin và gửi duyệt.`,
    linkUrl: `/ntd/tin/${job.id}/sua`,
  });
  await notifySavedStudents(tx, job, outbox);
  return true;
};

/** Dữ liệu cho component OfferLetter (dùng chung: xem trước phía NTD và trang SV) */
const buildLetter = (offer, application, lookup) => {
  const employer = employerContext(application.jobPost.employerProfile, lookup);
  const job = jobContentOf(application.jobPost, lookup);
  return {
    offer,
    employer: { id: employer.id, name: employer.name, slug: employer.slug, logoUrl: employer.logoUrl, verifiedAt: employer.verifiedAt },
    job: { id: application.jobPost.id, title: application.jobPost.title, slug: jobSlug(application.jobPost.title) },
    candidate: { name: application.profileSnapshot?.fullName || '' },
    diffFromJob: diffFromJob(offer, job),
    scheduleNoteHint: NOTES.schedule,
  };
};

// ---------------- Hết hạn ----------------

/** Chuyển đề nghị quá hạn sang EXPIRED + báo NTD (chạy định kỳ và khi đọc) */
export const expireOverdueOffers = async (where = {}) => {
  const now = new Date();
  const rows = await repo.findOverdueOffers(now, where);
  for (const offer of rows) {
    const outbox = createOutbox();
    await repo.transaction(async (tx) => {
      const { count } = await tx.jobOffer.updateMany({ where: { id: offer.id, status: 'PENDING' }, data: { status: 'EXPIRED' } });
      if (!count) return;
      await auditOffer(tx, offer, offer.application, 'offer.expired', { from: 'PENDING', to: 'EXPIRED', actor: 'system' });
      const name = offer.application.profileSnapshot?.fullName || 'Ứng viên';
      await outbox.notify(tx, {
        userId: offer.application.jobPost.employerProfile.userId,
        type: 'offer.expired',
        title: `Đề nghị hết hạn: ${name}`,
        body: `${name} chưa phản hồi đề nghị "${offer.positionTitle || offer.application.jobPost.title}" (phiên bản ${offer.versionNo}) trước hạn. Bạn có thể gửi đề nghị mới hoặc từ chối ứng viên.`,
        linkUrl: `/ntd/ung-vien/${offer.applicationId}`,
        dedupeKey: `offer.expired:${offer.id}`,
      });
    });
    outbox.flush();
  }
  return rows.length;
};

// ---------------- NTD ----------------

/** GET /employer/applications/:id/offer-draft — điền sẵn từ tin (hoặc từ đề nghị đang mở khi sửa) */
export const draft = async (user, applicationIdParam) => {
  const { profile } = await employerActor(user);
  await expireOverdueOffers({ application: { id: toId(applicationIdParam) ?? 0, jobPost: { employerProfileId: profile.id } } });
  const a = await loadEmployerApplication(profile, applicationIdParam);
  const lookup = await getCatalogLookup();
  const job = jobContentOf(a.jobPost, lookup);
  const open = presentOffer(openOfferOf(a.offers));
  const fromJob = {
    positionTitle: job.title,
    salaryAmount: job.salaryNegotiable ? null : job.salaryMin ?? job.salaryMax,
    salaryUnit: job.salaryUnit,
    salaryNote: job.salaryNote,
    workLocation: job.addressText ?? '',
    startDate: null,
    scheduleNote: job.scheduleNote || scheduleSummary(job.schedules),
    content: '',
    conditionsNote: '',
    expiresInDays: HIRING_CONFIG.offerDefaultExpiresInDays,
  };
  return {
    mode: open ? 'revise' : 'new',
    canSend: OFFERABLE_FROM.includes(a.status),
    application: { id: a.id, status: applicationStatusToApi(a.status), version: a.version },
    candidate: { applicationId: a.id, name: a.profileSnapshot?.fullName || '', avatarUrl: a.profileSnapshot?.avatarUrl ?? null },
    currentOffer: open,
    nextVersionNo: Math.max(0, ...a.offers.map((o) => o.versionNo)) + 1,
    prefill: open ? { ...open, expiresInDays: HIRING_CONFIG.offerDefaultExpiresInDays } : fromJob,
    job: {
      id: a.jobPost.id,
      title: job.title,
      salaryNegotiable: job.salaryNegotiable,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      salaryUnit: job.salaryUnit,
      salaryText: salaryRangeText(job),
      salaryNote: job.salaryNote,
      addressText: job.addressText,
      scheduleNote: job.scheduleNote,
    },
    jobSchedules: job.schedules,
    limits: {
      expiresInDaysDefault: HIRING_CONFIG.offerDefaultExpiresInDays,
      expiresInDaysMin: HIRING_CONFIG.offerMinExpiresInDays,
      expiresInDaysMax: HIRING_CONFIG.offerMaxExpiresInDays,
      minStartDate: isoDatePlus(1),
    },
    notes: NOTES,
  };
};

/** POST /employer/applications/:id/offers/preview — xem trước đúng giao diện SV (không lưu) */
export const preview = async (user, applicationIdParam, body = {}) => {
  const { profile } = await employerActor(user);
  const a = await loadEmployerApplication(profile, applicationIdParam);
  const input = parseOfferBody(body);
  const lookup = await getCatalogLookup();
  const now = new Date();
  const offer = {
    id: null,
    applicationId: a.id,
    versionNo: Math.max(0, ...a.offers.map((o) => o.versionNo)) + 1,
    status: 'sent',
    ...input,
    sentAt: now,
    expiresAt: expiresAtFor(input.expiresInDays, now),
  };
  return {
    letter: buildLetter(offer, a, lookup),
    warnings: [...salaryWarnings(input, jobContentOf(a.jobPost, lookup)), ...(await headcountWarnings(prisma, a))],
  };
};

const offerChanged = (open) =>
  new ApiError(409, 'OFFER_CHANGED', 'Đề nghị vừa thay đổi, vui lòng tải lại', {
    currentOfferId: open?.id ?? null,
    currentStatus: open ? OFFER_STATUS_TO_API[open.status] : null,
  });

/**
 * POST /employer/applications/:id/offers (Idempotency-Key)
 *   { positionTitle, salaryAmount, salaryUnit, salaryNote, workLocation, startDate, scheduleNote, content, conditionsNote, expiresInDays, replacesOfferId? }
 * Đang có đề nghị mở → tạo phiên bản N+1, bản cũ "Đã được thay thế".
 * → 201 { offer, warnings, application } | 409 TRANSITION_NOT_ALLOWED | 409 OFFER_CHANGED | 422 { fields }
 */
export const create = async (user, applicationIdParam, body = {}, idempotencyKey) => {
  const ctx = await employerActor(user);
  const a = await loadEmployerApplication(ctx.profile, applicationIdParam);
  const input = parseOfferBody(body);

  return idempotent(user, idempotencyKey, `offer.create:${a.id}`, async () => {
    if (!OFFERABLE_FROM.includes(a.status)) throw transitionNotAllowed(a.status, 'Không thể gửi đề nghị ở trạng thái hiện tại');
    const blocked = jobBlockedError(a.jobPost);
    if (blocked) throw blocked;
    const now = new Date();
    const open = openOfferOf(a.offers, now);
    const replaces = toId(body.replacesOfferId);
    if (replaces && open?.id !== replaces) throw offerChanged(open);
    const versionNo = Math.max(0, ...a.offers.map((o) => o.versionNo)) + 1;
    const lookup = await getCatalogLookup();
    const warnings = [...salaryWarnings(input, jobContentOf(a.jobPost, lookup)), ...(await headcountWarnings(prisma, a))];
    const outbox = createOutbox();

    let created;
    try {
      created = await repo.transaction(async (tx) => {
        // Đề nghị quá hạn nhưng chưa được hệ thống chuyển trạng thái
        await tx.jobOffer.updateMany({ where: { applicationId: a.id, status: 'PENDING', expiresAt: { lte: now } }, data: { status: 'EXPIRED' } });
        if (open) {
          const { count } = await tx.jobOffer.updateMany({ where: { id: open.id, status: 'PENDING' }, data: { status: 'SUPERSEDED', supersededAt: now } });
          if (!count) throw offerChanged(open);
        } else if (await tx.jobOffer.count({ where: { applicationId: a.id, status: 'PENDING' } })) {
          throw offerChanged(null);
        }
        const offer = await tx.jobOffer.create({
          data: { ...toColumns(input), applicationId: a.id, versionNo, expiresAt: expiresAtFor(input.expiresInDays, now), createdById: user.id },
        });
        if (a.status !== 'OFFERED') {
          const ok = await changeApplicationStatus(tx, a, 'OFFERED', { actor: ctx.actor, note: `Gửi đề nghị phiên bản ${versionNo}`, now });
          if (!ok) throw await concurrentChangeError(tx, a.id, OFFERABLE_FROM);
        } else {
          // Sinh viên có thể vừa rút đơn (đề nghị cũ đã hết hạn / bị thu hồi) → kiểm tra trạng thái + version
          const { count } = await tx.application.updateMany({
            where: { id: a.id, status: 'OFFERED', version: a.version },
            data: { version: { increment: 1 } },
          });
          if (!count) throw await concurrentChangeError(tx, a.id, OFFERABLE_FROM);
        }
        const revised = Boolean(open);
        await auditOffer(tx, offer, a, revised ? 'offer.revised' : 'offer.sent', { to: 'PENDING' });
        await outbox.notify(tx, {
          userId: a.studentProfile.userId,
          type: revised ? 'offer.revised' : 'offer.sent',
          title: revised ? `Đề nghị phiên bản mới: ${input.positionTitle}` : `Bạn nhận được đề nghị nhận việc: ${input.positionTitle}`,
          body: `${ctx.profile.companyName} ${revised ? 'đã gửi phiên bản mới của đề nghị' : 'gửi bạn đề nghị nhận việc'} (phiên bản ${versionNo}). Hạn phản hồi: ${formatDateVn(offer.expiresAt)}.`,
          linkUrl: `/sinh-vien/de-nghi/${offer.id}`,
          email: {
            vars: {
              tenUngVien: a.profileSnapshot?.fullName || 'bạn',
              tenNTD: ctx.profile.companyName,
              tenViec: input.positionTitle,
              loiMo: revised ? 'đã gửi phiên bản mới của đề nghị nhận việc' : 'gửi bạn đề nghị nhận việc',
              phienBan: versionNo,
              mucLuong: formatSalary(input.salaryAmount, input.salaryUnit),
              ngayBatDau: formatDateVn(input.startDate),
              hanPhanHoi: `${formatDateVn(offer.expiresAt)} ${vnParts(offer.expiresAt).hhmm}`,
            },
          },
        });
        return offer;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw offerChanged(null);
      throw error;
    }
    outbox.flush();
    return { offer: presentOffer(created), warnings, application: { id: a.id, status: 'offered' } };
  });
};

const loadEmployerOffer = async (profile, idParam) => {
  const id = toId(idParam);
  const offer = id ? await repo.findEmployerOffer(id, profile.id) : null;
  if (!offer) throw offerNotFound();
  return offer;
};

/** POST /employer/offers/:id/revoke { reason } (Idempotency-Key) — đơn giữ nguyên trạng thái */
export const revoke = async (user, idParam, body = {}, idempotencyKey) => {
  const { profile } = await employerActor(user);
  const offer = await loadEmployerOffer(profile, idParam);
  const reason = trimText(body.reason);
  if (!reason) throw validationError({ reason: 'Vui lòng nhập lý do thu hồi' });
  if (reason.length > HIRING_CONFIG.revokeReasonMax) throw validationError({ reason: `Lý do tối đa ${HIRING_CONFIG.revokeReasonMax} ký tự` });

  return idempotent(user, idempotencyKey, `offer.revoke:${offer.id}`, async () => {
    const now = new Date();
    if (offer.status !== 'PENDING' || (offer.expiresAt && offer.expiresAt <= now)) throw offerNotOpen(offer);
    const outbox = createOutbox();
    await repo.transaction(async (tx) => {
      const { count } = await tx.jobOffer.updateMany({
        where: { id: offer.id, status: 'PENDING' },
        data: { status: 'WITHDRAWN', revokedReason: reason, revokedAt: now },
      });
      if (!count) throw offerNotOpen(await repo.findOffer(offer.id, tx));
      await tx.application.update({ where: { id: offer.applicationId }, data: { version: { increment: 1 } } });
      await auditOffer(tx, offer, offer.application, 'offer.revoked', { from: 'PENDING', to: 'WITHDRAWN', metadata: { reason } });
      await outbox.notify(tx, {
        userId: offer.application.studentProfile.userId,
        type: 'offer.revoked',
        title: `Đề nghị đã được thu hồi: ${offer.positionTitle}`,
        body: `${profile.companyName} đã thu hồi đề nghị (phiên bản ${offer.versionNo}). Lý do: ${reason}`,
        linkUrl: `/sinh-vien/de-nghi/${offer.id}`,
      });
    });
    outbox.flush();
    const updated = await repo.findOffer(offer.id);
    return { offer: presentOffer(updated), application: { id: offer.applicationId, status: applicationStatusToApi(updated.application.status) } };
  });
};

const EMPLOYER_TABS = Object.freeze({
  pending: ['PENDING'],
  accepted: ['ACCEPTED'],
  declined: ['DECLINED'],
  expired: ['EXPIRED'],
  revoked: ['WITHDRAWN'],
});

/** GET /employer/offers?tab=pending|accepted|declined|expired|revoked&page=&pageSize= */
export const list = async (user, query = {}) => {
  const { profile } = await employerActor(user);
  await expireOverdueOffers({ application: { jobPost: { employerProfileId: profile.id } } });
  const tab = EMPLOYER_TABS[query.tab] ? query.tab : 'pending';
  const [rows, byStatus] = await Promise.all([repo.listEmployerOffers(profile.id, EMPLOYER_TABS[tab]), repo.countEmployerOffersByStatus(profile.id)]);
  const now = new Date();
  const items = rows.map((o) => ({
    id: o.id,
    versionNo: o.versionNo,
    status: OFFER_STATUS_TO_API[o.status],
    candidate: { applicationId: o.application.id, name: o.application.profileSnapshot?.fullName || '', avatarUrl: o.application.profileSnapshot?.avatarUrl ?? null },
    job: { id: o.application.jobPost.id, title: o.application.jobPost.title },
    positionTitle: o.positionTitle,
    salaryAmount: o.offeredSalary === null ? null : Number(o.offeredSalary),
    salaryUnit: o.salaryUnit?.toLowerCase() ?? null,
    sentAt: o.createdAt,
    expiresAt: o.expiresAt,
    expiringSoon: o.status === 'PENDING' && isExpiringSoon(o.expiresAt, now),
    respondedAt: o.respondedAt,
  }));
  return {
    tab,
    counts: Object.fromEntries(Object.entries(EMPLOYER_TABS).map(([k, statuses]) => [k, statuses.reduce((n, s) => n + (byStatus.get(s) ?? 0), 0)])),
    ...paginate(items, parsePaging(query, { defaultSize: 20, maxSize: 100 })),
  };
};

/** GET /employer/applications/:id/offers — các phiên bản (mới nhất ở đầu), kèm changedFields so với bản trước */
export const versions = async (user, applicationIdParam) => {
  const { profile } = await employerActor(user);
  const a = await loadEmployerApplication(profile, applicationIdParam);
  return presentOfferVersions(a.offers);
};

const employerOfferActions = (offer, now = new Date()) =>
  offer.status === 'PENDING' && (!offer.expiresAt || offer.expiresAt > now) && offer.application.status === 'OFFERED' ? ['revise', 'revoke'] : [];

/** GET /employer/offers/:id — nội dung bất biến của một phiên bản */
export const employerDetail = async (user, idParam) => {
  const { profile } = await employerActor(user);
  const offer = await loadEmployerOffer(profile, idParam);
  const lookup = await getCatalogLookup();
  return {
    ...buildLetter(presentOffer(offer), offer.application, lookup),
    applicationId: offer.applicationId,
    latestOfferId: offer.application.offers[0]?.id ?? offer.id,
    allowedActions: employerOfferActions(offer),
  };
};

// ---------------- Sinh viên ----------------

const latestIdOf = (offer) => offer.application.offers[0]?.id ?? offer.id;

const offerNotOpen = (offer) =>
  new ApiError(409, 'OFFER_NOT_OPEN', 'Đề nghị vừa thay đổi', {
    currentStatus: OFFER_STATUS_TO_API[offer.status] ?? null,
    latestOfferId: latestIdOf(offer),
  });

const loadStudentOffer = async (user, idParam) => {
  const profile = await ensureStudentProfile(user.id);
  const id = toId(idParam);
  if (id) await expireOverdueOffers({ id, application: { studentProfileId: profile.id } });
  const offer = id ? await repo.findStudentOffer(id, profile.id) : null;
  if (!offer) throw offerNotFound();
  return offer;
};

const isOpen = (offer, now = new Date()) => offer.status === 'PENDING' && (!offer.expiresAt || offer.expiresAt > now);

const noticeOf = (offer) => {
  switch (offer.status) {
    case 'SUPERSEDED':
      return { kind: 'superseded', message: 'Đề nghị này đã được thay bằng phiên bản mới' };
    case 'WITHDRAWN':
      return { kind: 'revoked', message: `Nhà tuyển dụng đã thu hồi đề nghị${offer.revokedReason ? `. Lý do: ${offer.revokedReason}` : ''}` };
    case 'EXPIRED':
      return { kind: 'expired', message: 'Đề nghị đã hết hạn phản hồi' };
    case 'ACCEPTED':
      return { kind: 'accepted', message: 'Bạn đã chấp nhận đề nghị này', at: offer.respondedAt };
    case 'DECLINED':
      return { kind: 'declined', message: 'Bạn đã từ chối đề nghị này', at: offer.respondedAt };
    default:
      return null;
  }
};

/**
 * GET /student/offers/:id
 * → { offer, employer, job, diffFromJob, latestOfferId, isLatest, allowedActions: [accept, decline], notice, countdown }
 */
export const studentDetail = async (user, idParam) => {
  const offer = await loadStudentOffer(user, idParam);
  const lookup = await getCatalogLookup();
  const now = new Date();
  const latestOfferId = latestIdOf(offer);
  return {
    ...buildLetter(presentOffer(offer), offer.application, lookup),
    applicationId: offer.applicationId,
    applicationStatus: applicationStatusToApi(offer.application.status),
    latestOfferId,
    isLatest: latestOfferId === offer.id,
    allowedActions:
      isOpen(offer, now) && offer.application.status === 'OFFERED'
        ? jobBlockedError(offer.application.jobPost)
          ? ['decline']
          : ['accept', 'decline']
        : [],
    notice: noticeOf(offer),
    countdown: {
      expiresAt: offer.expiresAt,
      serverNow: now,
      expiringSoon: isOpen(offer, now) && isExpiringSoon(offer.expiresAt, now),
    },
  };
};

/**
 * POST /student/offers/:id/accept { versionNo, acknowledged: true } (Idempotency-Key)
 * → 200 { applicationId, status: 'hired' } | 409 OFFER_NOT_OPEN { currentStatus, latestOfferId } | 422 ACKNOWLEDGEMENT_REQUIRED
 */
export const accept = async (user, idParam, body = {}, idempotencyKey) => {
  if (body.acknowledged !== true) {
    throw new ApiError(422, 'ACKNOWLEDGEMENT_REQUIRED', 'Vui lòng xác nhận đã đọc kỹ nội dung đề nghị', {
      fields: { acknowledged: 'Vui lòng xác nhận đã đọc kỹ nội dung đề nghị' },
    });
  }
  const versionNo = Number(body.versionNo);
  if (!Number.isInteger(versionNo)) throw validationError({ versionNo: 'Thiếu phiên bản đề nghị' });
  const offer = await loadStudentOffer(user, idParam);

  return idempotent(user, idempotencyKey, `offer.accept:${offer.id}`, async () => {
    const now = new Date();
    if (!isOpen(offer, now) || offer.versionNo !== versionNo || offer.application.status !== 'OFFERED') throw offerNotOpen(offer);
    const blocked = jobBlockedError(offer.application.jobPost);
    if (blocked) throw blocked;
    const name = offer.application.profileSnapshot?.fullName || 'Ứng viên';
    const actor = { id: user.id, role: 'student', name };
    const outbox = createOutbox();
    await repo.transaction(async (tx) => {
      const { count } = await tx.jobOffer.updateMany({
        where: { id: offer.id, status: 'PENDING', expiresAt: { gt: now } },
        data: { status: 'ACCEPTED', respondedAt: now },
      });
      if (!count) throw offerNotOpen(await repo.findOffer(offer.id, tx));
      // Kiểm tra lại trong transaction: tin có thể vừa bị Admin ẩn / NTD vừa bị khoá
      const fresh = await tx.jobPost.findUnique({
        where: { id: offer.application.jobPost.id },
        select: { status: true, employerProfile: { select: { user: { select: { status: true } } } } },
      });
      const blockedNow = jobBlockedError(fresh);
      if (blockedNow) throw blockedNow;
      const ok = await changeApplicationStatus(tx, offer.application, 'HIRED', {
        actor,
        note: `Chấp nhận đề nghị phiên bản ${offer.versionNo}`,
        now,
        data: { hiredAt: now, studentSeenAt: now },
      });
      if (!ok) throw offerNotOpen(await repo.findOffer(offer.id, tx));
      await auditOffer(tx, offer, offer.application, 'offer.accepted', { from: 'PENDING', to: 'ACCEPTED' });
      await closeOpenInterviews(tx, offer.applicationId, 'Ứng viên đã nhận việc', now);
      await closeJobIfFilled(tx, offer.application.jobPost.id, outbox, now);
      const employer = offer.application.jobPost.employerProfile;
      await outbox.notify(tx, {
        userId: employer.userId,
        type: 'offer.accepted',
        title: `${name} đã chấp nhận đề nghị`,
        body: `${name} đã chấp nhận đề nghị "${offer.positionTitle}" (phiên bản ${offer.versionNo}). Đơn chuyển sang Đã tuyển.`,
        linkUrl: `/ntd/ung-vien/${offer.applicationId}`,
        email: {
          vars: {
            tenNTD: employer.companyName,
            tenUngVien: name,
            tenViec: offer.positionTitle,
            phienBan: offer.versionNo,
            ngayBatDau: offer.startDate ? formatDateVn(offer.startDate.toISOString().slice(0, 10)) : '—',
            thoiGian: `${formatDateVn(now)} ${vnParts(now).hhmm}`,
          },
        },
      });
    });
    outbox.flush();
    return { applicationId: offer.applicationId, status: 'hired', offerId: offer.id };
  });
};

/** POST /student/offers/:id/decline { reasonCode?: other_job|schedule|salary|other, reason? } (Idempotency-Key) */
export const decline = async (user, idParam, body = {}, idempotencyKey) => {
  const code = body.reasonCode ?? null;
  if (code !== null && !Object.hasOwn(OFFER_DECLINE_REASONS, code)) throw validationError({ reasonCode: 'Lý do không hợp lệ' });
  const text = trimText(body.reason);
  if (text.length > 500) throw validationError({ reason: 'Lý do tối đa 500 ký tự' });
  const reason = [code ? OFFER_DECLINE_REASONS[code] : null, text].filter(Boolean).join(' — ') || null;
  const offer = await loadStudentOffer(user, idParam);

  return idempotent(user, idempotencyKey, `offer.decline:${offer.id}`, async () => {
    const now = new Date();
    if (!isOpen(offer, now) || offer.application.status !== 'OFFERED') throw offerNotOpen(offer);
    const name = offer.application.profileSnapshot?.fullName || 'Ứng viên';
    const outbox = createOutbox();
    await repo.transaction(async (tx) => {
      const { count } = await tx.jobOffer.updateMany({
        where: { id: offer.id, status: 'PENDING', expiresAt: { gt: now } },
        data: { status: 'DECLINED', respondedAt: now, responseNote: reason },
      });
      if (!count) throw offerNotOpen(await repo.findOffer(offer.id, tx));
      const ok = await changeApplicationStatus(tx, offer.application, 'OFFER_DECLINED', {
        actor: { id: user.id, role: 'student', name },
        note: reason ?? 'Từ chối đề nghị',
        now,
        data: { studentSeenAt: now },
      });
      if (!ok) throw offerNotOpen(await repo.findOffer(offer.id, tx));
      await auditOffer(tx, offer, offer.application, 'offer.declined', { from: 'PENDING', to: 'DECLINED', metadata: { reason } });
      await closeOpenInterviews(tx, offer.applicationId, 'Ứng viên đã từ chối đề nghị', now);
      await outbox.notify(tx, {
        userId: offer.application.jobPost.employerProfile.userId,
        type: 'offer.declined',
        title: `${name} đã từ chối đề nghị`,
        body: `${name} đã từ chối đề nghị "${offer.positionTitle}" (phiên bản ${offer.versionNo}).${reason ? ` Lý do: ${reason}` : ''}`,
        linkUrl: `/ntd/ung-vien/${offer.applicationId}`,
      });
    });
    outbox.flush();
    return { applicationId: offer.applicationId, status: 'offer_declined', offerId: offer.id };
  });
};
