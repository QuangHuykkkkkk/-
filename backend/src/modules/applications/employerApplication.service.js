import { HIRING_CONFIG, REJECT_REASONS } from '../../config/hiring.js';
import { chainFromId, describeChain, getCatalogLookup } from '../../services/catalogLookup.js';
import { idempotent } from '../../services/idempotency.js';
import { createOutbox } from '../../services/notifier.js';
import { scheduleOverlap } from '../../services/schedule.js';
import { reasonBlock } from '../../services/emailTemplates.js';
import ApiError from '../../utils/ApiError.js';
import { isIsoDate } from '../../utils/date.js';
import {
  applicationStatusesFromApi,
  applicationStatusToApi,
  EMPLOYER_APPLICATION_GROUPS,
  JOB_STATUS_TO_API,
  OPEN_INTERVIEW_STATUSES,
} from '../../utils/enums.js';
import { notFound, paginate, parsePaging, toBool, toId, toIdList, validationError, versionConflict } from '../../utils/http.js';
import { normalizeText, trimText } from '../../utils/text.js';
import { addDays, vnDateTime } from '../../utils/vnTime.js';
import { ensureProfile } from '../employers/employer.service.js';
import { employerContext, jobSlug, resolveContent, rowToContent } from '../jobs/job.presenter.js';
import { recordProfileView } from '../students/privacy.service.js';
import {
  changeApplicationStatus,
  closeOpenInterviews,
  concurrentChangeError,
  employerAllowedActions,
  endNoteOf,
  openOfferOf,
  presentContact,
  presentEmployerInterview,
  presentOffer,
  presentOfferVersions,
  REJECTABLE_FROM,
  REVIEWABLE_FROM,
  transitionNotAllowed,
} from './hiring.js';
import * as repo from './employerApplication.repository.js';

/**
 * Ứng viên theo tin + chi tiết ứng viên phía NTD (Đợt 3 — Bước 1).
 * Nguyên tắc công bằng: điểm phù hợp chỉ để sắp xếp / lọc tối thiểu, không có thao tác "từ chối hàng loạt theo điểm".
 */

export const SCORE_NOTE = 'Điểm chỉ mang tính tham khảo. Hãy xem hồ sơ trước khi quyết định.';

/** NTD đang đăng nhập + thông tin người thực hiện (ghi lịch sử) */
export const employerActor = async (user) => {
  const profile = await ensureProfile(user.id);
  return { profile, actor: { id: user.id, role: 'employer', name: profile.companyName || 'Nhà tuyển dụng' } };
};

const groupOf = (status) => Object.keys(EMPLOYER_APPLICATION_GROUPS).find((g) => EMPLOYER_APPLICATION_GROUPS[g].includes(status));

// ---------------- Bộ lọc danh sách ----------------

/** "1@18:00-22:00,3@18:00-22:00" → khung giờ cần rảnh (giống bộ lọc Tìm việc) */
const parseSlotFilter = (value) =>
  String(value ?? '')
    .split(',')
    .map((t) => t.trim().match(/^([1-7])@(\d{2}:\d{2})-(\d{2}:\d{2})$/))
    .filter((m) => m && m[2] < m[3])
    .map((m) => ({ dayOfWeek: Number(m[1]), start: m[2], end: m[3] }));

/** status: nhóm (applied|reviewing|interviewing|offered|hired|closed) hoặc trạng thái API, ngăn cách dấu phẩy */
const parseStatusFilter = (value) => {
  const tokens = String(value ?? '').split(',').map((t) => t.trim()).filter(Boolean);
  const set = new Set();
  tokens.forEach((t) => {
    (EMPLOYER_APPLICATION_GROUPS[t] ?? applicationStatusesFromApi(t)).forEach((s) => set.add(s));
  });
  return set;
};

const SORTS = ['newest', 'score', 'schedule'];

const parseListQuery = (query = {}) => {
  const minScore = Number(query.minScore);
  return {
    statuses: parseStatusFilter(query.status),
    q: normalizeText(query.q ?? '').slice(0, 100),
    skills: toIdList(query.skills),
    school: normalizeText(query.school ?? '').slice(0, 100),
    districts: toIdList(query.district),
    slots: parseSlotFilter(query.slots),
    from: isIsoDate(query.from) ? vnDateTime(query.from) : null,
    to: isIsoDate(query.to) ? addDays(vnDateTime(query.to), 1) : null,
    minScore: Number.isFinite(minScore) && minScore > 0 ? Math.min(minScore, 100) : null,
    unseen: toBool(query.unseen),
    sort: SORTS.includes(query.sort) ? query.sort : 'newest',
  };
};

