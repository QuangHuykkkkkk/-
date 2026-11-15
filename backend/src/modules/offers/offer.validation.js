import { MIN_WAGE } from '../../config/jobs.js';

/**
 * Kiểm tra dữ liệu đề nghị nhận việc.
 */

const SALARY_TYPES = ['hourly', 'daily', 'monthly', 'negotiable'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (value) => (typeof value === 'string' ? value.trim() : '');
/** Hôm nay theo giờ Việt Nam + n ngày (yyyy-mm-dd) */
const vnDay = (offset = 0) => new Date(Date.now() + 7 * 3600000 + offset * 86400000).toISOString().slice(0, 10);

export const offerValidation = (body) => {
  const errors = {};
  const start = str(body.startDate);
  if (!DATE.test(start)) errors.startDate = 'Vui lòng chọn ngày bắt đầu làm việc';
  else if (start < vnDay(0)) errors.startDate = 'Ngày bắt đầu không được ở quá khứ';
  else if (start > vnDay(90)) errors.startDate = 'Ngày bắt đầu trong vòng 90 ngày tới';

  if (!SALARY_TYPES.includes(body.salaryType)) errors.salaryType = 'Vui lòng chọn hình thức trả lương';
  else if (body.salaryType !== 'negotiable') {
    const salary = Number(body.offeredSalary);
    const min = MIN_WAGE[body.salaryType.toUpperCase()];
    if (!Number.isInteger(salary)) errors.offeredSalary = 'Vui lòng nhập mức lương';
    else if (salary < min) errors.offeredSalary = `Thấp hơn lương tối thiểu (${min.toLocaleString('vi-VN')} đ)`;
    else if (salary > 100000000) errors.offeredSalary = 'Mức lương không hợp lệ';
  }

  const expires = str(body.expiresAt);
  if (!DATE.test(expires)) errors.expiresAt = 'Vui lòng chọn hạn trả lời';
  else if (expires < vnDay(1) || expires > vnDay(14)) errors.expiresAt = 'Hạn trả lời từ ngày mai đến tối đa 14 ngày';
  else if (DATE.test(start) && expires > start) errors.expiresAt = 'Hạn trả lời phải trước hoặc bằng ngày bắt đầu làm việc';

  if (str(body.workSchedule).length > 500) errors.workSchedule = 'Lịch làm việc tối đa 500 ký tự';
  if (str(body.message).length > 2000) errors.message = 'Lời nhắn tối đa 2000 ký tự';
  return errors;
};

export const respondValidation = ({ note }) => (str(note).length > 1000 ? { note: 'Lời nhắn tối đa 1000 ký tự' } : {});

export const withdrawValidation = ({ reason }) => {
  const text = str(reason);
  if (text.length < 5) return { reason: 'Vui lòng nêu lý do thu hồi (ít nhất 5 ký tự)' };
  if (text.length > 500) return { reason: 'Lý do tối đa 500 ký tự' };
  return {};
};
