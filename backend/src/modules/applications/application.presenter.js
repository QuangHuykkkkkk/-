import { STUDENT_CONFIG } from '../../config/students.js';
import { dbToDateOnly, todayIso } from '../../utils/date.js';
import {
  ACTIVE_APPLICATION_STATUSES,
  APPLICATION_STEPS,
  applicationStatusToApi,
  CLOSED_APPLICATION_STATUSES,
  INTERVIEW_MODE_TO_API,
  WITHDRAWABLE_STATUSES,
} from '../../utils/enums.js';

/**
 * Trạng thái tin khi ứng tuyển, tiến trình đơn và các hành động được phép (Đợt 2 — Bước 2, 3).
 */

/**
 * Trạng thái tin dưới góc nhìn người ứng tuyển:
 * open | closed | expired | hidden | paused  (null = tin chưa từng công khai → coi như không tồn tại)
 */
export const jobStateOf = (job) => {
  if (!job?.publishedAt) return null;
  if (job.status === 'HIDDEN' || (job.employerProfile?.user && job.employerProfile.user.status !== 'ACTIVE')) return 'hidden';
  if (job.status === 'PAUSED') return 'paused';
  if (job.status === 'CLOSED') return 'closed';
  if (job.status === 'PUBLISHED') {
    return dbToDateOnly(job.applicationDeadline) < todayIso() ? 'expired' : 'open';
  }
  // Tin đã từng công khai nhưng đang ở trạng thái khác (hiếm): không nhận hồ sơ
  return 'closed';
};

/** Thông báo cho từng trạng thái tin không nhận hồ sơ */
export const JOB_STATE_MESSAGES = Object.freeze({
  closed: 'Tin đã ngừng nhận hồ sơ',
  expired: 'Tin đã hết hạn nhận hồ sơ',
  hidden: 'Tin không còn hiển thị',
  paused: 'Nhà tuyển dụng đang tạm dừng nhận hồ sơ',
});

export const isActiveStatus = (status) => ACTIVE_APPLICATION_STATUSES.includes(status);

/** Được nộp lại sau khi đơn kết thúc với trạng thái này? */
export const canReapplyAfter = (status) => {
  if (status === 'REJECTED') return STUDENT_CONFIG.allowReapplyAfterRejection;
  if (status === 'WITHDRAWN' || status === 'OFFER_DECLINED') return STUDENT_CONFIG.allowReapplyAfterWithdraw;
  return false;
};

const STEP_INDEX = { SUBMITTED: 0, REVIEWING: 1, SHORTLISTED: 1, INTERVIEWING: 2, OFFERED: 3, HIRED: 4 };

/**
 * Tiến trình 5 bước (Ứng tuyển → Xem xét → Phỏng vấn → Đề nghị → Đã tuyển).
 * - reachedIndex: bước xa nhất đã đạt (theo lịch sử, kể cả khi đơn đã kết thúc)
 * - ended: đơn kết thúc ở nhánh phụ (rejected | withdrawn | offer_declined) → thanh dừng ở reachedIndex
 * - skippedInterview: đi thẳng từ Xem xét sang Đề nghị
 */
export const progressOf = (status, histories = []) => {
  const reached = new Set(histories.map((h) => h.toStatus));
  reached.add('SUBMITTED');
  if (STEP_INDEX[status] !== undefined) reached.add(status);
  // Chỉ suy ra trạng thái sau OFFER_DECLINED: chắc chắn đã có đề nghị
  if (status === 'OFFER_DECLINED') reached.add('OFFERED');

  const reachedIndex = Math.max(...[...reached].map((s) => STEP_INDEX[s] ?? 0));
  const ended = CLOSED_APPLICATION_STATUSES.includes(status);
  return {
    steps: APPLICATION_STEPS,
    reachedIndex,
    currentStep: APPLICATION_STEPS[reachedIndex],
    ended,
    endStatus: ended ? applicationStatusToApi(status) : null,
    skippedInterview: reachedIndex >= 3 && !reached.has('INTERVIEWING'),
  };
};

/** Lịch phỏng vấn gần nhất còn hiệu lực */
export const latestInterview = (interviews = []) =>
  [...interviews].filter((i) => i.status !== 'CANCELLED').sort((a, b) => b.createdAt - a.createdAt)[0] ?? null;

export const latestOffer = (offers = []) => [...offers].sort((a, b) => b.createdAt - a.createdAt)[0] ?? null;

/**
 * Đơn cần sinh viên phản hồi:
 *  - interview_confirm: được mời phỏng vấn, chưa xác nhận lịch
 *  - offer_response: có đề nghị nhận việc đang chờ phản hồi (chưa quá hạn)
 */
export const needsActionOf = (application) => {
  if (application.status === 'INTERVIEWING') {
    const interview = latestInterview(application.interviews);
    if (interview?.status === 'SCHEDULED') return 'interview_confirm';
  }
  if (application.status === 'OFFERED') {
    const offer = latestOffer(application.offers);
    if (offer?.status === 'PENDING' && (!offer.expiresAt || offer.expiresAt > new Date())) return 'offer_response';
  }
  return null;
};

/** Có thay đổi trạng thái do NTD / hệ thống mà sinh viên chưa mở xem */
export const hasUnseenUpdateOf = (application, lastHistory) => {
  if (!lastHistory || lastHistory.actorRole === 'student') return false;
  return !application.studentSeenAt || application.studentSeenAt < application.statusChangedAt;
};

export const presentInterview = (interview) =>
  interview
    ? {
        id: interview.id,
        scheduledAt: interview.scheduledAt,
        durationMinutes: interview.durationMinutes,
        mode: INTERVIEW_MODE_TO_API[interview.mode] ?? null,
        location: interview.location,
        meetingUrl: interview.meetingUrl,
        note: interview.note,
        status: interview.status.toLowerCase(),
      }
    : null;

export const presentOffer = (offer) =>
  offer
    ? {
        id: offer.id,
        salary: offer.offeredSalary === null ? null : Number(offer.offeredSalary),
        salaryUnit: offer.salaryUnit?.toLowerCase() ?? null,
        startDate: dbToDateOnly(offer.startDate),
        respondBy: offer.expiresAt,
        workSchedule: offer.workSchedule,
        message: offer.message,
        status: offer.status.toLowerCase(),
        respondedAt: offer.respondedAt,
      }
    : null;

/**
 * Sinh viên được rút đơn:
 *  - Đã ứng tuyển / Đang xem xét: luôn được.
 *  - Đang phỏng vấn: được (NTD có thể bỏ ngang, sinh viên không bị giữ đơn mãi).
 *  - Đã có đề nghị: chỉ khi KHÔNG còn đề nghị đang mở (hết hạn / bị thu hồi); còn đề nghị mở thì phải từ chối đề nghị.
 */
export const canWithdraw = (application, now = new Date()) => {
  if (WITHDRAWABLE_STATUSES.includes(application.status)) return true;
  if (application.status === 'INTERVIEWING') return true;
  if (application.status === 'OFFERED') {
    return !(application.offers ?? []).some((o) => o.status === 'PENDING' && (!o.expiresAt || o.expiresAt > now));
  }
  return false;
};

/** Hành động sinh viên được làm (frontend không tự suy ra) */
export const allowedActionsOf = (application, { jobState, hasOtherActive }) => {
  const actions = [];
  if (canWithdraw(application)) actions.push('withdraw');
  if (CLOSED_APPLICATION_STATUSES.includes(application.status) && canReapplyAfter(application.status) && jobState === 'open' && !hasOtherActive) {
    actions.push('reapply');
  }
  return actions;
};