/** Điểm phù hợp phía NTD; null khi thiếu dữ liệu hoặc sinh viên tắt tính điểm */
const visibleScore = (a) => (a.studentProfile?.isDiscoverable === false || a.matchScore === null ? null : Number(a.matchScore));

/** Thẻ ứng viên (bảng cột / bảng dòng) */
const buildCard = (a, ctx, now) => {
  const snap = a.profileSnapshot ?? {};
  const skills = snap.skills ?? [];
  const overlap = scheduleOverlap(snap.availability ?? [], ctx.jobSchedules);
  const upcoming = a.interviews
    .filter((i) => OPEN_INTERVIEW_STATUSES.includes(i.status) && i.scheduledAt > now)
    .sort((x, y) => x.scheduledAt - y.scheduledAt)[0];
  return {
    id: a.id,
    student: { name: snap.fullName || 'Ứng viên', avatarUrl: snap.avatarUrl ?? null, school: snap.schoolName ?? '', major: snap.major ?? '' },
    matchedSkills: skills.filter((s) => ctx.jobSkillIds.has(s.skillId)).map((s) => ({ id: s.skillId, name: s.name })),
    otherSkills: skills.filter((s) => !ctx.jobSkillIds.has(s.skillId)).map((s) => ({ id: s.skillId, name: s.name })),
    scheduleOverlap: { matched: overlap.matchedSlots, total: overlap.totalSlots },
    matchScore: visibleScore(a),
    appliedAt: a.appliedAt,
    statusChangedAt: a.statusChangedAt,
    status: applicationStatusToApi(a.status),
    group: groupOf(a.status),
    unseen: !a.employerSeenAt,
    nextInterviewAt: upcoming?.scheduledAt ?? null,
    hasRescheduleRequest: a.interviews.some((i) => i.status === 'RESCHEDULE_REQUESTED'),
    allowedActions: employerAllowedActions(a, a.offers),
    version: a.version,
  };
};

const matchesFilters = (a, card, f, lookup) => {
  const snap = a.profileSnapshot ?? {};
  if (f.statuses.size && !f.statuses.has(a.status)) return false;
  if (f.unseen && !card.unseen) return false;
  if (f.q && !f.q.split(' ').every((w) => normalizeText(snap.fullName ?? '').includes(w))) return false;
  if (f.skills.length) {
    const have = new Set((snap.skills ?? []).map((s) => s.skillId));
    if (!f.skills.every((id) => have.has(id))) return false;
  }
  if (f.school && !normalizeText(`${snap.schoolName ?? ''} ${snap.major ?? ''}`).includes(f.school)) return false;
  if (f.districts.length) {
    const wanted = new Set(f.districts);
    const areas = a.studentProfile?.preferredAreas ?? [];
    const hit = areas.some((p) => wanted.has(p.locationId) || wanted.has(lookup.locations.get(p.locationId)?.parentId));
    if (!hit) return false;
  }
  if (f.slots.length && scheduleOverlap(snap.availability ?? [], f.slots).matchedSlots < f.slots.length) return false;
  if (f.from && a.appliedAt < f.from) return false;
  if (f.to && a.appliedAt >= f.to) return false;
  if (f.minScore !== null && (card.matchScore === null || card.matchScore < f.minScore)) return false;
  return true;
};

const ratio = (card) => (card.scheduleOverlap.total ? card.scheduleOverlap.matched / card.scheduleOverlap.total : -1);

const COMPARATORS = {
  newest: (a, b) => b.appliedAt - a.appliedAt || b.id - a.id,
  // Điểm null xếp cuối
  score: (a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1) || b.appliedAt - a.appliedAt || b.id - a.id,
  schedule: (a, b) => ratio(b) - ratio(a) || b.scheduleOverlap.matched - a.scheduleOverlap.matched || b.appliedAt - a.appliedAt || b.id - a.id,
};

