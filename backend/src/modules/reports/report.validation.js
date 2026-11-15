/**
 * Kiểm tra dữ liệu báo cáo vi phạm.
 */

export const TARGET_TYPES = ['job', 'employer'];
export const REASONS = ['scam', 'misleading_information', 'inappropriate_content', 'discrimination', 'spam', 'other'];

const str = (value) => (typeof value === 'string' ? value.trim() : '');
const URL_REGEX = /^https?:\/\/\S+$/i;

export const createReportValidation = ({ targetType, targetId, reason, description, evidenceUrl }) => {
  const errors = {};
  if (!TARGET_TYPES.includes(targetType)) errors.targetType = 'Đối tượng báo cáo không hợp lệ';
  if (!Number.isInteger(Number(targetId)) || Number(targetId) < 1) errors.targetId = 'Thiếu đối tượng báo cáo';
  if (!REASONS.includes(reason)) errors.reason = 'Vui lòng chọn lý do báo cáo';
  const text = str(description);
  if (text.length < 10) errors.description = 'Vui lòng mô tả cụ thể (ít nhất 10 ký tự) để chúng tôi xử lý nhanh hơn';
  else if (text.length > 1000) errors.description = 'Mô tả tối đa 1000 ký tự';
  const url = str(evidenceUrl);
  if (url && (!URL_REGEX.test(url) || url.length > 500)) errors.evidenceUrl = 'Đường dẫn bằng chứng cần bắt đầu bằng http:// hoặc https://';
  return errors;
};

const checkNote = (note) => {
  const text = str(note);
  if (text.length < 5) return { note: 'Vui lòng ghi kết luận xử lý (ít nhất 5 ký tự)' };
  if (text.length > 1000) return { note: 'Kết luận tối đa 1000 ký tự' };
  return {};
};

export const resolveValidation = (body) => {
  const errors = checkNote(body.note);
  for (const field of ['hideJob', 'lockEmployer']) {
    if (body[field] !== undefined && typeof body[field] !== 'boolean') errors[field] = `${field} phải là true/false`;
  }
  return errors;
};

export const dismissValidation = (body) => checkNote(body.note);
