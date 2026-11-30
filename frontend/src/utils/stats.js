/** % thay đổi so với kỳ trước (1 chữ số thập phân); kỳ trước trống hoặc bằng 0 → null */
export const deltaOf = (current, previous) => {
  if (current === null || current === undefined || !previous) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
};
