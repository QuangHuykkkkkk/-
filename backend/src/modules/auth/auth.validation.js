const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^(0|\+84)\d{9,10}$/;
// Chỉ cho phép tự đăng ký với vai trò sinh viên hoặc nhà tuyển dụng
const REGISTER_ROLES = ['STUDENT', 'EMPLOYER'];

const isBlank = (value) => typeof value !== 'string' || value.trim() === '';

export const registerValidation = (body) => {
  const errors = {};
  const { email, password, confirmPassword, fullName, phone, role } = body;

  if (isBlank(fullName)) errors.fullName = 'Vui lòng nhập họ tên';
  else if (fullName.trim().length > 100) errors.fullName = 'Họ tên tối đa 100 ký tự';

  if (isBlank(email)) errors.email = 'Vui lòng nhập email';
  else if (email.trim().length > 191) errors.email = 'Email tối đa 191 ký tự';
  else if (!EMAIL_REGEX.test(email.trim())) errors.email = 'Email không hợp lệ';

  if (typeof password !== 'string' || password.length < 6) {
    errors.password = 'Mật khẩu phải có ít nhất 6 ký tự';
  } else if (password.length > 72) {
    errors.password = 'Mật khẩu tối đa 72 ký tự';
  }

  if (confirmPassword !== undefined && confirmPassword !== password) {
    errors.confirmPassword = 'Mật khẩu xác nhận không khớp';
  }

  if (phone !== undefined && phone !== null && phone !== '') {
    if (typeof phone !== 'string' || !/^\+?\d+$/.test(phone.trim())) {
      errors.phone = 'Số điện thoại chỉ được chứa chữ số';
    } else if (!PHONE_REGEX.test(phone.trim())) {
      errors.phone = 'Số điện thoại phải bắt đầu bằng 0 hoặc +84 và có 10-11 số';
    }
  }

  if (role !== undefined && !REGISTER_ROLES.includes(role)) {
    errors.role = 'Vai trò chỉ được là STUDENT hoặc EMPLOYER';
  }

  return errors;
};

export const loginValidation = (body) => {
  const errors = {};
  const { email, password } = body;

  if (isBlank(email)) errors.email = 'Vui lòng nhập email';
  if (typeof password !== 'string' || password === '') errors.password = 'Vui lòng nhập mật khẩu';

  return errors;
};
