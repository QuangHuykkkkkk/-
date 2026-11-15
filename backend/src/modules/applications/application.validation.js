/**
 * Kiểm tra dữ liệu ứng tuyển và cập nhật trạng thái hồ sơ.
 */

export const EMPLOYER_STATUS_ACTIONS = ['reviewing', 'shortlisted', 'rejected'];

const str = (value) => (typeof value === 'string' ? value.trim() : '');
const PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)\d{8}$/;

export const applyValidation = (body) => {
  const errors = {};
  const name = str(body.fullName);
  if (name.length < 2 || name.length > 100) errors.fullName = 'Vui lòng nhập họ tên (2–100 ký tự)';
  const phone = str(body.phone).replace(/[\s.]/g, '');
  if (!PHONE_REGEX.test(phone)) errors.phone = 'Số điện thoại chưa đúng, ví dụ: 0912345678';
  if (str(body.school).length > 150) errors.school = 'Tên trường tối đa 150 ký tự';
  if (str(body.major).length > 150) errors.major = 'Ngành học tối đa 150 ký tự';
  if (body.yearOfStudy !== undefined && body.yearOfStudy !== null && body.yearOfStudy !== '') {
    const year = Number(body.yearOfStudy);
    if (!Number.isInteger(year) || year < 1 || year > 7) errors.yearOfStudy = 'Năm học từ 1 đến 7';
  }
  if (str(body.coverLetter).length > 2000) errors.coverLetter = 'Thư giới thiệu tối đa 2000 ký tự';
  return errors;
};

export const statusValidation = ({ status, note }) => {
  const errors = {};
  if (!EMPLOYER_STATUS_ACTIONS.includes(status)) errors.status = 'Trạng thái không hợp lệ';
  if (status === 'rejected' && str(note).length < 5) errors.note = 'Vui lòng ghi lý do từ chối (ít nhất 5 ký tự) — ứng viên sẽ nhận được';
  if (str(note).length > 500) errors.note = 'Ghi chú tối đa 500 ký tự';
  return errors;
};

export const withdrawValidation = ({ reason }) => (str(reason).length > 500 ? { reason: 'Lý do tối đa 500 ký tự' } : {});
