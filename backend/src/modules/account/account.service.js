import bcrypt from 'bcryptjs';
import { PASSWORD_SALT_ROUNDS } from '../../config/auth.js';
import { notifyUser } from '../../services/notify.js';
import ApiError from '../../utils/ApiError.js';
import { hashToken } from '../../utils/crypto.js';
import * as accountRepository from './account.repository.js';
import { normalizePhone } from './account.validation.js';

/**
 * Trang "Tài khoản": thông tin đăng nhập, liên hệ, đổi mật khẩu, quản lý phiên đăng nhập.
 */

const toAccount = (user, activeSessions) => ({
  id: user.id,
  email: user.email,
  role: user.role.code.toLowerCase(),
  status: user.status.toLowerCase(),
  fullName: user.fullName,
  phone: user.phone,
  emailVerifiedAt: user.emailVerifiedAt,
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
  activeSessions,
  employer: user.employerProfile
    ? {
        id: user.employerProfile.id,
        companyName: user.employerProfile.companyName,
        verificationStatus: user.employerProfile.verificationStatus.toLowerCase(),
      }
    : null,
});

const load = async (userId) => {
  const user = await accountRepository.findAccount(userId);
  if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại');
  return user;
};

const sessionHash = (rawToken) => (rawToken ? hashToken(rawToken) : null);

/** GET /account */
export const getAccount = async (userId) => toAccount(await load(userId), await accountRepository.countActiveSessions(userId));

/** PUT /account { fullName?, phone? } — số điện thoại lưu dạng 0xxxxxxxxx, không trùng tài khoản khác */
export const updateAccount = async (userId, { fullName, phone }) => {
  const data = {};
  if (fullName !== undefined) data.fullName = fullName?.trim() || null;
  if (phone !== undefined) {
    const value = phone ? normalizePhone(phone).replace(/^\+84/, '0') : null;
    if (value) {
      const owner = await accountRepository.findByPhone(value);
      if (owner && owner.id !== userId) {
        const message = 'Số điện thoại đã được dùng cho tài khoản khác';
        throw new ApiError(409, 'PHONE_TAKEN', message, {}, { phone: message });
      }
    }
    data.phone = value;
  }
  if (Object.keys(data).length) await accountRepository.updateAccount(userId, data);
  return getAccount(userId);
};

/**
 * POST /account/change-password { currentPassword, newPassword }
 * Phải đúng mật khẩu hiện tại; sau khi đổi: đăng xuất mọi thiết bị khác (giữ phiên đang dùng),
 * vô hiệu link "quên mật khẩu" còn hạn, gửi thông báo cảnh báo.
 */
export const changePassword = async (userId, { currentPassword, newPassword }, currentRefreshToken) => {
  const user = await load(userId);
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    const message = 'Mật khẩu hiện tại không đúng';
    throw new ApiError(400, 'WRONG_PASSWORD', message, {}, { currentPassword: message });
  }
  const passwordHash = await bcrypt.hash(newPassword, PASSWORD_SALT_ROUNDS);
  await accountRepository.changePassword(userId, passwordHash, sessionHash(currentRefreshToken));
  await notifyUser(userId, 'SYSTEM', {
    title: 'Mật khẩu của bạn vừa được thay đổi',
    content: 'Các thiết bị khác đã bị đăng xuất. Nếu không phải bạn thực hiện, hãy dùng "Quên mật khẩu" để lấy lại tài khoản ngay.',
  });
};

/** POST /account/logout-others → { revoked } */
export const logoutOthers = async (userId, currentRefreshToken) => {
  const { count } = await accountRepository.revokeOtherSessions(userId, sessionHash(currentRefreshToken));
  return { revoked: count };
};
