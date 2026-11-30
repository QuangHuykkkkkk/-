/**
 * Danh mục loại thông báo (Đợt 3 — Bước 4.3). type khớp cột notifications.type.
 *
 * Mỗi loại: group (nhóm lọc), roles: { student|employer: { label, email (mặc định), locked?, digest? } },
 * important (hiện Toast khi mới đến), template (mẫu email trong backend/email-templates; mặc định 'generic').
 * - locked: bắt buộc gửi email (công tắc bị khoá) vì ảnh hưởng tới kết quả tuyển dụng.
 * - digest: email gộp theo ngày (gửi lúc DIGEST_HOUR giờ VN) thay vì gửi ngay.
 */

export const NOTIFICATION_GROUPS = Object.freeze({
  applications: { label: 'Đơn ứng tuyển', prefixes: ['application.'] },
  interviews: { label: 'Phỏng vấn', prefixes: ['interview.'] },
  offers: { label: 'Đề nghị', prefixes: ['offer.'] },
  jobs: { label: 'Tin tuyển dụng', prefixes: ['job.', 'saved_job.'] },
  account: { label: 'Tài khoản', prefixes: ['verification.', 'account.', 'report.', 'system'] },
});

const STUDENT = 'student';
const EMPLOYER = 'employer';

export const NOTIFICATION_TYPES = Object.freeze({
  // ---------------- Đơn ----------------
  'application.submitted': {
    group: 'applications',
    roles: {
      [STUDENT]: { label: 'Xác nhận đã gửi đơn', email: false },
      [EMPLOYER]: { label: 'Có đơn ứng tuyển mới (email gộp theo ngày)', email: true, digest: true },
    },
    important: [EMPLOYER],
  },
  'application.reviewing': { group: 'applications', roles: { [STUDENT]: { label: 'Đơn được chuyển sang xem xét', email: false } } },
  'application.rejected': {
    group: 'applications',
    roles: { [STUDENT]: { label: 'Kết quả đơn ứng tuyển', email: true } },
    template: 'application-rejected',
  },
  'application.withdrawn': { group: 'applications', roles: { [EMPLOYER]: { label: 'Ứng viên rút hồ sơ', email: false } } },

  // ---------------- Phỏng vấn ----------------
  'interview.scheduled': {
    group: 'interviews',
    roles: { [STUDENT]: { label: 'Lời mời phỏng vấn', email: true, locked: true } },
    important: [STUDENT],
    template: 'interview-scheduled',
  },
  'interview.updated': {
    group: 'interviews',
    roles: { [STUDENT]: { label: 'Lịch phỏng vấn thay đổi', email: true } },
    important: [STUDENT],
    template: 'interview-updated',
  },
  'interview.cancelled': {
    group: 'interviews',
    roles: { [STUDENT]: { label: 'Lịch phỏng vấn bị huỷ', email: true, locked: true } },
    template: 'interview-cancelled',
  },
  'interview.confirmed': { group: 'interviews', roles: { [EMPLOYER]: { label: 'Ứng viên xác nhận lịch', email: false } } },
  'interview.reschedule_requested': {
    group: 'interviews',
    roles: { [EMPLOYER]: { label: 'Ứng viên xin đổi giờ', email: true } },
    important: [EMPLOYER],
  },
  'interview.reminder': {
    group: 'interviews',
    roles: {
      [STUDENT]: { label: 'Nhắc lịch phỏng vấn (24 giờ trước)', email: true },
      [EMPLOYER]: { label: 'Nhắc lịch phỏng vấn (24 giờ trước)', email: true },
    },
  },

  // ---------------- Đề nghị ----------------
  'offer.sent': {
    group: 'offers',
    roles: { [STUDENT]: { label: 'Đề nghị nhận việc mới', email: true, locked: true } },
    important: [STUDENT],
    template: 'offer-sent',
  },
  'offer.revised': {
    group: 'offers',
    roles: { [STUDENT]: { label: 'Đề nghị được gửi phiên bản mới', email: true } },
    important: [STUDENT],
    template: 'offer-sent',
  },
  'offer.revoked': { group: 'offers', roles: { [STUDENT]: { label: 'Đề nghị bị thu hồi', email: true } } },
  'offer.expiring': { group: 'offers', roles: { [STUDENT]: { label: 'Đề nghị sắp hết hạn phản hồi', email: true } } },
  'offer.accepted': {
    group: 'offers',
    roles: { [EMPLOYER]: { label: 'Ứng viên chấp nhận đề nghị', email: true } },
    important: [EMPLOYER],
    template: 'offer-accepted',
  },
  'offer.declined': { group: 'offers', roles: { [EMPLOYER]: { label: 'Ứng viên từ chối đề nghị', email: true } } },
  'offer.expired': { group: 'offers', roles: { [EMPLOYER]: { label: 'Đề nghị hết hạn phản hồi', email: true } } },

  // ---------------- Tin ----------------
  'job.approved': { group: 'jobs', roles: { [EMPLOYER]: { label: 'Tin được duyệt', email: true } } },
  'job.changes_requested': { group: 'jobs', roles: { [EMPLOYER]: { label: 'Tin cần chỉnh sửa', email: true } } },
  'job.rejected': { group: 'jobs', roles: { [EMPLOYER]: { label: 'Tin bị từ chối', email: true } } },
  'job.hidden': { group: 'jobs', roles: { [EMPLOYER]: { label: 'Tin bị ẩn', email: true } } },
  'saved_job.closing': { group: 'jobs', roles: { [STUDENT]: { label: 'Việc đã lưu sắp hết hạn', email: false } } },
  'saved_job.closed': { group: 'jobs', roles: { [STUDENT]: { label: 'Việc đã lưu đã đóng', email: false } } },

  // ---------------- Xác minh ----------------
  'verification.approved': { group: 'account', roles: { [EMPLOYER]: { label: 'Xác minh thành công', email: true } } },
  'verification.needs_more_info': { group: 'account', roles: { [EMPLOYER]: { label: 'Xác minh cần bổ sung', email: true } } },
  'verification.rejected': { group: 'account', roles: { [EMPLOYER]: { label: 'Xác minh bị từ chối', email: true } } },

  // ---------------- Báo cáo, tài khoản (Đợt 4) ----------------
  'report.resolved': {
    group: 'account',
    roles: { [STUDENT]: { label: 'Kết quả báo cáo vi phạm', email: false }, [EMPLOYER]: { label: 'Kết quả báo cáo vi phạm', email: false } },
  },
  'account.warning': {
    group: 'account',
    roles: { [EMPLOYER]: { label: 'Cảnh báo từ quản trị viên', email: true, locked: true } },
    important: [EMPLOYER],
  },
  'account.unlocked': {
    group: 'account',
    roles: {
      [STUDENT]: { label: 'Tài khoản được mở khoá', email: true, locked: true },
      [EMPLOYER]: { label: 'Tài khoản được mở khoá', email: true, locked: true },
    },
  },
});

/** Giờ gửi email gộp theo ngày (giờ Việt Nam) */
export const DIGEST_HOUR = 8;

/** Nhóm của một type (kể cả type cũ không có trong danh mục) */
export const groupOfType = (type = '') => {
  if (NOTIFICATION_TYPES[type]) return NOTIFICATION_TYPES[type].group;
  const found = Object.entries(NOTIFICATION_GROUPS).find(([, g]) => g.prefixes.some((p) => type.startsWith(p)));
  return found ? found[0] : 'account';
};

/** Cấu hình loại thông báo cho một vai trò (null = vai trò đó không nhận loại này) */
export const typeConfigFor = (type, role) => NOTIFICATION_TYPES[type]?.roles?.[role] ?? null;

export const isImportantFor = (type, role) => Boolean(NOTIFICATION_TYPES[type]?.important?.includes(role));
