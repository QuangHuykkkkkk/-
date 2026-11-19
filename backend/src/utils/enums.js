/**
 * Chuyển đổi giá trị enum giữa CSDL (CHỮ HOA) và API (chữ thường, khớp frontend).
 */

const invert = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [v, k]));

/** EmployerType: STORE = hộ kinh doanh */
export const EMPLOYER_TYPE_TO_API = { COMPANY: 'company', STORE: 'household', INDIVIDUAL: 'individual' };
export const EMPLOYER_TYPE_TO_DB = invert(EMPLOYER_TYPE_TO_API);

/** Trạng thái xác minh trên hồ sơ NTD */
export const EMPLOYER_STATUS_TO_API = {
  UNVERIFIED: 'not_submitted',
  PENDING: 'pending',
  NEEDS_MORE_INFO: 'needs_more_info',
  VERIFIED: 'verified',
  REJECTED: 'rejected',
};

/** Trạng thái từng lần gửi xác minh */
export const REQUEST_STATUS_TO_API = {
  PENDING: 'pending',
  NEEDS_MORE_INFO: 'needs_more_info',
  APPROVED: 'verified',
  REJECTED: 'rejected',
};
export const REQUEST_STATUS_TO_DB = invert(REQUEST_STATUS_TO_API);

export const JOB_STATUS_TO_API = {
  DRAFT: 'draft',
  PENDING: 'pending_review',
  CHANGES_REQUESTED: 'changes_requested',
  PUBLISHED: 'open',
  PAUSED: 'paused',
  CLOSED: 'closed',
  REJECTED: 'rejected',
  HIDDEN: 'hidden',
};
export const JOB_STATUS_TO_DB = invert(JOB_STATUS_TO_API);

export const SALARY_UNITS = ['hour', 'shift', 'day', 'week', 'month', 'task'];
export const salaryUnitToApi = (unit) => (unit ? unit.toLowerCase() : 'hour');
export const salaryUnitToDb = (unit) => (SALARY_UNITS.includes(unit) ? unit.toUpperCase() : 'HOUR');

/** dayOfWeek API: 1 = Thứ Hai … 7 = Chủ nhật */
export const DAYS_DB = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
export const dayToApi = (day) => DAYS_DB.indexOf(day) + 1;
export const dayToDb = (n) => DAYS_DB[n - 1];

export const LOCATION_LEVELS = ['province', 'district', 'ward'];

// ---------------- Đợt 2: đơn ứng tuyển, quyền riêng tư ----------------

/** SHORTLISTED (đã sàng lọc) hiển thị như "Đang xem xét" */
export const APPLICATION_STATUS_TO_API = {
  SUBMITTED: 'applied',
  REVIEWING: 'reviewing',
  SHORTLISTED: 'reviewing',
  INTERVIEWING: 'interviewing',
  OFFERED: 'offered',
  HIRED: 'hired',
  REJECTED: 'rejected',
  WITHDRAWN: 'withdrawn',
  OFFER_DECLINED: 'offer_declined',
};
export const applicationStatusToApi = (status) => APPLICATION_STATUS_TO_API[status] ?? null;

/** Đơn còn hiệu lực (active_slot = 1) — chặn nộp trùng */
export const ACTIVE_APPLICATION_STATUSES = ['SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED', 'HIRED'];
/** Đơn đã kết thúc (nhánh phụ) */
export const CLOSED_APPLICATION_STATUSES = ['REJECTED', 'WITHDRAWN', 'OFFER_DECLINED'];
/** Sinh viên được rút đơn */
export const WITHDRAWABLE_STATUSES = ['SUBMITTED', 'REVIEWING', 'SHORTLISTED'];

/** Tab trang "Đơn ứng tuyển" */
export const APPLICATION_TABS = Object.freeze({
  active: ['SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED'],
  hired: ['HIRED'],
  closed: CLOSED_APPLICATION_STATUSES,
});

/** Thanh tiến trình 5 bước */
export const APPLICATION_STEPS = ['applied', 'reviewing', 'interviewing', 'offered', 'hired'];

export const CONTACT_POLICY_TO_API = { ON_APPLY: 'on_apply', ON_INTERVIEW: 'on_interview' };
export const CONTACT_POLICY_TO_DB = invert(CONTACT_POLICY_TO_API);

export const INTERVIEW_MODE_TO_API = { ONLINE: 'online', OFFLINE: 'offline', PHONE: 'phone' };
