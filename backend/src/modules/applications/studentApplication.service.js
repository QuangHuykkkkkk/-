import { STUDENT_CONFIG, WITHDRAW_REASONS } from '../../config/students.js';
import { getCatalogLookup } from '../../services/catalogLookup.js';
import ApiError from '../../utils/ApiError.js';
import { APPLICATION_TABS, applicationStatusToApi, CONTACT_POLICY_TO_API } from '../../utils/enums.js';
import { notFound, paginate, parsePaging, toId, validationError, versionConflict } from '../../utils/http.js';
import { normalizeText, trimText } from '../../utils/text.js';
import { changedFieldsOf, employerContext, jobSlug, resolveContent, rowToContent } from '../jobs/job.presenter.js';
import { ensureStudentProfile } from '../students/student.service.js';
import {
  allowedActionsOf,
  canWithdraw,
  hasUnseenUpdateOf,
  jobStateOf,
  latestInterview,
  latestOffer,
  needsActionOf,
  progressOf,
} from './application.presenter.js';
import * as repo from './application.repository.js';
import { auditApplication, closeOpenInterviews, presentOffer, presentStudentInterview } from './hiring.js';
import { createOutbox } from '../../services/notifier.js';

/** Thẻ tóm tắt đề nghị trong chi tiết đơn (thay khối giữ chỗ OfferSummary của Đợt 2) */
const offerSummary = (offer) => {
  const o = presentOffer(offer);
  if (!o) return null;
  return {
    ...o,
    // Tên trường cũ của Đợt 2 (giữ để không vỡ giao diện đang dùng)
    salary: o.salaryAmount,
    respondBy: o.expiresAt,
    linkUrl: `/sinh-vien/de-nghi/${o.id}`,
    actionLabel: o.status === 'sent' ? 'Xem và phản hồi' : 'Xem đề nghị',
  };
};

/** Lịch hiển thị trên chi tiết đơn: lịch còn hiệu lực gần nhất, không có thì lịch huỷ gần nhất */
const summaryInterviewOf = (interviews) =>
  latestInterview(interviews) ?? [...interviews].sort((a, b) => b.createdAt - a.createdAt)[0] ?? null;

/**
 * Đơn ứng tuyển phía sinh viên (Đợt 2 — Bước 3): danh sách, chi tiết, đánh dấu đã xem, rút hồ sơ.
 */

const presentEmployer = (profile, lookup) => {
  const ctx = employerContext(profile, lookup);
  return { id: ctx.id, name: ctx.name, slug: ctx.slug, logoUrl: ctx.logoUrl, verifiedAt: ctx.verifiedAt };
};

const listItem = (a, lookup) => {
  const job = a.jobPost;
  const needsAction = needsActionOf(a);
  return {
    id: a.id,
    status: applicationStatusToApi(a.status),
    job: { id: job.id, slug: jobSlug(job.title), title: job.title, status: jobStateOf(job) },
    employer: presentEmployer(job.employerProfile, lookup),
    appliedAt: a.appliedAt,
    statusChangedAt: a.statusChangedAt,
    needsAction: Boolean(needsAction),
    /** interview_confirm | offer_response | null */
    needsActionReason: needsAction,
    hasUnseenUpdate: hasUnseenUpdateOf(a, a.histories.at(-1)),
    progress: progressOf(a.status, a.histories),
  };
};

const tabOf = (status) => Object.keys(APPLICATION_TABS).find((tab) => APPLICATION_TABS[tab].includes(status));

/**
 * GET /student/applications?tab=active|hired|closed&q=&sort=updated|applied&page=&pageSize=
 * Đơn cần phản hồi (needsAction) luôn nằm đầu danh sách.
 */
export const list = async (user, query) => {
  const profile = await ensureStudentProfile(user.id);
  const lookup = await getCatalogLookup();
  const rows = await repo.listStudentApplications(profile.id);
  const items = rows.map((r) => ({ tab: tabOf(r.status), item: listItem(r, lookup) }));

  const counts = { active: 0, hired: 0, closed: 0 };
  items.forEach(({ tab }) => (counts[tab] += 1));

  const tab = APPLICATION_TABS[query.tab] ? query.tab : 'active';
  const q = normalizeText(query.q ?? '').slice(0, 100);
  const sortKey = query.sort === 'applied' ? 'appliedAt' : 'statusChangedAt';

  const filtered = items
    .filter((x) => x.tab === tab)
    .map((x) => x.item)
    .filter((item) => !q || q.split(' ').every((w) => normalizeText(`${item.job.title} ${item.employer.name}`).includes(w)))
    .sort((a, b) => Number(b.needsAction) - Number(a.needsAction) || b[sortKey] - a[sortKey] || b.id - a.id);

  const paging = parsePaging(query, { defaultSize: 10, maxSize: 50 });
  return {
    ...paginate(filtered, paging),
    tab,
    counts,
    unseenCount: items.filter((x) => x.item.hasUnseenUpdate).length,
  };
};

