import prisma from '../config/prisma.js';

/**
 * Đánh dấu thẻ tin cho sinh viên đang đăng nhập (Đợt 2): applied (có đơn còn hiệu lực), saved (đã lưu).
 * Một lần truy vấn cho cả trang kết quả — JobCard không phải gọi API riêng.
 */

/** @returns {Promise<{ applied: Set<number>, saved: Set<number> } | null>} null khi không phải sinh viên */
export const studentJobFlags = async (user, jobIds) => {
  if (user?.role !== 'student') return null;
  const profile = await prisma.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
  if (!profile || !jobIds.length) return { applied: new Set(), saved: new Set() };
  const [applied, saved] = await Promise.all([
    prisma.application.findMany({ where: { studentProfileId: profile.id, jobPostId: { in: jobIds }, activeSlot: 1 }, select: { jobPostId: true } }),
    prisma.savedJob.findMany({ where: { studentProfileId: profile.id, jobPostId: { in: jobIds } }, select: { jobPostId: true } }),
  ]);
  return { applied: new Set(applied.map((a) => a.jobPostId)), saved: new Set(saved.map((s) => s.jobPostId)) };
};

const mark = (cards, flags) => cards.map((card) => ({ ...card, applied: flags.applied.has(card.id), saved: flags.saved.has(card.id) }));

/**
 * Thêm applied / saved vào các mảng thẻ tin trong kết quả, và appliedJobIds / savedJobIds ở cấp cao nhất.
 * @param {object|Array} result kết quả service (mảng thẻ, hoặc object có các khoá chứa mảng thẻ)
 * @param {string[]} keys khoá chứa mảng thẻ (bỏ trống khi result là mảng)
 */
export const annotateJobCards = async (user, result, keys = []) => {
  if (user?.role !== 'student') return result;
  const lists = Array.isArray(result) ? [result] : keys.map((k) => result[k] ?? []);
  const ids = [...new Set(lists.flat().map((c) => c.id))];
  const flags = await studentJobFlags(user, ids);
  if (Array.isArray(result)) return mark(result, flags);
  const next = { ...result };
  keys.forEach((k) => {
    if (Array.isArray(next[k])) next[k] = mark(next[k], flags);
  });
  next.appliedJobIds = [...flags.applied];
  next.savedJobIds = [...flags.saved];
  return next;
};
