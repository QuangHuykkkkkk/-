import { STUDENT_CONFIG } from '../../config/students.js';
import { chainNames, getCatalogLookup } from '../../services/catalogLookup.js';
import { createOutbox } from '../../services/notifier.js';
import { computeMatch, scheduleOverlap } from '../../services/schedule.js';
import ApiError from '../../utils/ApiError.js';
import { CONTACT_POLICY_TO_API, applicationStatusToApi } from '../../utils/enums.js';
import { isUniqueViolation, notFound, validationError } from '../../utils/http.js';
import { idFromSlug, trimText } from '../../utils/text.js';
import { employerContext, isEmployerVerified, jobSlug, resolveContent, rowToContent, toJobCard } from '../jobs/job.presenter.js';
import { findFullProfile } from '../students/student.repository.js';
import {
  activeCvs,
  buildProfileSnapshot,
  ensureStudentProfile,
  matchInput,
  missingRequired,
  presentCv,
  presentSlots,
} from '../students/student.service.js';
import { canReapplyAfter, JOB_STATE_MESSAGES, jobStateOf } from './application.presenter.js';
import * as repo from './application.repository.js';
import { auditApplication } from './hiring.js';

/**
 * Ứng tuyển (Đợt 2 — Bước 2): điều kiện ứng tuyển, trang xác nhận, gửi đơn.
 * Nguyên tắc: mỗi tin chỉ 1 đơn còn hiệu lực (ràng buộc unique ở CSDL); đơn lưu bản chụp hồ sơ + nội dung tin.
 */

/** Điểm phù hợp; null khi sinh viên tắt "tính điểm phù hợp" (quyền riêng tư) */
const matchOf = (full, job, lookup) =>
  full.isDiscoverable ? computeMatch(matchInput(full, lookup), jobMatchInput(job), lookup.industries) : null;

const loadJob = async (idParam) => {
  const id = idFromSlug(idParam);
  const job = id ? await repo.findJobForApply(id) : null;
  const state = jobStateOf(job);
  if (!state) throw notFound('Không tìm thấy tin tuyển dụng');
  return { job, state };
};

/**
 * Điều kiện ứng tuyển của sinh viên với tin:
 * eligible | already_applied | can_reapply | closed | expired | hidden | paused
 */
const eligibilityOf = async (studentProfileId, job, state) => {
  const active = await repo.findActiveApplication(studentProfileId, job.id);
  if (active) {
    return { state: 'already_applied', applicationId: active.id, applicationStatus: applicationStatusToApi(active.status) };
  }
  if (state !== 'open') return { state, message: JOB_STATE_MESSAGES[state] };

  const last = await repo.findLastClosedApplication(studentProfileId, job.id);
  if (!last) return { state: 'eligible' };
  if (!canReapplyAfter(last.status)) {
    return { state: 'already_applied', applicationId: last.id, applicationStatus: applicationStatusToApi(last.status) };
  }
  return {
    state: 'can_reapply',
    lastApplicationId: last.id,
    lastApplicationStatus: applicationStatusToApi(last.status),
    lastWithdrawnAt: last.withdrawnAt,
    lastClosedAt: last.statusChangedAt,
  };
};

/** GET /jobs/:id/apply-eligibility */
export const getEligibility = async (user, idParam) => {
  const profile = await ensureStudentProfile(user.id);
  const { job, state } = await loadJob(idParam);
  return { jobId: job.id, ...(await eligibilityOf(profile.id, job, state)) };
};

/** Tóm tắt tin cho cột phải trang xác nhận */
const jobSummary = (job, state, lookup) => {
  const card = toJobCard(job, lookup);
  const content = rowToContent(job);
  const employer = employerContext(job.employerProfile, lookup);
  return {
    id: job.id,
    slug: jobSlug(job.title),
    title: job.title,
    state,
    employer: { id: employer.id, name: employer.name, slug: employer.slug, logoUrl: employer.logoUrl, verifiedAt: employer.verifiedAt },
    salaryNegotiable: card.salaryNegotiable,
    salaryMin: card.salaryMin,
    salaryMax: card.salaryMax,
    salaryUnit: card.salaryUnit,
    salaryNote: content.salaryNote,
    area: chainNames(lookup.locations, { provinceId: job.provinceId, wardId: job.locationId }),
    areaText: card.areaText,
    deadline: card.deadline,
    schedules: content.schedules,
    scheduleSummary: card.scheduleSummary,
    scheduleNote: content.scheduleNote,
    skills: content.skills,
  };
};