const jobContext = (job) => ({
  jobSkillIds: new Set(job.skills.map((s) => s.skillId)),
  jobSchedules: rowToContent(job).schedules,
});

/** Các thẻ đã lọc + sắp xếp, kèm số đếm theo nhóm (không lọc) */
const filteredCards = async (job, query) => {
  const [rows, lookup] = await Promise.all([repo.listJobApplications(job.id), getCatalogLookup()]);
  const ctx = jobContext(job);
  const now = new Date();
  const counts = Object.fromEntries(Object.keys(EMPLOYER_APPLICATION_GROUPS).map((g) => [g, 0]));
  const f = parseListQuery(query);
  const cards = [];
  rows.forEach((a) => {
    const card = buildCard(a, ctx, now);
    counts[card.group] += 1;
    if (matchesFilters(a, card, f, lookup)) cards.push(card);
  });
  cards.sort(COMPARATORS[f.sort]);
  return { cards, counts, sort: f.sort, unseenCount: rows.filter((r) => !r.employerSeenAt).length };
};

const loadJob = async (profile, idParam) => {
  const id = toId(idParam);
  const job = id ? await repo.findEmployerJob(id, profile.id) : null;
  if (!job) throw notFound('Không tìm thấy tin tuyển dụng');
  return job;
};

/**
 * GET /employer/jobs/:id/applications
 *   ?status=&q=&skills=&school=&district=&slots=&from=&to=&minScore=&unseen=&sort=newest|score|schedule&page=&pageSize=
 */
export const listForJob = async (user, jobIdParam, query = {}) => {
  const { profile } = await employerActor(user);
  const job = await loadJob(profile, jobIdParam);
  const { cards, counts, sort, unseenCount } = await filteredCards(job, query);
  const paging = parsePaging(query, { defaultSize: 50, maxSize: 200 });
  return {
    job: {
      id: job.id,
      title: job.title,
      slug: jobSlug(job.title),
      status: JOB_STATUS_TO_API[job.status],
      headcount: job.headcount,
      hiredCount: counts.hired,
    },
    counts,
    unseenCount,
    ...paginate(cards, paging),
    sort,
    /** Toàn bộ id theo thứ tự đang xem — dùng cho J/K và "Ứng viên trước / tiếp" */
    orderedIds: cards.map((c) => c.id),
    scoreNote: SCORE_NOTE,
  };
};

// ---------------- Chi tiết ứng viên ----------------

export const loadEmployerApplication = async (profile, idParam, db) => {
  const id = toId(idParam);
  const application = id ? await repo.findEmployerApplication(id, profile.id, db) : null;
  if (!application) throw notFound('Không tìm thấy đơn ứng tuyển');
  return application;
};

const presentHistory = (h) => ({
  id: h.id,
  fromStatus: h.fromStatus ? applicationStatusToApi(h.fromStatus) : null,
  toStatus: applicationStatusToApi(h.toStatus),
  actor: h.actorRole,
  actorName: h.actorName,
  reason: h.note,
  createdAt: h.createdAt,
});

const lowConfidenceNote = (match) => (match && match.confidence === 'low' ? 'Hồ sơ thiếu dữ liệu, điểm kém tin cậy' : null);

