import { checkNewPassword } from '../auth/auth.validation.js';

/**
 * Validator trang Tài khoản — trả về { field: message } (rỗng = hợp lệ).
 */

/** Số di động Việt Nam: 0xxxxxxxxx hoặc +84xxxxxxxxx (10 số) */
export const PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
export const normalizePhone = (phone) => phone.replace(/[\s.-]/g, '');

export const updateAccountValidation = ({ fullName, phone }) => {
  const errors = {};
  if (fullName !== undefined && fullName !== null) {
    if (typeof fullName !== 'string') errors.fullName = 'Họ tên không hợp lệ';
    else if (fullName.trim().length > 100) errors.fullName = 'Họ tên tối đa 100 ký tự';
    else if (fullName.trim() && !/^[\p{L}\s'.-]+$/u.test(fullName.trim())) errors.fullName = 'Họ tên chỉ gồm chữ cái và khoảng trắng';
  }
  if (phone !== undefined && phone !== null && phone !== '') {
    if (typeof phone !== 'string' || !PHONE_REGEX.test(normalizePhone(phone))) {
      errors.phone = 'Số điện thoại chưa đúng, ví dụ: 0912345678';
    }
  }
  return errors;
};

export const changePasswordValidation = ({ currentPassword, newPassword, confirmPassword }) => {
  const errors = {};
  if (typeof currentPassword !== 'string' || currentPassword === '') errors.currentPassword = 'Vui lòng nhập mật khẩu hiện tại';
  checkNewPassword(newPassword, errors, 'newPassword');
  if (!errors.newPassword && newPassword === currentPassword) errors.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại';
  if (confirmPassword !== undefined && confirmPassword !== newPassword) errors.confirmPassword = 'Mật khẩu nhập lại không khớp';
  return errors;
};
