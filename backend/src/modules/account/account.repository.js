import prisma from '../../config/prisma.js';

/**
 * Truy vấn CSDL cho trang "Tài khoản" (mọi vai trò).
 */

export const findAccount = (userId) =>
  prisma.user.findUnique({
    where: { id: userId },
    include: {
      role: { select: { code: true } },
      employerProfile: { select: { id: true, companyName: true, verificationStatus: true } },
    },
  });

export const findByPhone = (phone) => prisma.user.findUnique({ where: { phone }, select: { id: true } });

export const updateAccount = (userId, data) => prisma.user.update({ where: { id: userId }, data });

/** Số phiên đăng nhập còn hiệu lực */
export const countActiveSessions = (userId) =>
  prisma.refreshToken.count({ where: { userId, revokedAt: null, expiresAt: { gt: new Date() } } });

const otherSessions = (userId, keepHash) => ({
  where: { userId, revokedAt: null, ...(keepHash && { tokenHash: { not: keepHash } }) },
  data: { revokedAt: new Date() },
});

/** Thu hồi mọi phiên, trừ phiên có tokenHash = keepHash (phiên đang dùng) */
export const revokeOtherSessions = (userId, keepHash) => prisma.refreshToken.updateMany(otherSessions(userId, keepHash));

/** Đổi mật khẩu + thu hồi các phiên khác + vô hiệu link đặt lại mật khẩu cũ — trong một giao dịch */
export const changePassword = (userId, passwordHash, keepHash) =>
  prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.refreshToken.updateMany(otherSessions(userId, keepHash)),
    prisma.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }),
  ]);