/** GET /employer/applications/:id  (nhận cùng query bộ lọc của danh sách để tính nav trước / tiếp) */
export const detail = async (user, idParam, query = {}) => {
  const { profile } = await employerActor(user);
  const a = await loadEmployerApplication(profile, idParam);
  const lookup = await getCatalogLookup();
  const job = a.jobPost;
  const now = new Date();
  const snap = a.profileSnapshot ?? {};
  const jobContent = resolveContent(rowToContent(job), employerContext(job.employerProfile, lookup), lookup);
  const jobSkillIds = new Set(job.skills.map((s) => s.skillId));
  const overlap = scheduleOverlap(snap.availability ?? [], jobContent.schedules);
  const { cards, counts } = await filteredCards(job, query);
  const index = cards.findIndex((c) => c.id === a.id);
  const match = a.studentProfile?.isDiscoverable === false ? null : (a.matchDetail ?? null);
  const currentOffer = [...a.offers].reverse().find((o) => o.status !== 'SUPERSEDED') ?? null;
  const studentAreas = a.studentProfile?.preferredAreas ?? [];

  return {
    application: {
      id: a.id,
      status: applicationStatusToApi(a.status),
      group: groupOf(a.status),
      appliedAt: a.appliedAt,
      statusChangedAt: a.statusChangedAt,
      coverMessage: a.coverLetter ?? '',
      matchScore: visibleScore(a),
      seenAt: a.employerSeenAt,
      rejectionReason: a.rejectionReason,
      rejectionReasonShared: a.rejectionReasonShared,
      hiredAt: a.hiredAt,
      version: a.version,
    },
    job: {
      id: job.id,
      title: job.title,
      slug: jobSlug(job.title),
      status: JOB_STATUS_TO_API[job.status],
      headcount: job.headcount,
      hiredCount: counts.hired,
      skills: jobContent.skills,
      schedules: jobContent.schedules,
      addressText: jobContent.addressText,
    },
    /** Hồ sơ tại thời điểm ứng tuyển (bản chụp) — không chứa liên hệ */
    snapshot: {
      fullName: snap.fullName ?? '',
      avatarUrl: snap.avatarUrl ?? null,
      dateOfBirth: snap.dateOfBirth ?? null,
      schoolName: snap.schoolName ?? '',
      major: snap.major ?? '',
      bio: snap.bio ?? '',
      onlineProfileUrl: snap.onlineProfileUrl ?? '',
      skills: (snap.skills ?? []).map((s) => ({ ...s, matched: jobSkillIds.has(s.skillId) })),
      missingJobSkills: jobContent.skills.filter((s) => !(snap.skills ?? []).some((x) => x.skillId === s.id)),
      experiences: snap.experiences ?? [],
      availability: snap.availability ?? [],
      capturedAt: snap.capturedAt ?? a.appliedAt,
    },
    snapshotAt: snap.capturedAt ?? a.appliedAt,
    /** Khu vực mong muốn (hiện tại) */
    preferredAreas: studentAreas.map((p) => ({ id: p.locationId, name: describeChain(lookup.locations, chainFromId(lookup.locations, p.locationId)) })),
    contact: presentContact(a),
    match,
    matchNote: lowConfidenceNote(match),
    scoreNote: SCORE_NOTE,
    schedule: { studentAvailability: snap.availability ?? [], jobSchedules: jobContent.schedules, overlap },
    cv: snap.cv ?? (a.cv ? { id: a.cv.id, title: a.cv.title, fileId: a.cv.fileId, fileName: a.cv.file?.originalName ?? null } : null),
    cvNote: snap.cv || a.cv ? 'Lượt xem CV được ghi nhật ký' : 'Ứng viên chỉ gửi hồ sơ trực tuyến',
    interviews: a.interviews.map((i) => presentEmployerInterview(i, { applicationStatus: a.status, now })),
    nextRoundNo: Math.max(0, ...a.interviews.filter((i) => i.status !== 'CANCELLED').map((i) => i.roundNo)) + 1,
    currentOffer: presentOffer(currentOffer),
    offers: presentOfferVersions(a.offers),
    history: a.histories.map(presentHistory),
    internalNote: a.internalNote ?? '',
    internalNoteUpdatedAt: a.internalNoteUpdatedAt,
    allowedActions: employerAllowedActions(a, a.offers),
    endNote: endNoteOf(a.status),
    nav: {
      prevId: index > 0 ? cards[index - 1].id : null,
      nextId: index >= 0 && index < cards.length - 1 ? cards[index + 1].id : null,
      index: index >= 0 ? index + 1 : null,
      total: cards.length,
    },
  };
};

/**
 * NTD mở chi tiết ứng viên: ghi lượt xem hồ sơ và đánh dấu đã mở ngay ở server
 * (đơn đã mở không bị ảnh hưởng khi sinh viên đổi cài đặt chia sẻ liên hệ).
 */
export const view = async (user, idParam, query = {}) => {
  const { profile } = await employerActor(user);
  const a = await loadEmployerApplication(profile, idParam);
  if (!a.employerSeenAt) await repo.markSeen(a.id, profile.id);
  await recordProfileView({
    studentProfileId: a.studentProfileId,
    employerProfileId: profile.id,
    applicationId: a.id,
    kind: 'PROFILE',
  });
  return detail(user, a.id, query);
};