const loadApplication = async (profile, idParam) => {
  const id = toId(idParam);
  const application = id ? await repo.findStudentApplication(id, profile.id) : null;
  if (!application) throw notFound('Không tìm thấy đơn ứng tuyển');
  return application;
};

/** Lý do từ chối chỉ trả về khi NTD đồng ý chia sẻ */
const presentHistory = (application) => (h) => ({
  id: h.id,
  fromStatus: h.fromStatus ? applicationStatusToApi(h.fromStatus) : null,
  toStatus: applicationStatusToApi(h.toStatus),
  /** student | employer | system — frontend hiển thị "Bạn" khi actor = student */
  actor: h.actorRole,
  actorName: h.actorName,
  reason: h.toStatus === 'REJECTED' && !application.rejectionReasonShared ? null : h.note,
  createdAt: h.createdAt,
});

/** GET /student/applications/:id */
export const detail = async (user, idParam) => {
  const profile = await ensureStudentProfile(user.id);
  const a = await loadApplication(profile, idParam);
  const lookup = await getCatalogLookup();
  const job = a.jobPost;
  const jobState = jobStateOf(job);
  const histories = [...a.histories].reverse(); // cũ → mới để tính tiến trình
  const progress = progressOf(a.status, histories);
  const employerCtx = employerContext(job.employerProfile, lookup);

  // So sánh nội dung tin lúc nộp với bản đang công khai
  const snapshot = a.jobSnapshot ?? {};
  const hasSnapshot = Object.keys(snapshot).length > 0;
  const current = resolveContent(rowToContent(job), employerCtx, lookup);
  const changedFields = hasSnapshot ? changedFieldsOf(snapshot, current) : [];

  const interview = summaryInterviewOf(a.interviews);
  const offer = latestOffer(a.offers);
  const hired = a.status === 'HIRED';
  const acceptedOffer = a.offers.find((o) => o.status === 'ACCEPTED') ?? null;
  const contactVisibleToEmployer = a.contactSharePolicy === 'ON_APPLY' || progress.reachedIndex >= 2;

  return {
    application: {
      id: a.id,
      status: applicationStatusToApi(a.status),
      appliedAt: a.appliedAt,
      statusChangedAt: a.statusChangedAt,
      coverMessage: a.coverLetter ?? '',
      matchScore: !profile.isDiscoverable || a.matchScore === null ? null : Number(a.matchScore),
      matchDetail: profile.isDiscoverable ? (a.matchDetail ?? null) : null,
      withdrawnAt: a.withdrawnAt,
      withdrawReason: a.withdrawReason,
      rejectionReasonShared: a.rejectionReasonShared,
      rejectionReason: a.rejectionReasonShared ? a.rejectionReason : null,
      skippedInterview: progress.skippedInterview,
      contactSharePolicy: CONTACT_POLICY_TO_API[a.contactSharePolicy],
      version: a.version,
    },
    job: {
      id: job.id,
      slug: jobSlug(job.title),
      title: job.title,
      currentStatus: jobState,
      hasNewerRevision: changedFields.length > 0,
      changedFields,
    },
    /** Nội dung tin tại lúc nộp — hiển thị bằng JobDetailView mode="preview" */
    jobRevision: hasSnapshot ? snapshot : current,
    employer: {
      ...presentEmployer(job.employerProfile, lookup),
      // Thông tin liên hệ chỉ hiện khi đã được tuyển
      contact: hired
        ? {
            name: job.contactName || job.employerProfile.contactName || null,
            phone: job.contactPhone || job.employerProfile.contactPhone || null,
            email: job.contactEmail || job.employerProfile.contactEmail || null,
          }
        : null,
    },
    /** Bản chụp hồ sơ tại lúc nộp (không phải hồ sơ hiện tại) */
    snapshot: {
      ...(a.profileSnapshot ?? {}),
      cv: a.profileSnapshot?.cv ?? (a.cv ? { id: a.cv.id, title: a.cv.title, fileId: a.cv.fileId } : null),
    },
    history: a.histories.map(presentHistory(a)),
    progress,
    /** Thẻ lịch rút gọn (thay khối giữ chỗ InterviewSummary của Đợt 2) — cùng định dạng GET /student/interviews */
    interview: interview ? presentStudentInterview(interview) : null,
    interviews: a.interviews.map((i) => presentStudentInterview(i)),
    /** Thẻ tóm tắt đề nghị mới nhất + linkUrl "Xem và phản hồi" */
    offer: offerSummary(offer),
    /** Khối chúc mừng khi đã tuyển — điểm kết thúc của hệ thống */
    hired: hired
      ? {
          title: 'Chúc mừng! Bạn đã được tuyển',
          hiredAt: a.hiredAt,
          positionTitle: acceptedOffer?.positionTitle ?? job.title,
          startDate: presentOffer(acceptedOffer)?.startDate ?? null,
          message: 'Các bước tiếp theo bạn trao đổi trực tiếp với nhà tuyển dụng.',
        }
      : null,
    needsActionReason: needsActionOf(a),
    contactVisibleToEmployer,
    allowedActions: allowedActionsOf(a, {
      jobState,
      hasOtherActive: a.activeSlot ? false : await repo.hasOtherActive(profile.id, job.id, a.id),
    }),
  };
};

