/**
 * Cấu hình chung của ứng dụng.
 * Các thông số OTP là giả định cho Đợt 0 — chỉnh tại đây khi backend chốt.
 */

export const APP_NAME = 'Việc Làm SV';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

/**
 * Khi VITE_USE_MOCK=false: các API có đường dẫn bắt đầu bằng một trong các tiền tố này vẫn dùng
 * dữ liệu giả lập (backend chưa làm), còn lại gọi backend thật. Ví dụ: "/admin/catalog,/catalog,/files"
 */
export const MOCK_PATHS = (import.meta.env.VITE_MOCK_PATHS ?? '')
  .split(',')
  .map((path) => path.trim())
  .filter(Boolean);

/** Giới hạn dung lượng tệp tải lên (byte) */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const OTP_CONFIG = Object.freeze({
  length: 6,
  ttlMinutes: 10,
  maxAttempts: 5,
  resendCooldownSeconds: 60,
});

/** Thời gian chờ trước khi được gửi lại email đặt lại mật khẩu (giây) */
export const FORGOT_PASSWORD_COOLDOWN_SECONDS = 60;

/** Trang chủ theo vai trò */
export const ROLE_HOME = Object.freeze({
  student: '/sinh-vien',
  employer: '/ntd',
  admin: '/admin',
});

export const SUPPORT_CONTACT = Object.freeze({
  email: 'hotro@vieclamsv.vn',
  phone: '1900 0000',
});

/** Khoá localStorage */
export const STORAGE_KEYS = Object.freeze({
  sidebarCollapsed: 'app.sidebarCollapsed',
  theme: 'app.theme',
});

/** Tin tuyển dụng (Đợt 1 — Bước 3) */
export const JOB_CONFIG = Object.freeze({
  /** Tự lưu nháp mỗi N mili giây khi có thay đổi */
  autosaveMs: 30_000,
  /** Hạn nộp tối đa tính từ hôm nay (ngày) */
  deadlineMaxDays: 90,
  /** Lương theo giờ thấp hơn mức này → cảnh báo mềm */
  lowHourlyWage: 20_000,
  maxSkills: 15,
  headcountMax: 1000,
});

/**
 * Từ khoá nhạy cảm — kiểm tra phía giao diện trước khi gửi duyệt (không chặn gửi).
 * So khớp không phân biệt hoa thường.
 */
export const SENSITIVE_KEYWORDS = Object.freeze([
  'đặt cọc',
  'phí hồ sơ',
  'phí đào tạo',
  'giữ cccd',
  'giữ căn cước',
  'giữ bằng',
  'chuyển khoản trước',
  'nộp tiền',
  'mua hàng trước',
]);
