/**
 * toSlug('Phục vụ quán cà phê') → 'phuc-vu-quan-ca-phe'
 * Bỏ dấu tiếng Việt (normalize NFD) và xử lý riêng đ/Đ.
 */
export const toSlug = (text = '') =>
  String(text)
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s-]+/g, '-')
    .replace(/^-+|-+$/g, '');

export default toSlug;
