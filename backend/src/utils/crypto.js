import crypto from 'node:crypto';

/**
 * Băm token/mã bằng HMAC-SHA256 với JWT_SECRET để lưu CSDL (không lưu giá trị gốc).
 * Dùng cho mã OTP, refresh token, token đặt lại mật khẩu.
 */
export const hashToken = (value) =>
  crypto.createHmac('sha256', process.env.JWT_SECRET).update(String(value)).digest('hex');

/** Chuỗi ngẫu nhiên an toàn (hex) dùng làm refresh token / token đặt lại mật khẩu */
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('hex');

/** Mã OTP gồm `length` chữ số */
export const generateOtp = (length = 6) =>
  Array.from({ length }, () => crypto.randomInt(0, 10)).join('');

/** So sánh hai chuỗi hex cùng độ dài, chống timing attack */
export const safeEqual = (a, b) => {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};