/** POST /student/applications/:id/seen → 204 */
export const markSeen = async (user, idParam) => {
  const profile = await ensureStudentProfile(user.id);
  const id = toId(idParam);
  const result = id ? await repo.markSeen(id, profile.id) : { count: 0 };
  if (!result.count) throw notFound('Không tìm thấy đơn ứng tuyển');
};

const transitionNotAllowed = (status) =>
  new ApiError(409, 'TRANSITION_NOT_ALLOWED', 'Trạng thái đơn vừa thay đổi', { currentStatus: applicationStatusToApi(status) });

/**
 * POST /student/applications/:id/withdraw { reason?: found_other_job|schedule_changed|not_suitable|other, note?, version }
 * Đã ứng tuyển / Đang xem xét / Đang phỏng vấn, hoặc Đã có đề nghị nhưng không còn đề nghị mở (xem canWithdraw).
 * → chi tiết đơn sau khi rút.
 */
export const withdraw = async (user, idParam, body) => {
  const profile = await ensureStudentProfile(user.id);
  const fields = {};
  const version = Number(body.version);
  if (!Number.isInteger(version)) fields.version = 'Thiếu version';
  const reasonCode = body.reason ?? null;
  if (reasonCode !== null && !Object.hasOwn(WITHDRAW_REASONS, reasonCode)) fields.reason = 'Lý do không hợp lệ';
  const note = trimText(body.note);
  if (note.length > STUDENT_CONFIG.withdrawNoteMax) fields.note = `Ghi chú tối đa ${STUDENT_CONFIG.withdrawNoteMax} ký tự`;
  if (Object.keys(fields).length) throw validationError(fields);

  const a = await loadApplication(profile, idParam);
  if (version !== a.version) throw versionConflict(a.version);
  if (!canWithdraw(a)) throw transitionNotAllowed(a.status);

  const reasonText = [reasonCode ? WITHDRAW_REASONS[reasonCode] : null, note].filter(Boolean).join(' — ') || null;
  const now = new Date();
  const fullName = a.profileSnapshot?.fullName || 'Sinh viên';
  const outbox = createOutbox();

  await repo.transaction(async (tx) => {
    const { count } = await tx.application.updateMany({
      where: { id: a.id, version: a.version, status: a.status },
      data: {
        status: 'WITHDRAWN',
        activeSlot: null,
        withdrawnAt: now,
        withdrawReason: reasonText,
        statusChangedAt: now,
        studentSeenAt: now,
        version: { increment: 1 },
      },
    });
    if (!count) {
      // Có thay đổi đồng thời (NTD vừa gửi đề nghị, từ chối…) — mọi thay đổi đó đều tăng version
      const current = await tx.application.findUnique({ where: { id: a.id }, select: { status: true, version: true } });
      if (current.status !== a.status) throw transitionNotAllowed(current.status);
      throw versionConflict(current.version);
    }
    // Đề nghị quá hạn nhưng tác vụ định kỳ chưa kịp chuyển trạng thái; lịch phỏng vấn còn hiệu lực → huỷ
    await tx.jobOffer.updateMany({ where: { applicationId: a.id, status: 'PENDING', expiresAt: { lte: now } }, data: { status: 'EXPIRED' } });
    await closeOpenInterviews(tx, a.id, 'Ứng viên đã rút hồ sơ', now);
    await tx.applicationHistory.create({
      data: { applicationId: a.id, fromStatus: a.status, toStatus: 'WITHDRAWN', note: reasonText, changedById: user.id, actorRole: 'student', actorName: fullName, createdAt: now },
    });
    await auditApplication(tx, a, 'application.withdrawn', { from: a.status, to: 'WITHDRAWN', metadata: { reason: reasonText } });
    await outbox.notify(tx, {
      userId: a.jobPost.employerProfile.userId,
      type: 'application.withdrawn',
      title: `${fullName} đã rút hồ sơ`,
      body: `Ứng viên ${fullName} đã rút đơn ứng tuyển "${a.jobPost.title}".`,
      linkUrl: `/ntd/ung-vien/${a.id}`,
    });
  });
  outbox.flush();
  return detail(user, a.id);
};

/** Số liệu cho menu khu sinh viên (badge "Đơn ứng tuyển") */
export const summary = async (studentProfileId) => {
  const rows = await repo.listStudentApplications(studentProfileId);
  return {
    unseenApplications: rows.filter((r) => hasUnseenUpdateOf(r, r.histories.at(-1))).length,
    needsActionApplications: rows.filter((r) => needsActionOf(r)).length,
    activeApplications: rows.filter((r) => APPLICATION_TABS.active.includes(r.status)).length,
  };
};
