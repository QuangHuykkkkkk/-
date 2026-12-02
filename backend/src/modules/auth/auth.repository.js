import prisma from '../../config/prisma.js';
import { statusChange, writeAudit } from '../../services/audit.js';

/**
 * Truy vấn CSDL cho chức năng xác thực. Chỉ tầng service gọi các hàm này.
 */

/** Trường cần để dựng đối tượng user trả về client */
const publicUserInclude = {
  employerProfile: { select: { id: true, companyName: true } },
  _count: { select: { notifications: { where: { isRead: false } } } },
};

const OTP = 'EMAIL_VERIFICATION';
const PASSWORD_RESET = 'PASSWORD_RESET';

// ----- Users -----

/** Kèm `emailOtp`: mã OTP đang có (hoặc null) */
export const findUserByEmail = async (email) => {
  const user = await prisma.user.findUnique({ where: { email }, include: { tokens: { where: { purpose: OTP } } } });
  if (!user) return null;
  const { tokens, ...rest } = user;
  return { ...rest, emailOtp: tokens[0] ?? null };
};

export const findPublicUserById = (id) => prisma.user.findUnique({ where: { id }, include: publicUserInclude });

/** Tạo tài khoản (trạng thái UNVERIFIED) + hồ sơ sinh viên trống nếu là sinh viên + mã OTP đầu tiên */
export const createUnverifiedUser = ({ email, passwordHash, role, otp }) =>
  prisma.user.create({
    data: {
      email,
      passwordHash,
      role,
      status: 'UNVERIFIED',
      ...(role === 'STUDENT' && { studentProfile: { create: {} } }),
      tokens: { create: { purpose: OTP, ...otp } },
    },
  });

export const markEmailVerified = (userId) =>
  prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: userId },
      data: { status: 'ACTIVE', emailVerifiedAt: new Date(), lastLoginAt: new Date() },
    });
    await tx.userToken.delete({ where: { userId_purpose: { userId, purpose: OTP } } });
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
  prisma.userToken.upsert({
    where: { userId_purpose: { userId, purpose: OTP } },
    create: { userId, purpose: OTP, ...otp },
    update: otp,
  });

export const updateOtp = (userId, data) =>
  prisma.userToken.update({ where: { userId_purpose: { userId, purpose: OTP } }, data });

// ----- Refresh tokens -----

export const createRefreshToken = (data) => prisma.refreshToken.create({ data });

export const findRefreshToken = (tokenHash) =>
  prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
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

/** Tạo token mới — ghi đè token cũ (mỗi tài khoản tối đa 1 token đặt lại mật khẩu) */
export const replacePasswordResetToken = (userId, { tokenHash, expiresAt }) => {
  const data = { tokenHash, expiresAt, usedAt: null, lastSentAt: new Date() };
  return prisma.userToken.upsert({
    where: { userId_purpose: { userId, purpose: PASSWORD_RESET } },
    create: { userId, purpose: PASSWORD_RESET, ...data },
    update: data,
  });
};

export const findPasswordResetToken = (tokenHash) =>
  prisma.userToken.findFirst({ where: { purpose: PASSWORD_RESET, tokenHash } });

/** Vô hiệu liên kết đặt lại mật khẩu đang có (vd. sau khi đổi mật khẩu) */
export const invalidatePasswordResetToken = (db, userId) =>
  db.userToken.updateMany({ where: { userId, purpose: PASSWORD_RESET, usedAt: null }, data: { usedAt: new Date() } });

/**
 * Đánh dấu token đã dùng, đổi mật khẩu, đăng xuất mọi thiết bị.
 * Token mới ghi đè cùng dòng → xác định token bằng (id, token_hash), và chỉ nhận token chưa dùng.
 * @returns {Promise<boolean>} false = token vừa bị dùng / bị thay bằng token mới → không đổi mật khẩu
 */
export const resetPassword = ({ tokenId, tokenHash, userId, passwordHash }) =>
  prisma.$transaction(async (tx) => {
    const { count } = await tx.userToken.updateMany({
      where: { id: tokenId, tokenHash, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (!count) return false;
    const user = await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await writeAudit(tx, {
      action: 'account.password_reset',
      entity: { type: 'user', id: userId, label: user.email },
      summary: 'Đặt lại mật khẩu qua email',
      actor: { id: userId },
    });
    return true;
  });
