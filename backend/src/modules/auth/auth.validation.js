import { OTP_CONFIG, SELF_REGISTER_ROLES } from '../../config/auth.js';

/**
 * Mỗi validator nhận req.body và trả về { field: message } (rỗng = hợp lệ).
 * Thông báo nói rõ cách sửa, khớp với kiểm tra phía frontend.
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_REGEX = new RegExp(`^\\d{${OTP_CONFIG.length}}$`);

const isBlank = (value) => typeof value !== 'string' || value.trim() === '';

const checkEmail = (email, errors) => {
  if (isBlank(email)) errors.email = 'Vui lòng nhập email';
  else if (!EMAIL_REGEX.test(email.trim()) || email.trim().length > 191) {
    errors.email = 'Email chưa đúng định dạng, ví dụ: ten@gmail.com';
  }
};

/** Quy tắc mật khẩu: ≥ 8 ký tự, có cả chữ và số (tối đa 72 ký tự — giới hạn của bcrypt) */
export const checkNewPassword = (password, errors, field = 'password') => {
  if (typeof password !== 'string' || password === '') errors[field] = 'Vui lòng nhập mật khẩu';
  else if (password.length < 8) errors[field] = 'Mật khẩu cần ít nhất 8 ký tự';
  else if (password.length > 72) errors[field] = 'Mật khẩu tối đa 72 ký tự';
  else if (!/[A-Za-zÀ-ỹ]/.test(password) || !/\d/.test(password)) {
    errors[field] = 'Mật khẩu cần có cả chữ và số';
  }
};

export const registerValidation = ({ email, password, role }) => {
  const errors = {};
  checkEmail(email, errors);
  checkNewPassword(password, errors);
  if (!SELF_REGISTER_ROLES.includes(role)) errors.role = 'Vai trò chỉ được là student hoặc employer';
  return errors;
};

export const verifyEmailValidation = ({ email, otp }) => {
  const errors = {};
  checkEmail(email, errors);
  if (typeof otp !== 'string' || !OTP_REGEX.test(otp)) {
    errors.otp = `Mã xác thực gồm ${OTP_CONFIG.length} chữ số`;
  }
  return errors;
};

export const emailOnlyValidation = ({ email }) => {
  const errors = {};
  checkEmail(email, errors);
  return errors;
};

export const loginValidation = ({ email, password, remember }) => {
  const errors = {};
  checkEmail(email, errors);
  if (typeof password !== 'string' || password === '') errors.password = 'Vui lòng nhập mật khẩu';
  if (remember !== undefined && typeof remember !== 'boolean') errors.remember = 'remember phải là true/false';
  return errors;
};

export const resetPasswordValidation = ({ token, password }) => {
  const errors = {};
  if (isBlank(token)) errors.token = 'Thiếu token đặt lại mật khẩu';
  checkNewPassword(password, errors);
  return errors;
};
