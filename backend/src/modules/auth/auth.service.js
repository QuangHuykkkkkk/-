import bcrypt from 'bcryptjs';
import ApiError from '../../utils/ApiError.js';
import { signToken } from '../../utils/jwt.js';
import * as authRepository from './auth.repository.js';

const SALT_ROUNDS = 10;

// Bỏ mật khẩu trước khi trả về client
const toPublicUser = ({ password, ...user }) => user;

const buildAuthResult = (user) => ({
  user: toPublicUser(user),
  accessToken: signToken({ sub: user.id, role: user.role }),
});

// Đưa +84 về 0 để 0912345678 và +84912345678 được coi là cùng một số
const normalizePhone = (phone) => {
  if (!phone) return null;
  const trimmed = phone.trim();
  return trimmed.startsWith('+84') ? '0' + trimmed.slice(3) : trimmed;
};

const EMAIL_TAKEN = { email: 'Email đã được sử dụng' };
const PHONE_TAKEN = { phone: 'Số điện thoại đã được sử dụng' };

export const register = async ({ email, password, fullName, phone, role }) => {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPhone = normalizePhone(phone);

  const [emailOwner, phoneOwner] = await Promise.all([
    authRepository.findUserByEmail(normalizedEmail),
    normalizedPhone ? authRepository.findUserByPhone(normalizedPhone) : null,
  ]);

  const errors = { ...(emailOwner && EMAIL_TAKEN), ...(phoneOwner && PHONE_TAKEN) };
  if (Object.keys(errors).length > 0) {
    throw new ApiError(409, Object.values(errors).join(', '), errors);
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  try {
    const user = await authRepository.createUser({
      email: normalizedEmail,
      password: passwordHash,
      fullName: fullName.trim(),
      phone: normalizedPhone,
      role: role || 'CANDIDATE',
    });
    return buildAuthResult(user);
  } catch (err) {
    // Hai request đăng ký cùng lúc: database chặn bằng ràng buộc unique
    if (err.code === 'P2002') {
      const fields = String(err.meta?.target ?? '');
      const dupErrors = fields.includes('phone') ? PHONE_TAKEN : EMAIL_TAKEN;
      throw new ApiError(409, Object.values(dupErrors)[0], dupErrors);
    }
    throw err;
  }
};

export const login = async ({ email, password }) => {
  const user = await authRepository.findUserByEmail(email.trim().toLowerCase());

  // Dùng chung một thông báo để không lộ email nào đã tồn tại
  const isMatch = user && (await bcrypt.compare(password, user.password));
  if (!isMatch) {
    throw new ApiError(401, 'Email hoặc mật khẩu không đúng');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Tài khoản đã bị khóa');
  }

  return buildAuthResult(user);
};

export const getMe = async (userId) => {
  const user = await authRepository.findUserById(userId);
  if (!user) throw new ApiError(404, 'Không tìm thấy người dùng');
  return toPublicUser(user);
};