const jobMatchInput = (job) => ({
  skills: job.skills.map((s) => ({ id: s.skillId, isRequired: s.isRequired })),
  schedules: rowToContent(job).schedules,
  wardId: job.locationId,
  provinceId: job.provinceId,
  industryId: job.industryId,
});

/** Nội dung tin tại lúc nộp (đã kèm tên danh mục, địa chỉ) */
export const buildJobSnapshot = (job, lookup) => ({
  ...resolveContent(rowToContent(job), employerContext(job.employerProfile, lookup), lookup),
  id: job.id,
  employerName: job.employerProfile.companyName,
  employerVerified: isEmployerVerified(job.employerProfile),
  capturedAt: new Date().toISOString(),
});

/**
 * GET /jobs/:id/apply-preview — dữ liệu trang xác nhận ứng tuyển.
 * Tin không còn nhận / đã có đơn: chỉ trả eligibility + tóm tắt tin (frontend hiện thông báo, không hiện form).
 */
export const getPreview = async (user, idParam) => {
  const profile = await ensureStudentProfile(user.id);
  const { job, state } = await loadJob(idParam);
  const eligibility = await eligibilityOf(profile.id, job, state);
  const lookup = await getCatalogLookup();

  if (!['eligible', 'can_reapply'].includes(eligibility.state)) {
    const employer = employerContext(job.employerProfile, lookup);
    return {
      eligibility,
      job:
        state === 'hidden'
          ? { id: job.id, slug: jobSlug(job.title), title: job.title, state, employer: { id: employer.id, name: employer.name } }
          : jobSummary(job, state, lookup),
    };
  }

  const full = await findFullProfile(profile.id);
  const availability = presentSlots(full.availabilities);
  const cvs = activeCvs(full).map(presentCv);
  const { matchedSlots, totalSlots, matchedMinutes, totalMinutes, slots } = scheduleOverlap(availability, rowToContent(job).schedules);
  return {
    eligibility,
    job: jobSummary(job, state, lookup),
    profileSummary: {
      avatarUrl: buildProfileSnapshot(full, null).avatarUrl,
      fullName: full.user.fullName ?? '',
      schoolName: full.school ?? '',
      major: full.major ?? '',
      skills: full.skills.slice(0, 5).map((s) => ({ skillId: s.skillId, name: s.skill.name, level: s.level })),
      skillCount: full.skills.length,
      experienceCount: full.experiences.length,
      phone: full.user.phone ?? '',
      contactEmail: full.contactEmail || full.user.email,
    },
    cvs,
    defaultCvId: cvs.find((c) => c.isDefault)?.id ?? null,
    availability: { slots: availability, updatedAt: full.availabilityUpdatedAt },
    overlap: { matchedSlots, totalSlots, matchedMinutes, totalMinutes, slots },
    match: matchOf(full, job, lookup),
    /** false: sinh viên tắt tính điểm phù hợp → không hiện khối điểm */
    isDiscoverable: full.isDiscoverable,
    missingRequired: missingRequired(full),
    contactSharePolicy: CONTACT_POLICY_TO_API[full.contactSharePolicy],
    coverMessageMax: STUDENT_CONFIG.coverMessageMax,
  };
};

// ---------------- Gửi đơn ----------------

const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9_-]{8,64}$/;

const replay = (previous, jobId) => {
  if (previous.jobPostId !== jobId) {
    throw new ApiError(422, 'IDEMPOTENCY_KEY_REUSED', 'Khoá chống trùng đã dùng cho một tin khác, vui lòng tải lại trang');
  }
  return { applicationId: previous.id, status: applicationStatusToApi(previous.status), replayed: true };
};

const alreadyApplied = (applicationId) =>
  new ApiError(409, 'ALREADY_APPLIED', 'Bạn đã ứng tuyển tin này', { applicationId });

/**
 * POST /applications  (header Idempotency-Key)  { jobId, cvId | null, coverMessage }
 * → 201 { applicationId } | 200 { applicationId, replayed: true } (gửi lại cùng khoá)
 *   | 409 ALREADY_APPLIED { applicationId } | 410 JOB_CLOSED { reason } | 422 PROFILE_INCOMPLETE { missing }
 */
