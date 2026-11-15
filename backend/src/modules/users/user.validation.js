/**
 * Kiểm tra dữ liệu cho chức năng quản lý người dùng (admin).
 */

export const ROLES = ['student', 'employer', 'admin'];
export const STATUSES = ['unverified', 'active', 'locked'];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const str = (value) => (typeof value === 'string' ? value.trim() : '');

export const createAdminValidation = ({ email, password, fullName }) => {
  const errors = {};
  const mail = str(email);
  if (!mail) errors.email = 'Vui lòng nhập email';
  else if (!EMAIL_REGEX.test(mail) || mail.length > 191) errors.email = 'Email chưa đúng định dạng';

  if (typeof password !== 'string' || password.length < 10) errors.password = 'Mật khẩu admin cần ít nhất 10 ký tự';
  else if (password.length > 72) errors.password = 'Mật khẩu tối đa 72 ký tự';
  else if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    errors.password = 'Mật khẩu admin cần có chữ hoa, chữ thường và số';
  }

  const name = str(fullName);
  if (name.length < 2 || name.length > 100) errors.fullName = 'Họ tên từ 2 đến 100 ký tự';
  return errors;
};

export const lockValidation = ({ reason }) => {
  const text = str(reason);
  if (text.length < 5) return { reason: 'Vui lòng nhập lý do khoá (ít nhất 5 ký tự)' };
  if (text.length > 255) return { reason: 'Lý do tối đa 255 ký tự' };
  return {};
};

export const roleValidation = ({ role }) => (ROLES.includes(role) ? {} : { role: 'Vai trò không hợp lệ' });
