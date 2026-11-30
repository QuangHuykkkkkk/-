import { HIRING_CONFIG } from '../../config/hiring.js';
import { statusChange, writeAudit } from '../../services/audit.js';
import { dbToDateOnly } from '../../utils/date.js';
import ApiError from '../../utils/ApiError.js';
import {
  applicationStatusToApi,
  CLOSED_APPLICATION_STATUSES,
  INTERVIEW_MODE_TO_API,
  INTERVIEW_RESULT_TO_API,
  interviewStatusToApi,
  OFFER_STATUS_TO_API,
  OPEN_INTERVIEW_STATUSES,
  salaryUnitToApi,
} from '../../utils/enums.js';
import { maskMiddle } from '../../utils/text.js';
import { addMinutes } from '../../utils/vnTime.js';
import { progressOf } from './application.presenter.js';

/**
 * Quy tắc và trình bày dùng chung cho quy trình tuyển dụng (Đợt 3).
 * Luồng hợp lệ là dữ liệu ở server: frontend chỉ hiện nút có trong allowedActions.
 *
 *  applied ─► reviewing ─► interviewing ─► offered ─► hired (chỉ khi SV chấp nhận)
 *                 └──────── (bỏ qua PV) ──────►┘   └─► offer_declined (SV từ chối)
 *  applied/reviewing/interviewing/offered ─► rejected (NTD, bắt buộc lý do)
 *  applied/reviewing ─► withdrawn (SV)
 */

export const REVIEWABLE_FROM = ['SUBMITTED'];
export const REJECTABLE_FROM = ['SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED'];
export const INTERVIEWABLE_FROM = ['REVIEWING', 'SHORTLISTED', 'INTERVIEWING'];
export const OFFERABLE_FROM = ['REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED'];

export const isTerminal = (status) => status === 'HIRED' || CLOSED_APPLICATION_STATUSES.includes(status);

export const transitionNotAllowed = (status, message = 'Trạng thái đơn vừa thay đổi, vui lòng tải lại') =>
  new ApiError(409, 'TRANSITION_NOT_ALLOWED', message, { currentStatus: applicationStatusToApi(status) });

/** Đề nghị đang mở (PENDING, chưa quá hạn) */
export const openOfferOf = (offers = [], now = new Date()) =>
  offers.find((o) => o.status === 'PENDING' && (!o.expiresAt || o.expiresAt > now)) ?? null;

/**
 * Hành động NTD được làm với đơn:
 * review | schedule_interview | send_offer | view_offer | revise_offer | revoke_offer | reject
 */
export const employerAllowedActions = (application, offers = application.offers ?? []) => {
  const open = openOfferOf(offers);
  switch (application.status) {
    case 'SUBMITTED':
      return ['review', 'reject'];
    case 'REVIEWING':
    case 'SHORTLISTED':
    case 'INTERVIEWING':
      return ['schedule_interview', 'send_offer', 'reject'];
    case 'OFFERED':
      return open
        ? ['view_offer', 'revise_offer', 'revoke_offer', 'reject']
        : [...(offers.length ? ['view_offer'] : []), 'send_offer', 'reject'];
    default:
      return [];
  }
};

/** Dòng kết thúc cho đơn không còn thao tác */
export const endNoteOf = (status) =>
  ({
    HIRED: 'Ứng viên đã chấp nhận đề nghị — đã tuyển',
    REJECTED: 'Đơn vị đã từ chối ứng viên',
    WITHDRAWN: 'Ứng viên đã rút hồ sơ',
    OFFER_DECLINED: 'Ứng viên đã từ chối đề nghị',
  })[status] ?? null;

/** NTD thấy SĐT/email: SV chọn "khi ứng tuyển", hoặc đơn đã tới bước phỏng vấn trở đi */
export const contactVisibleOf = (application, histories = application.histories ?? []) =>
  application.contactSharePolicy === 'ON_APPLY' || progressOf(application.status, histories).reachedIndex >= 2;

const maskEmail = (email) => {
  const [name, domain] = String(email ?? '').split('@');
  if (!domain) return '';
  return `${name.slice(0, 1)}${'*'.repeat(Math.max(name.length - 1, 3))}@${domain}`;
};