export const apply = async (user, body, idempotencyKeyHeader) => {
  const key = idempotencyKeyHeader ? String(idempotencyKeyHeader).trim() : null;
  if (key !== null && !IDEMPOTENCY_KEY_REGEX.test(key)) {
    throw validationError({ idempotencyKey: 'Idempotency-Key gồm 8–64 ký tự chữ, số, gạch ngang' });
  }
  const jobId = idFromSlug(body.jobId);
  const fields = {};
  if (!jobId) fields.jobId = 'Thiếu tin tuyển dụng';
  if (body.coverMessage !== undefined && body.coverMessage !== null && typeof body.coverMessage !== 'string') {
    fields.coverMessage = 'Lời nhắn không hợp lệ';
  } else if (trimText(body.coverMessage).length > STUDENT_CONFIG.coverMessageMax) {
    fields.coverMessage = `Lời nhắn tối đa ${STUDENT_CONFIG.coverMessageMax} ký tự`;
  }
  const cvId = body.cvId === null || body.cvId === undefined || body.cvId === '' ? null : Number(body.cvId);
  if (cvId !== null && (!Number.isInteger(cvId) || cvId <= 0)) fields.cvId = 'CV không hợp lệ';
  if (Object.keys(fields).length) throw validationError(fields);

  const profile = await ensureStudentProfile(user.id);
  if (key) {
    const previous = await repo.findByIdempotencyKey(profile.id, key);
    if (previous) return replay(previous, jobId);
  }

  const { job, state } = await loadJob(jobId);
  const eligibility = await eligibilityOf(profile.id, job, state);
  if (eligibility.state === 'already_applied') throw alreadyApplied(eligibility.applicationId);
  if (state !== 'open') {
    throw new ApiError(410, 'JOB_CLOSED', 'Tin vừa ngừng nhận hồ sơ', { reason: state, jobId: job.id, slug: jobSlug(job.title) });
  }

  const full = await findFullProfile(profile.id);
  const missing = missingRequired(full);
  if (missing.length) {
    throw new ApiError(422, 'PROFILE_INCOMPLETE', 'Bạn cần bổ sung hồ sơ trước khi ứng tuyển', { missing });
  }
  const cv = cvId === null ? null : activeCvs(full).find((c) => c.id === cvId);
  if (cvId !== null && !cv) throw validationError({ cvId: 'CV không tồn tại hoặc đã được lưu trữ' });

  const lookup = await getCatalogLookup();
  const match = matchOf(full, job, lookup);
  const fullName = full.user.fullName;
  const now = new Date();
  const outbox = createOutbox();

  try {
    const created = await repo.transaction(async (tx) => {
      const application = await tx.application.create({
        data: {
          jobPostId: job.id,
          studentProfileId: profile.id,
          activeSlot: 1,
          coverLetter: trimText(body.coverMessage) || null,
          cvId: cv?.id ?? null,
          profileSnapshot: buildProfileSnapshot(full, cv),
          jobSnapshot: buildJobSnapshot(job, lookup),
          contactSharePolicy: full.contactSharePolicy,
          matchScore: match?.total ?? null,
          ...(match && { matchDetail: match }),
          idempotencyKey: key,
          status: 'SUBMITTED',
          appliedAt: now,
          statusChangedAt: now,
          studentSeenAt: now,
        },
      });
      await tx.applicationHistory.create({
        data: { applicationId: application.id, fromStatus: null, toStatus: 'SUBMITTED', changedById: user.id, actorRole: 'student', actorName: fullName, createdAt: now },
      });
      await auditApplication(tx, { ...application, jobPost: job }, 'application.submitted', { to: 'SUBMITTED' });
      // NTD: đơn mới (email gộp theo ngày) · SV: xác nhận đã gửi đơn
      await outbox.notify(tx, {
        userId: job.employerProfile.userId,
        type: 'application.submitted',
        title: `Ứng viên mới: ${fullName}`,
        body: `${job.title}: ${fullName} vừa ứng tuyển.`,
        linkUrl: `/ntd/ung-vien/${application.id}`,
      });
      await outbox.notify(tx, {
        userId: user.id,
        type: 'application.submitted',
        title: 'Đã gửi đơn ứng tuyển',
        body: `Đơn ứng tuyển "${job.title}" của bạn đã được gửi tới ${job.employerProfile.companyName}.`,
        linkUrl: `/sinh-vien/don-ung-tuyen/${application.id}`,
      });
      return application;
    });
    outbox.flush();
    return { applicationId: created.id, status: 'applied', replayed: false };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    // Hai request chạy song song: cùng khoá → trả đơn đã tạo; khác khoá → đã có đơn còn hiệu lực
    if (key) {
      const previous = await repo.findByIdempotencyKey(profile.id, key);
      if (previous) return replay(previous, jobId);
    }
    const active = await repo.findActiveApplication(profile.id, job.id);
    if (active) throw alreadyApplied(active.id);
    throw error;
  }
};
