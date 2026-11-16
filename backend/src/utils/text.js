/**
 * Xử lý chuỗi tiếng Việt: bỏ dấu, tạo slug, chuẩn hoá để so khớp không phân biệt dấu / hoa thường.
 */

/** toSlug('Phục vụ quán cà phê') → 'phuc-vu-quan-ca-phe' (khớp utils/slug.js của frontend) */
export const toSlug = (text = '') =>
  String(text ?? '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s-]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** 'Phục  Vụ' → 'phuc vu' — dùng so sánh trùng tên và tìm kiếm không dấu */
export const normalizeText = (text = '') => toSlug(text).replace(/-/g, ' ');

/** 'phuc-vu-quan-ca-phe-1024' → 1024; '1024' → 1024; không có số ở cuối → null */
export const idFromSlug = (value) => {
  const match = String(value ?? '').match(/(\d+)$/);
  return match ? Number(match[1]) : null;
};

/** Chuỗi đã trim; rỗng / không phải chuỗi → null */
export const trimOrNull = (value) => {
  const text = typeof value === 'string' ? value.trim() : '';
  return text || null;
};

/** Chuỗi đã trim; không phải chuỗi → '' */
export const trimText = (value) => (typeof value === 'string' ? value.trim() : '');

/** Che các số giữa: '0312345678' → '031****678' */
export const maskMiddle = (value, keepStart = 3, keepEnd = 3) => {
  const text = String(value ?? '');
  if (text.length <= keepStart + keepEnd) return text;
  return `${text.slice(0, keepStart)}${'*'.repeat(text.length - keepStart - keepEnd)}${text.slice(-keepEnd)}`;
};