export const presentContact = (application) => {
  const snapshot = application.profileSnapshot ?? {};
  const visible = contactVisibleOf(application);
  return visible
    ? { visible: true, phone: snapshot.phone || null, email: snapshot.contactEmail || null }
    : {
        visible: false,
        phoneMasked: snapshot.phone ? maskMiddle(snapshot.phone, 3, 2) : null,
        emailMasked: snapshot.contactEmail ? maskEmail(snapshot.contactEmail) : null,
        hint: 'Ứng viên chọn hiển thị liên hệ khi được mời phỏng vấn',
      };
};

// ---------------- Nhật ký hoạt động ----------------

/** "Nguyễn Minh Anh — Phục vụ quán cà phê" */
export const applicationLabel = (a) => [a?.profileSnapshot?.fullName, a?.jobPost?.title].filter(Boolean).join(' — ') || `Đơn #${a?.id}`;

export const auditApplication = (tx, application, action, { from, to, metadata, actor } = {}) =>
  writeAudit(tx, {
    action,
    entity: { type: 'application', id: application.id, label: applicationLabel(application) },
    changes: [to ? statusChange('application', from ?? null, to) : null],
    metadata,
    actor,
  });

/** interview: { id, roundNo, applicationId }, application: đơn kèm jobPost + profileSnapshot */
export const auditInterview = (tx, interview, application, action, { from, to, changes = [], metadata, actor } = {}) =>
  writeAudit(tx, {
    action,
    entity: { type: 'interview', id: interview.id, label: `Vòng ${interview.roundNo}: ${applicationLabel(application)}` },
    changes: [to ? statusChange('interview', from ?? null, to) : null, ...changes],
    metadata: { applicationId: application?.id ?? interview.applicationId, ...metadata },
    actor,
  });

export const auditOffer = (tx, offer, application, action, { from, to, metadata, actor } = {}) =>
  writeAudit(tx, {
    action,
    entity: { type: 'offer', id: offer.id, label: `Đề nghị v${offer.versionNo}: ${applicationLabel(application)}` },
    changes: [to ? statusChange('offer', from ?? null, to) : null],
    metadata: { applicationId: application?.id ?? offer.applicationId, ...metadata },
    actor,
  });

/**
 * Đổi trạng thái đơn có kiểm tra đồng thời (status + version) và ghi lịch sử.
 * @returns {Promise<boolean>} false = đơn vừa bị thay đổi (frontend tải lại)
 */
export const changeApplicationStatus = async (tx, application, to, { actor, note = null, data = {}, now = new Date() }) => {
  const { count } = await tx.application.updateMany({
    where: { id: application.id, status: application.status, version: application.version },
    data: {
      status: to,
      statusChangedAt: now,
      version: { increment: 1 },
      ...(CLOSED_APPLICATION_STATUSES.includes(to) && { activeSlot: null }),
      ...data,
    },
  });
  if (!count) return false;
  await tx.applicationHistory.create({
    data: {
      applicationId: application.id,
      fromStatus: application.status,
      toStatus: to,
      note: note ? String(note).slice(0, 500) : null,
      changedById: actor?.id ?? null,
      actorRole: actor?.role ?? 'system',
      actorName: actor?.name ?? null,
      createdAt: now,
    },
  });
  await auditApplication(tx, application, 'application.status_changed', {
    from: application.status,
    to,
    metadata: { reason: note },
    actor: actor?.id ? actor : undefined,
  });
  return true;
};

/** Lỗi phù hợp khi changeApplicationStatus trả false */
export const concurrentChangeError = async (tx, applicationId, allowedFrom) => {
  const current = await tx.application.findUnique({ where: { id: applicationId }, select: { status: true, version: true } });
  if (!current || !allowedFrom.includes(current.status)) return transitionNotAllowed(current?.status);
  return new ApiError(409, 'VERSION_CONFLICT', 'Dữ liệu vừa được cập nhật', { currentVersion: current.version });
};

