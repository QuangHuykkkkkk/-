import prisma from '../../config/prisma.js';
import { statusChange, writeAudit } from '../../services/audit.js';

/**
 * Truy vấn CSDL cho chức năng xác thực. Chỉ tầng service gọi các hàm này.
 */

/** Trường cần để dựng đối tượng user trả về client */
const publicUserInclude = {
  role: { select: { code: true } },
  employerProfile: { select: { id: true, companyName: true } },
  _count: { select: { notifications: { where: { isRead: false } } } },
};

// ----- Users -----

export const findUserByEmail = (email) =>
  prisma.user.findUnique({ where: { email }, include: { role: { select: { code: true } }, emailOtp: true } });

export const findPublicUserById = (id) => prisma.user.findUnique({ where: { id }, include: publicUserInclude });

export const findRoleByCode = (code) => prisma.role.findUnique({ where: { code } });

/** Tạo tài khoản (trạng thái UNVERIFIED) + hồ sơ sinh viên trống nếu là sinh viên + mã OTP đầu tiên */
export const createUnverifiedUser = ({ email, passwordHash, roleId, isStudent, otp }) =>
  prisma.user.create({
    data: {
      email,
      passwordHash,
      roleId,
      status: 'UNVERIFIED',
      ...(isStudent && { studentProfile: { create: {} } }),
      emailOtp: { create: otp },
    },
  });

export const markEmailVerified = (userId) =>
  prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: userId },
      data: { status: 'ACTIVE', emailVerifiedAt: new Date(), lastLoginAt: new Date() },
    });
    await tx.emailVerificationOtp.delete({ where: { userId } });
    await tx.accountStatusHistory.create({
      data: { userId, fromStatus: 'UNVERIFIED', toStatus: 'ACTIVE', reason: 'Xác thực email bằng mã OTP' },
    });
    await writeAudit(tx, {
      action: 'account.verified',
      entity: { type: 'user', id: userId, label: user.email },
      changes: [statusChange('user', 'UNVERIFIED', 'ACTIVE')],
      actor: 'system',
    });
  });

/**
 * Trạng thái truy cập của access token: tài khoản còn hoạt động và phiên (sid) chưa bị đăng xuất.
 * Token cũ chưa có sid → chỉ kiểm tra tài khoản.
 */
export const findAccessState = async (userId, sessionId) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      status: true,
      lockedReason: true,
      ...(sessionId && {
        refreshTokens: { where: { sessionId, revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true }, take: 1 },
      }),
    },
  });
  return user && { status: user.status, lockedReason: user.lockedReason, sessionActive: !sessionId || user.refreshTokens.length > 0 };
};

export const updateLastLogin = (userId) =>
  prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });

// ----- OTP -----

export const upsertOtp = (userId, otp) =>
  prisma.emailVerificationOtp.upsert({
    where: { userId },
    create: { userId, ...otp },
    update: otp,
  });

export const updateOtp = (userId, data) => prisma.emailVerificationOtp.update({ where: { userId }, data });

// ----- Refresh tokens -----

export const createRefreshToken = (data) => prisma.refreshToken.create({ data });

export const findRefreshToken = (tokenHash) =>
  prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: { include: { role: { select: { code: true } } } } },
  });

/**
 * Xoay vòng: thu hồi token cũ và tạo token mới trong cùng một transaction.
 * @returns {Promise<boolean>} false = token cũ vừa bị thu hồi (đăng xuất / khoá tài khoản) → không cấp token mới
 */
export const rotateRefreshToken = (oldId, newData) =>
  prisma.$transaction(async (tx) => {
    const { count } = await tx.refreshToken.updateMany({ where: { id: oldId, revokedAt: null }, data: { revokedAt: new Date() } });
    if (!count) return false;
    await tx.refreshToken.create({ data: newData });
    return true;
  });

export const revokeRefreshToken = (tokenHash) =>
  prisma.refreshToken.updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } });

export const revokeAllRefreshTokens = (userId) =>
  prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });

// ----- Password reset -----

/** Tạo token mới và vô hiệu các token chưa dùng trước đó */
export const replacePasswordResetToken = (userId, data) =>
  prisma.$transaction([
    prisma.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }),
    prisma.passwordResetToken.create({ data: { userId, ...data } }),
  ]);

export const findPasswordResetToken = (tokenHash) => prisma.passwordResetToken.findUnique({ where: { tokenHash } });

/** Đổi mật khẩu, đánh dấu token đã dùng, đăng xuất mọi thiết bị */
export const resetPassword = ({ tokenId, userId, passwordHash }) =>
  prisma.$transaction(async (tx) => {
    const user = await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await tx.passwordResetToken.update({ where: { id: tokenId }, data: { usedAt: new Date() } });
    await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await writeAudit(tx, {
      action: 'account.password_reset',
      entity: { type: 'user', id: userId, label: user.email },
      summary: 'Đặt lại mật khẩu qua email',
      actor: { id: userId },
    });
  });
