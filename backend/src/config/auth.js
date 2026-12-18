/**
 * Cấu hình xác thực. Các thông số có thể chỉnh qua biến môi trường (xem .env.example).
 */

const num = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const OTP_CONFIG = Object.freeze({
  length: 6,
  ttlMinutes: num(process.env.OTP_TTL_MINUTES, 10),
  maxAttempts: num(process.env.OTP_MAX_ATTEMPTS, 5),
  /** Khoá nhập sau khi sai quá số lần (phút) */
  lockMinutes: num(process.env.OTP_LOCK_MINUTES, 15),
  /** Khoảng cách tối thiểu giữa hai lần gửi mã (giây) */
  resendCooldownSeconds: num(process.env.OTP_RESEND_COOLDOWN_SECONDS, 60),
});

/** Giới hạn đăng nhập sai (chống dò mật khẩu) */
export const LOGIN_LIMIT_CONFIG = Object.freeze({
  /** Số lần sai liên tiếp cho một email trước khi tạm khoá đăng nhập email đó */
  maxFailuresPerEmail: num(process.env.LOGIN_MAX_FAILURES_PER_EMAIL, 5),
  /** Số lần sai từ một IP (mọi email) trước khi tạm chặn IP đó */
  maxFailuresPerIp: num(process.env.LOGIN_MAX_FAILURES_PER_IP, 30),
  /** Cửa sổ đếm và thời gian tạm khoá (phút) */
  windowMinutes: num(process.env.LOGIN_LIMIT_WINDOW_MINUTES, 15),
});

export const TOKEN_CONFIG = Object.freeze({
  accessTokenExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  /** Refresh token khi KHÔNG chọn "Ghi nhớ đăng nhập": cookie phiên, hết hạn sau N ngày */
  refreshTtlDays: num(process.env.REFRESH_TOKEN_TTL_DAYS, 1),
  /** Refresh token khi chọn "Ghi nhớ đăng nhập" */
  refreshRememberTtlDays: num(process.env.REFRESH_TOKEN_REMEMBER_TTL_DAYS, 30),
  passwordResetTtlMinutes: num(process.env.PASSWORD_RESET_TTL_MINUTES, 30),
});

export const REFRESH_COOKIE_NAME = 'refreshToken';

/** Cookie httpOnly chứa refresh token, chỉ gửi kèm các request /api/v1/auth */
export const refreshCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  // 'lax' dùng được khi frontend và backend cùng site (localhost:5173 ↔ localhost:5000).
  // Deploy khác domain: đổi thành 'none' (bắt buộc secure).
  sameSite: 'lax',
  path: '/api/v1/auth',
});

export const PASSWORD_SALT_ROUNDS = 10;

/** Vai trò trong API (chữ thường) ↔ users.role trong CSDL (chữ hoa) */
export const API_ROLES = Object.freeze(['student', 'employer', 'admin']);
export const SELF_REGISTER_ROLES = Object.freeze(['student', 'employer']);
