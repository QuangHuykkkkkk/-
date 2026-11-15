/**
 * Đọc ?page=&pageSize= an toàn.
 * @returns {{ page: number, pageSize: number, skip: number, take: number }}
 */
export const parsePage = (query, { defaultSize = 10, maxSize = 50 } = {}) => {
  const pageSize = Math.min(Math.max(Number(query.pageSize) || defaultSize, 1), maxSize);
  const page = Math.max(Number(query.page) || 1, 1);
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
};

/** Chuỗi tìm kiếm đã cắt khoảng trắng, tối đa 100 ký tự; rỗng → null */
export const searchText = (value) => String(value ?? '').trim().slice(0, 100) || null;
