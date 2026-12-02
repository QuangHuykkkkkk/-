/**
 * Danh mục nhật ký hoạt động (Đợt 4 — Bước 2.4).
 * Thêm hành động mới: khai báo ở đây rồi gọi writeAudit() trong cùng transaction với thao tác.
 */

/** Nhóm hành động (bộ lọc trang Nhật ký) */
export const AUDIT_GROUPS = Object.freeze({
  jobs: 'Tin tuyển dụng',
  applications: 'Ứng tuyển',
  interviews: 'Phỏng vấn',
  offers: 'Đề nghị',
  verifications: 'Xác minh',
  reports: 'Báo cáo',
  accounts: 'Tài khoản',
});

const define = (group, actions) => Object.entries(actions).map(([action, label]) => [action, { group, label }]);

export const AUDIT_ACTIONS = Object.freeze(
  Object.fromEntries([
    ...define('jobs', {
      'job_post.created': 'Tạo tin nháp',
      'job_post.deleted': 'Xoá tin nháp',
      'job_post.submitted': 'Gửi duyệt tin',
      'job_post.revision_submitted': 'Gửi duyệt bản sửa',
      'job_post.revision_withdrawn': 'Rút bản chờ duyệt',
      'job_post.quick_updated': 'Cập nhật nhanh tin',
      'job_post.approved': 'Duyệt tin',
      'job_post.changes_requested': 'Yêu cầu chỉnh sửa tin',
      'job_post.rejected': 'Từ chối tin',
      'job_post.hidden': 'Ẩn tin',
      'job_post.unhidden': 'Hiển thị lại tin',
      'job_post.hidden_by_lock': 'Ẩn tin do khoá tài khoản',
      'job_post.reopened_by_unlock': 'Chuyển tin về chờ gửi duyệt lại',
      'job_post.status_changed': 'Đổi trạng thái tin',
    }),
    ...define('applications', {
      'application.submitted': 'Nộp đơn ứng tuyển',
      'application.status_changed': 'Đổi trạng thái đơn',
      'application.withdrawn': 'Rút hồ sơ',
    }),
    ...define('interviews', {
      'interview.scheduled': 'Tạo lịch phỏng vấn',
      'interview.updated': 'Sửa lịch phỏng vấn',
      'interview.cancelled': 'Huỷ lịch phỏng vấn',
      'interview.confirmed': 'Xác nhận lịch phỏng vấn',
      'interview.reschedule_requested': 'Xin đổi giờ phỏng vấn',
      'interview.reschedule_responded': 'Trả lời yêu cầu đổi giờ',
      'interview.result_recorded': 'Ghi kết quả phỏng vấn',
    }),
    ...define('offers', {
      'offer.sent': 'Gửi đề nghị',
      'offer.revised': 'Gửi phiên bản đề nghị mới',
      'offer.revoked': 'Thu hồi đề nghị',
      'offer.accepted': 'Chấp nhận đề nghị',
      'offer.declined': 'Từ chối đề nghị',
      'offer.expired': 'Đề nghị hết hạn',
    }),
    ...define('verifications', {
      'verification.submitted': 'Gửi hồ sơ xác minh',
      'verification.approved': 'Duyệt xác minh',
      'verification.needs_more_info': 'Yêu cầu bổ sung xác minh',
      'verification.rejected': 'Từ chối xác minh',
    }),
    ...define('reports', {
      'report.submitted': 'Gửi báo cáo vi phạm',
      'report.assigned': 'Nhận xử lý báo cáo',
      'report.noted': 'Thêm ghi chú báo cáo',
      'report.resolved': 'Kết luận báo cáo',
    }),
    ...define('accounts', {
      'account.verified': 'Xác thực email',
      'account.locked': 'Khoá tài khoản',
      'account.unlocked': 'Mở khoá tài khoản',
      'account.sessions_revoked': 'Đăng xuất thiết bị',
      'account.password_changed': 'Đổi mật khẩu',
      'account.password_reset': 'Đặt lại mật khẩu',
      'account.contact_updated': 'Cập nhật thông tin liên hệ',
      'account.privacy_updated': 'Cập nhật quyền riêng tư',
      'file.viewed': 'Xem tài liệu riêng tư',
    }),
  ]),
);