/** Huỷ các lịch còn hiệu lực + yêu cầu đổi giờ đang chờ khi đơn kết thúc */
export const closeOpenInterviews = async (tx, applicationId, reason, now = new Date()) => {
  const open = await tx.interview.findMany({
    where: { applicationId, status: { in: OPEN_INTERVIEW_STATUSES } },
    include: { application: { include: { jobPost: { select: { title: true } } } } },
  });
  if (!open.length) return 0;
  const ids = open.map((i) => i.id);
  await tx.interviewRescheduleRequest.updateMany({
    where: { interviewId: { in: ids }, status: 'PENDING' },
    data: { status: 'CANCELLED', respondedAt: now, responseNote: reason },
  });
  await tx.interview.updateMany({
    where: { id: { in: ids }, scheduledAt: { gt: now } },
    data: { status: 'CANCELLED', cancelReason: reason, cancelledAt: now, version: { increment: 1 } },
  });
  for (const interview of open.filter((i) => i.scheduledAt > now)) {
    await auditInterview(tx, interview, interview.application, 'interview.cancelled', { from: interview.status, to: 'CANCELLED', metadata: { reason } });
  }
  return ids.length;
};

// ---------------- Trình bày lịch phỏng vấn ----------------

export const endsAtOf = (interview) => addMinutes(interview.scheduledAt, interview.durationMinutes);

const pendingRequestOf = (interview) => (interview.rescheduleRequests ?? []).find((r) => r.status === 'PENDING') ?? null;

const presentSlotsJson = (request) =>
  Array.isArray(request.proposedSlots) && request.proposedSlots.length
    ? request.proposedSlots
    : [{ startsAt: request.proposedAt, endsAt: null }];

export const presentRescheduleRequest = (request) =>
  request
    ? {
        id: request.id,
        status: request.status.toLowerCase(),
        proposedSlots: presentSlotsJson(request),
        message: request.reason ?? '',
        acceptedSlotIndex: request.acceptedSlotIndex,
        responseNote: request.responseNote,
        createdAt: request.createdAt,
        respondedAt: request.respondedAt,
      }
    : null;