/** POST /employer/applications/:id/seen → 204 (chỉ ghi lần đầu) */
export const markSeen = async (user, idParam) => {
  const { profile } = await employerActor(user);
  const a = await loadEmployerApplication(profile, idParam);
  if (!a.employerSeenAt) await repo.markSeen(a.id, profile.id);
};

/** PUT /employer/applications/:id/note { text } — ghi chú nội bộ (tự lưu) */
export const saveNote = async (user, idParam, body = {}) => {
  const { profile } = await employerActor(user);
  const a = await loadEmployerApplication(profile, idParam);
  if (body.text !== undefined && body.text !== null && typeof body.text !== 'string') throw validationError({ text: 'Ghi chú không hợp lệ' });
  const text = trimText(body.text);
  if (text.length > HIRING_CONFIG.internalNoteMax) throw validationError({ text: `Ghi chú tối đa ${HIRING_CONFIG.internalNoteMax} ký tự` });
  const saved = await repo.saveNote(a.id, text || null);
  return { internalNote: text, internalNoteUpdatedAt: saved.internalNoteUpdatedAt };
};

// ---------------- Chuyển trạng thái (xem xét / từ chối) ----------------

const TARGETS = { reviewing: { db: 'REVIEWING', from: REVIEWABLE_FROM }, rejected: { db: 'REJECTED', from: REJECTABLE_FROM } };

/** Lý do từ chối: chọn mẫu (reasonCode) và/hoặc nhập chữ (reason) — bắt buộc */
const parseRejection = (body) => {
  const code = body.reasonCode ?? null;
  if (code !== null && !Object.hasOwn(REJECT_REASONS, code)) throw validationError({ reasonCode: 'Lý do không hợp lệ' });
  const text = trimText(body.reason);
  if (text.length > HIRING_CONFIG.rejectReasonMax) throw validationError({ reason: `Lý do tối đa ${HIRING_CONFIG.rejectReasonMax} ký tự` });
  const reason = text || (code && code !== 'other' ? REJECT_REASONS[code] : '');
  if (!reason) throw new ApiError(422, 'REASON_REQUIRED', 'Vui lòng nhập lý do từ chối', { fields: { reason: 'Vui lòng nhập lý do từ chối' } });
  return { reason, share: toBool(body.shareReasonWithStudent) };
};

/** Ghi chuyển trạng thái + thông báo trong một transaction (application đã nạp kèm jobPost, studentProfile) */
const performTransition = async (ctx, a, to, { reason, share }, outbox) => {
  const now = new Date();
  const target = TARGETS[to];
  const studentName = a.profileSnapshot?.fullName || 'bạn';
  const employerName = ctx.profile.companyName || 'Nhà tuyển dụng';
  await repo.transaction(async (tx) => {
    const ok = await changeApplicationStatus(tx, a, target.db, {
      actor: ctx.actor,
      note: to === 'rejected' ? reason : null,
      now,
      data: to === 'rejected' ? { rejectionReason: reason, rejectionReasonShared: share } : {},
    });
    if (!ok) throw await concurrentChangeError(tx, a.id, target.from);

    if (to === 'rejected') {
      await closeOpenInterviews(tx, a.id, 'Đơn ứng tuyển đã kết thúc', now);
      await tx.jobOffer.updateMany({
        where: { applicationId: a.id, status: 'PENDING' },
        data: { status: 'WITHDRAWN', revokedAt: now, revokedReason: 'Đơn ứng tuyển đã kết thúc' },
      });
      await outbox.notify(tx, {
        userId: a.studentProfile.userId,
        type: 'application.rejected',
        title: 'Cập nhật về đơn ứng tuyển của bạn',
        body: `Cảm ơn bạn đã ứng tuyển "${a.jobPost.title}". Lần này ${employerName} chưa thể tiếp tục với hồ sơ của bạn.${share ? ` Chia sẻ từ nhà tuyển dụng: ${reason}` : ''}`,
        linkUrl: `/sinh-vien/don-ung-tuyen/${a.id}`,
        email: {
          vars: { tenUngVien: studentName, tenNTD: employerName, tenViec: a.jobPost.title, lyDoBlock: share ? reasonBlock(reason) : '' },
        },
      });
    } else {
      await outbox.notify(tx, {
        userId: a.studentProfile.userId,
        type: 'application.reviewing',
        title: 'Hồ sơ của bạn đang được xem xét',
        body: `${employerName} đang xem xét đơn ứng tuyển "${a.jobPost.title}" của bạn.`,
        linkUrl: `/sinh-vien/don-ung-tuyen/${a.id}`,
      });
    }
  });
};