export const auditActionLabel = (action) => AUDIT_ACTIONS[action]?.label ?? action;

/** Loại đối tượng (bộ lọc + nhãn) */
export const AUDIT_ENTITY_LABELS = Object.freeze({
  job_post: 'Tin tuyển dụng',
  application: 'Đơn ứng tuyển',
  interview: 'Lịch phỏng vấn',
  offer: 'Đề nghị',
  verification: 'Hồ sơ xác minh',
  report: 'Báo cáo',
  user: 'Tài khoản',
  file: 'Tệp',
});

/** Trang Admin của đối tượng (null = không có trang riêng, frontend lọc nhật ký theo đối tượng) */
export const auditEntityUrl = (type, id) =>
  ({
    job_post: `/admin/kiem-duyet-tin/${id}`,
    verification: `/admin/xac-minh/${id}`,
    report: `/admin/bao-cao/${id}`,
    user: `/admin/nguoi-dung/${id}`,
  })[type] ?? null;

/** Nhãn trạng thái dùng trong tóm tắt thay đổi */
export const STATUS_LABELS = Object.freeze({
  job: {
    DRAFT: 'Nháp',
    PENDING: 'Chờ duyệt',
    CHANGES_REQUESTED: 'Cần chỉnh sửa',
    PUBLISHED: 'Đang tuyển',
    PAUSED: 'Tạm dừng',
    CLOSED: 'Đã đóng',
    REJECTED: 'Bị từ chối',
    HIDDEN: 'Bị ẩn',
  },
  application: {
    SUBMITTED: 'Mới',
    REVIEWING: 'Đang xem xét',
    SHORTLISTED: 'Đang xem xét',
    INTERVIEWING: 'Mời phỏng vấn',
    OFFERED: 'Đã gửi đề nghị',
    HIRED: 'Đã tuyển',
    REJECTED: 'Bị từ chối',
    WITHDRAWN: 'Đã rút hồ sơ',
    OFFER_DECLINED: 'Từ chối đề nghị',
  },
  interview: {
    SCHEDULED: 'Chờ xác nhận',
    CONFIRMED: 'Đã xác nhận',
    RESCHEDULE_REQUESTED: 'Xin đổi giờ',
    CANCELLED: 'Đã huỷ',
    COMPLETED: 'Đã phỏng vấn',
    NO_SHOW: 'Ứng viên vắng mặt',
  },
  offer: {
    PENDING: 'Chờ phản hồi',
    ACCEPTED: 'Đã chấp nhận',
    DECLINED: 'Đã từ chối',
    EXPIRED: 'Hết hạn',
    WITHDRAWN: 'Đã thu hồi',
    SUPERSEDED: 'Đã thay bằng bản mới',
  },
  user: { UNVERIFIED: 'Chưa xác thực', ACTIVE: 'Hoạt động', LOCKED: 'Bị khoá' },
  report: { PENDING: 'Chờ xử lý', REVIEWING: 'Đang xem xét', RESOLVED: 'Đã xử lý', REJECTED: 'Đã xử lý' },
  verification: {
    UNVERIFIED: 'Chưa gửi',
    PENDING: 'Chờ duyệt',
    NEEDS_MORE_INFO: 'Cần bổ sung',
    VERIFIED: 'Đã xác minh',
    APPROVED: 'Đã xác minh',
    REJECTED: 'Bị từ chối',
  },
});

/** Số dòng tối đa mỗi lần xuất CSV */
export const AUDIT_EXPORT_MAX = 10_000;
export const AUDIT_PAGE_SIZE = 50;
