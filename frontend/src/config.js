/**
 * Cấu hình chung của ứng dụng.
 * Các thông số OTP là giả định cho Đợt 0 — chỉnh tại đây khi backend chốt.
 */

export const APP_NAME = 'Việc Làm SV';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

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
