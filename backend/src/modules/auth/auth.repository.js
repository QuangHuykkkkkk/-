import prisma from '../../config/prisma.js';

/**
 * Truy vấn CSDL cho chức năng xác thực. Chỉ tầng service gọi các hàm này.
 */

/** Trường cần để dựng đối tượng user trả về client */
const publicUserInclude = {
  role: { select: { code: true } },
  employerProfile: { select: { companyName: true } },
  _count: { select: { notifications: { where: { isRead: false } } } },
};

// ----- Người dùng -----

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
  prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { status: 'ACTIVE', emailVerifiedAt: new Date(), lastLoginAt: new Date() },
    }),
    prisma.emailVerificationOtp.delete({ where: { userId } }),
  ]);

export const updateLastLogin = (userId) =>
  prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });

// ----- Mã OTP -----

export const upsertOtp = (userId, otp) =>
  prisma.emailVerificationOtp.upsert({
    where: { userId },
    create: { userId, ...otp },
    update: otp,
  });

export const updateOtp = (userId, data) => prisma.emailVerificationOtp.update({ where: { userId }, data });

// ----- Refresh token (phiên đăng nhập) -----

export const createRefreshToken = (data) => prisma.refreshToken.create({ data });

export const findRefreshToken = (tokenHash) =>
  prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: { include: { role: { select: { code: true } } } } },
  });

/** Xoay vòng: thu hồi token cũ và tạo token mới trong cùng một transaction */
export const rotateRefreshToken = (oldId, newData) =>
  prisma.$transaction([
    prisma.refreshToken.update({ where: { id: oldId }, data: { revokedAt: new Date() } }),
    prisma.refreshToken.create({ data: newData }),
  ]);

export const revokeRefreshToken = (tokenHash) =>
  prisma.refreshToken.updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } });

export const revokeAllRefreshTokens = (userId) =>
  prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });

// ----- Đặt lại mật khẩu -----

/** Tạo token mới và vô hiệu các token chưa dùng trước đó */
export const replacePasswordResetToken = (userId, data) =>
  prisma.$transaction([
    prisma.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }),
    prisma.passwordResetToken.create({ data: { userId, ...data } }),
  ]);

export const findPasswordResetToken = (tokenHash) => prisma.passwordResetToken.findUnique({ where: { tokenHash } });

/** Đổi mật khẩu, đánh dấu token đã dùng, đăng xuất mọi thiết bị */
export const resetPassword = ({ tokenId, userId, passwordHash }) =>
  prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.passwordResetToken.update({ where: { id: tokenId }, data: { usedAt: new Date() } }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