/**
 * POST /employer/applications/:id/transition { to: 'reviewing'|'rejected', reason?, reasonCode?, shareReasonWithStudent?, version }
 * → chi tiết đơn | 409 TRANSITION_NOT_ALLOWED { currentStatus } | 409 VERSION_CONFLICT | 422 REASON_REQUIRED
 */
export const transition = async (user, idParam, body = {}, idempotencyKey) => {
  const to = body.to;
  if (!TARGETS[to]) throw validationError({ to: 'Trạng thái đích phải là reviewing hoặc rejected' });
  const version = Number(body.version);
  if (!Number.isInteger(version)) throw validationError({ version: 'Thiếu version' });
  const rejection = to === 'rejected' ? parseRejection(body) : { reason: null, share: false };

  const ctx = await employerActor(user);
  const a = await loadEmployerApplication(ctx.profile, idParam);
  return idempotent(user, idempotencyKey, `application.transition:${a.id}:${to}`, async () => {
    if (!TARGETS[to].from.includes(a.status)) throw transitionNotAllowed(a.status);
    if (version !== a.version) throw versionConflict(a.version);
    const outbox = createOutbox();
    await performTransition(ctx, a, to, rejection, outbox);
    outbox.flush();
    return detail(user, a.id);
  });
};

/**
 * POST /employer/applications/bulk-transition { ids, to, reason?, reasonCode?, shareReasonWithStudent? }
 * Đơn không còn đủ điều kiện được bỏ qua → { succeeded: [id], skipped: [{ id, reason, currentStatus }], message }
 */
export const bulkTransition = async (user, body = {}, idempotencyKey) => {
  const to = body.to;
  if (!TARGETS[to]) throw validationError({ to: 'Trạng thái đích phải là reviewing hoặc rejected' });
  const ids = toIdList(body.ids);
  if (!ids.length) throw validationError({ ids: 'Chưa chọn đơn nào' });
  if (ids.length > HIRING_CONFIG.bulkMax) throw validationError({ ids: `Tối đa ${HIRING_CONFIG.bulkMax} đơn mỗi lần` });
  const rejection = to === 'rejected' ? parseRejection(body) : { reason: null, share: false };
  const ctx = await employerActor(user);

  return idempotent(user, idempotencyKey, `application.bulk:${to}:${[...ids].sort((x, y) => x - y).join(',')}`, async () => {
    const succeeded = [];
    const skipped = [];
    const outbox = createOutbox();
    for (const id of ids) {
      const a = await repo.findEmployerApplication(id, ctx.profile.id);
      if (!a) {
        skipped.push({ id, reason: 'not_found', currentStatus: null });
        continue;
      }
      if (!TARGETS[to].from.includes(a.status)) {
        skipped.push({ id, reason: a.status === 'WITHDRAWN' ? 'withdrawn' : 'not_allowed', currentStatus: applicationStatusToApi(a.status) });
        continue;
      }
      try {
        await performTransition(ctx, a, to, rejection, outbox);
        succeeded.push(id);
      } catch (error) {
        if (!(error instanceof ApiError) || error.statusCode !== 409) throw error;
        skipped.push({ id, reason: error.details?.currentStatus === 'withdrawn' ? 'withdrawn' : 'not_allowed', currentStatus: error.details?.currentStatus ?? null });
      }
    }
    outbox.flush();
    const withdrawn = skipped.filter((s) => s.reason === 'withdrawn').length;
    const others = skipped.length - withdrawn;
    const parts = [`Đã xử lý ${succeeded.length}/${ids.length}`];
    if (withdrawn) parts.push(`${withdrawn} đơn vừa bị ứng viên rút`);
    if (others) parts.push(`${others} đơn không còn ở trạng thái phù hợp`);
    return { succeeded, skipped, total: ids.length, message: parts.join(', ') };
  });
};

/** Dùng chung cho module phỏng vấn / đề nghị */
export { openOfferOf };