/** Thông tin chung của lịch (cả hai phía) */
const baseInterview = (interview) => ({
  id: interview.id,
  applicationId: interview.applicationId,
  roundNo: interview.roundNo,
  status: interviewStatusToApi(interview.status),
  startsAt: interview.scheduledAt,
  endsAt: endsAtOf(interview),
  durationMinutes: interview.durationMinutes,
  mode: INTERVIEW_MODE_TO_API[interview.mode] ?? null,
  locationAddress: interview.location ?? null,
  meetingUrl: interview.meetingUrl ?? null,
  mapUrl: interview.location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(interview.location)}` : null,
  noteToCandidate: interview.note ?? '',
  previous: interview.previousScheduledAt
    ? {
        startsAt: interview.previousScheduledAt,
        endsAt: addMinutes(interview.previousScheduledAt, interview.previousDurationMinutes ?? interview.durationMinutes),
      }
    : null,
  rescheduledAt: interview.rescheduledAt,
  cancelReason: interview.cancelReason,
  cancelledAt: interview.cancelledAt,
  confirmedAt: interview.confirmedAt,
  version: interview.version,
  createdAt: interview.createdAt,
});

/** Hành động NTD với lịch: update | cancel | respond_reschedule | record_result */
export const employerInterviewActions = (interview, applicationStatus, now = new Date()) => {
  if (interview.status === 'CANCELLED') return [];
  const ended = endsAtOf(interview) <= now;
  const actions = [];
  if (OPEN_INTERVIEW_STATUSES.includes(interview.status) && !ended && !isTerminal(applicationStatus)) {
    actions.push('update', 'cancel');
    if (interview.status === 'RESCHEDULE_REQUESTED') actions.push('respond_reschedule');
  }
  if (ended) actions.push('record_result');
  return actions;
};

export const presentEmployerInterview = (interview, { applicationStatus, now = new Date() } = {}) => ({
  ...baseInterview(interview),
  result: interview.result ? INTERVIEW_RESULT_TO_API[interview.result] : null,
  resultNote: interview.resultNote ?? '',
  resultRecordedAt: interview.resultRecordedAt,
  needsResult: OPEN_INTERVIEW_STATUSES.includes(interview.status) && endsAtOf(interview) <= now,
  pendingReschedule: presentRescheduleRequest(pendingRequestOf(interview)),
  allowedActions: employerInterviewActions(interview, applicationStatus, now),
});

/** Hành động SV với lịch: confirm | request_reschedule | add_to_calendar */
export const studentInterviewActions = (interview, now = new Date()) => {
  if (interview.status === 'CANCELLED' || interview.scheduledAt <= now) return [];
  if (interview.status === 'SCHEDULED') return ['confirm', 'request_reschedule', 'add_to_calendar'];
  if (interview.status === 'CONFIRMED') return ['request_reschedule', 'add_to_calendar'];
  if (interview.status === 'RESCHEDULE_REQUESTED') return ['add_to_calendar'];
  return [];
};

/** Phía SV: không có kết quả / ghi chú nội bộ của NTD */
export const presentStudentInterview = (interview, now = new Date()) => {
  const base = baseInterview(interview);
  const pending = pendingRequestOf(interview);
  return {
    ...base,
    changed: Boolean(interview.previousScheduledAt),
    daysUntil: Math.ceil((interview.scheduledAt - now) / 86_400_000),
    joinWindow:
      interview.mode === 'ONLINE'
        ? { opensAt: addMinutes(interview.scheduledAt, -HIRING_CONFIG.joinWindowMinutes), closesAt: base.endsAt }
        : null,
    pendingReschedule: pending ? { proposedSlots: presentSlotsJson(pending), message: pending.reason ?? '', createdAt: pending.createdAt } : null,
    allowedActions: studentInterviewActions(interview, now),
  };
};

// ---------------- Trình bày đề nghị ----------------

/** Nội dung bất biến của một phiên bản đề nghị */
export const presentOffer = (offer) =>
  offer
    ? {
        id: offer.id,
        applicationId: offer.applicationId,
        versionNo: offer.versionNo,
        status: OFFER_STATUS_TO_API[offer.status],
        positionTitle: offer.positionTitle,
        salaryAmount: offer.offeredSalary === null ? null : Number(offer.offeredSalary),
        salaryUnit: offer.salaryUnit ? salaryUnitToApi(offer.salaryUnit) : null,
        salaryNote: offer.salaryNote ?? '',
        workLocation: offer.workLocation ?? '',
        startDate: dbToDateOnly(offer.startDate),
        scheduleNote: offer.workSchedule ?? '',
        content: offer.message ?? '',
        conditionsNote: offer.conditionsNote ?? '',
        sentAt: offer.createdAt,
        expiresAt: offer.expiresAt,
        respondedAt: offer.respondedAt,
        declineReason: offer.status === 'DECLINED' ? offer.responseNote : null,
        revokedReason: offer.revokedReason,
        revokedAt: offer.revokedAt,
        supersededAt: offer.supersededAt,
      }
    : null;

/** Các trường nội dung đề nghị (để so sánh phiên bản) */
export const OFFER_FIELDS = ['positionTitle', 'salaryAmount', 'salaryUnit', 'salaryNote', 'workLocation', 'startDate', 'scheduleNote', 'content', 'conditionsNote'];

export const offerChangedFields = (before, after) =>
  before ? OFFER_FIELDS.filter((f) => JSON.stringify(before[f] ?? null) !== JSON.stringify(after[f] ?? null)) : [];

/** Danh sách phiên bản (mới nhất ở đầu), kèm trường thay đổi so với bản liền trước */
export const presentOfferVersions = (offers = []) => {
  const asc = [...offers].sort((a, b) => a.versionNo - b.versionNo).map(presentOffer);
  return asc.map((o, i) => ({ ...o, changedFields: offerChangedFields(asc[i - 1], o) })).reverse();
};

export const isExpiringSoon = (expiresAt, now = new Date()) =>
  Boolean(expiresAt) && expiresAt > now && expiresAt - now < HIRING_CONFIG.expiringHours * 3_600_000;
