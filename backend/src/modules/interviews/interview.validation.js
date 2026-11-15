/**
 * Kiểm tra dữ liệu lịch phỏng vấn.
 */

export const MODES = ['offline', 'online', 'phone'];
const MIN_LEAD_MINUTES = 30;
const MAX_AHEAD_DAYS = 60;

const str = (value) => (typeof value === 'string' ? value.trim() : '');

/** Thời điểm ở tương lai (≥ 30 phút nữa, ≤ 60 ngày) */
const checkFuture = (value, field, label) => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return { [field]: `Vui lòng chọn ${label}` };
  if (date.getTime() < Date.now() + MIN_LEAD_MINUTES * 60000) return { [field]: `${label[0].toUpperCase()}${label.slice(1)} phải sau thời điểm hiện tại ít nhất ${MIN_LEAD_MINUTES} phút` };
  if (date.getTime() > Date.now() + MAX_AHEAD_DAYS * 86400000) return { [field]: `Chỉ hẹn trong vòng ${MAX_AHEAD_DAYS} ngày tới` };
  return {};
};

export const interviewValidation = (body) => {
  const errors = { ...checkFuture(body.scheduledAt, 'scheduledAt', 'thời gian phỏng vấn') };
  const duration = Number(body.durationMinutes ?? 30);
  if (!Number.isInteger(duration) || duration < 15 || duration > 240) errors.durationMinutes = 'Thời lượng từ 15 đến 240 phút';
  if (!MODES.includes(body.mode)) errors.mode = 'Vui lòng chọn hình thức phỏng vấn';
  if (body.mode === 'offline' && str(body.location).length < 5) errors.location = 'Vui lòng nhập địa điểm phỏng vấn';
  if (str(body.location).length > 255) errors.location = 'Địa điểm tối đa 255 ký tự';
  if (body.mode === 'online' && !/^https?:\/\/\S+$/i.test(str(body.meetingUrl))) {
    errors.meetingUrl = 'Vui lòng nhập link họp (Google Meet, Zoom…) bắt đầu bằng https://';
  }
  if (str(body.meetingUrl).length > 500) errors.meetingUrl = 'Link tối đa 500 ký tự';
  if (str(body.note).length > 1000) errors.note = 'Ghi chú tối đa 1000 ký tự';
  return errors;
};

export const rescheduleRequestValidation = (body) => {
  const errors = { ...checkFuture(body.proposedAt, 'proposedAt', 'thời gian đề xuất') };
  const reason = str(body.reason);
  if (reason.length < 5) errors.reason = 'Vui lòng nêu lý do (ít nhất 5 ký tự)';
  else if (reason.length > 1000) errors.reason = 'Lý do tối đa 1000 ký tự';
  return errors;
};

export const respondRequestValidation = (body) => {
  const errors = {};
  if (typeof body.accept !== 'boolean') errors.accept = 'accept phải là true/false';
  if (body.accept === false && str(body.note).length < 5) errors.note = 'Vui lòng nêu lý do không đồng ý (ít nhất 5 ký tự)';
  if (str(body.note).length > 1000) errors.note = 'Ghi chú tối đa 1000 ký tự';
  return errors;
};

export const cancelValidation = ({ reason }) => {
  const text = str(reason);
  if (text.length < 5) return { reason: 'Vui lòng nêu lý do huỷ (ít nhất 5 ký tự)' };
  if (text.length > 500) return { reason: 'Lý do tối đa 500 ký tự' };
  return {};
};
