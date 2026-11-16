import ApiError from './ApiError.js';

/**
 * Tiện ích dùng chung cho controller / service của các module Đợt 1.
 * Lỗi theo từng ô trả dạng { code, fields: { tenTruong: 'thông báo' } } — khớp frontend (utils/apiErrors.js).
 */

/** Response thành công: { success: true, message, data } */
export const ok = (res, data, { status = 200, message = 'Thành công' } = {}) =>
  res.status(status).json({ success: true, message, data });

/** 422 VALIDATION_ERROR kèm fields (và các trường bổ sung như missingDocuments) */
export const validationError = (fields, message, extra = {}) =>
  new ApiError(422, 'VALIDATION_ERROR', message ?? Object.values(fields)[0] ?? 'Dữ liệu không hợp lệ', {
    fields,
    ...extra,
  });

/** Ném 422 nếu fields có lỗi */
export const assertValid = (fields, message) => {
  if (Object.keys(fields).length) throw validationError(fields, message);
};

export const versionConflict = (currentVersion) =>
  new ApiError(409, 'VERSION_CONFLICT', 'Dữ liệu đã được người khác cập nhật', { currentVersion });

export const notFound = (message = 'Không tìm thấy dữ liệu') => new ApiError(404, 'NOT_FOUND', message);

/** Số nguyên dương hoặc null (dùng cho id trong query / body) */
export const toId = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** '3,5,x' | [3, 5] → [3, 5] (bỏ giá trị không hợp lệ, không trùng) */
export const toIdList = (value) => {
  const raw = Array.isArray(value) ? value : String(value ?? '').split(',');
  return [...new Set(raw.map(toId).filter(Boolean))];
};

/** Chuỗi '1' | 'true' → true */
export const toBool = (value) => value === true || value === 'true' || value === '1' || value === 1;

/** page / pageSize từ query, có giới hạn */
export const parsePaging = (query = {}, { defaultSize = 20, maxSize = 100 } = {}) => {
  const page = Math.max(Number.parseInt(query.page, 10) || 1, 1);
  const pageSize = Math.min(Math.max(Number.parseInt(query.pageSize, 10) || defaultSize, 1), maxSize);
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
};

/** Phân trang mảng đã lọc / sắp xếp trong bộ nhớ */
export const paginate = (items, { page, pageSize }) => ({
  items: items.slice((page - 1) * pageSize, page * pageSize),
  total: items.length,
  page,
  pageSize,
});

/** Mã lỗi Prisma vi phạm ràng buộc duy nhất */
export const isUniqueViolation = (error) => error?.code === 'P2002';
