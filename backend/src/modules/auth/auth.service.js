import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { LOGIN_LIMIT_CONFIG, OTP_CONFIG, PASSWORD_SALT_ROUNDS, TOKEN_CONFIG } from '../../config/auth.js';
import { createAttemptLimiter } from '../../services/attemptLimiter.js';
import { sendOtpEmail, sendPasswordResetEmail } from '../../services/emailService.js';
import { currentContext } from '../../services/requestContext.js';
import ApiError from '../../utils/ApiError.js';
import { generateOtp, hashToken, randomToken, safeEqual } from '../../utils/crypto.js';
import { signAccessToken } from '../../utils/jwt.js';
import * as authRepository from './auth.repository.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

// So sánh với hash giả khi email không tồn tại để thời gian phản hồi giống nhau
const DUMMY_HASH = bcrypt.hashSync('dummy-password-1', PASSWORD_SALT_ROUNDS);

const normalizeEmail = (email) => email.trim().toLowerCase();
const secondsUntil = (date) => Math.max(1, Math.ceil((date.getTime() - Date.now()) / 1000));
const clientUrl = () => (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();

/**
 * Đối tượng user trả về client:
 * { id, email, role, status, emailVerifiedAt, lockReason, displayName, employerProfileId, unreadNotifications }
 * role/status dùng chữ thường: 'student'|'employer'|'admin', 'unverified'|'active'|'locked'
 */
export const toPublicUser = (user) => ({
  id: user.id,
  email: user.email,
  role: user.role.toLowerCase(),
  status: user.status.toLowerCase(),
  emailVerifiedAt: user.emailVerifiedAt,
  lockReason: user.lockedReason ?? null,
  displayName: user.fullName || user.employerProfile?.companyName || user.email.split('@')[0],
  /** NTD: id hồ sơ đơn vị (nhận biết tin của chính mình); vai trò khác: null */
  employerProfileId: user.employerProfile?.id ?? null,
  unreadNotifications: user._count?.notifications ?? 0,
});

const newOtpData = () => {
  const otp = generateOtp(OTP_CONFIG.length);
  return {
    otp,
    data: {
      tokenHash: hashToken(otp),
      expiresAt: new Date(Date.now() + OTP_CONFIG.ttlMinutes * MINUTE),
      attempts: 0,
      lockedUntil: null,
      lastSentAt: new Date(),
    },
  };
};

const deliverOtp = async (email, otp) => {
  try {
    await sendOtpEmail({ to: email, otp, ttlMinutes: OTP_CONFIG.ttlMinutes });
  } catch (error) {
    // Không chặn luồng chính: người dùng có thể bấm "Gửi lại mã"
    console.error('❌ Gửi email OTP thất bại:', error.message);
  }
};

/** Tạo phiên: access token (JWT) + refresh token (lưu băm trong CSDL) */
const createSession = async (user, remember = false) => {
  const refreshToken = randomToken();
  const ttlDays = remember ? TOKEN_CONFIG.refreshRememberTtlDays : TOKEN_CONFIG.refreshTtlDays;
  const sessionId = randomUUID();
  const { ip, userAgent } = currentContext();
  await authRepository.createRefreshToken({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    sessionId,
    sessionStartedAt: new Date(),
    ip,
    userAgent,
    remember,
    expiresAt: new Date(Date.now() + ttlDays * DAY),
  });
  const accessToken = signAccessToken({ sub: user.id, role: user.role.toLowerCase(), sid: sessionId });
  return { accessToken, refreshToken, remember, refreshTtlDays: ttlDays };
};

const loadPublicUser = async (userId) => {
  const user = await authRepository.findPublicUserById(userId);
  if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại');
  return toPublicUser(user);
};

// ------------------------------------------------------------------

/** POST /auth/register → { userId } */
export const register = async ({ email, password, role }) => {
  const normalizedEmail = normalizeEmail(email);
  if (await authRepository.findUserByEmail(normalizedEmail)) {
    throw new ApiError(409, 'EMAIL_TAKEN', 'Email này đã được đăng ký');
  }

  const passwordHash = await bcrypt.hash(password, PASSWORD_SALT_ROUNDS);
  const { otp, data: otpData } = newOtpData();

  let user;
  try {
    user = await authRepository.createUnverifiedUser({
      email: normalizedEmail,
      passwordHash,
      role: role.toUpperCase(),
      otp: otpData,
    });
  } catch (error) {
    // Hai request đăng ký cùng lúc: ràng buộc unique của CSDL chặn lại
    if (error.code === 'P2002') throw new ApiError(409, 'EMAIL_TAKEN', 'Email này đã được đăng ký');
    throw error;
  }

  await deliverOtp(normalizedEmail, otp);
  return { userId: user.id };
};

/** POST /auth/verify-email → { accessToken, user } (+ refresh token cho cookie) */
export const verifyEmail = async ({ email, otp }) => {
  const user = await authRepository.findUserByEmail(normalizeEmail(email));

  if (user && user.status !== 'UNVERIFIED') {
    throw new ApiError(409, 'ALREADY_VERIFIED', 'Email đã được xác thực. Vui lòng đăng nhập.');
  }
  const record = user?.emailOtp;
  if (!record) {
    throw new ApiError(410, 'OTP_EXPIRED', 'Mã đã hết hạn. Vui lòng gửi lại mã mới.');
  }
  if (record.lockedUntil && record.lockedUntil > new Date()) {
    throw new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Bạn đã nhập sai quá nhiều lần.', {
      retryAfterSeconds: secondsUntil(record.lockedUntil),
    });
  }
  if (record.expiresAt < new Date()) {
    throw new ApiError(410, 'OTP_EXPIRED', 'Mã đã hết hạn. Vui lòng gửi lại mã mới.');
  }

  if (!safeEqual(hashToken(otp), record.tokenHash)) {
    const attempts = record.attempts + 1;
    const attemptsLeft = OTP_CONFIG.maxAttempts - attempts;
    if (attemptsLeft <= 0) {
      const lockedUntil = new Date(Date.now() + OTP_CONFIG.lockMinutes * MINUTE);
      await authRepository.updateOtp(user.id, { attempts, lockedUntil });
      throw new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Bạn đã nhập sai quá nhiều lần.', {
        retryAfterSeconds: secondsUntil(lockedUntil),
      });
    }
    await authRepository.updateOtp(user.id, { attempts });
    throw new ApiError(400, 'OTP_INVALID', `Mã không đúng, còn ${attemptsLeft} lần thử.`, { attemptsLeft });
  }

  await authRepository.markEmailVerified(user.id);
  const session = await createSession(user, false);
  return { ...session, user: await loadPublicUser(user.id) };
};

/** POST /auth/resend-otp → 204 | 429 { retryAfterSeconds } */
export const resendOtp = async ({ email }) => {
  const user = await authRepository.findUserByEmail(normalizeEmail(email));
  // Không tiết lộ email có tồn tại / đã xác thực hay chưa
  if (!user || user.status !== 'UNVERIFIED') return;

  const record = user.emailOtp;
  if (record?.lockedUntil && record.lockedUntil > new Date()) {
    throw new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Bạn đã nhập sai quá nhiều lần.', {
      retryAfterSeconds: secondsUntil(record.lockedUntil),
    });
  }
  if (record) {
    const nextAllowed = new Date(record.lastSentAt.getTime() + OTP_CONFIG.resendCooldownSeconds * 1000);
    if (nextAllowed > new Date()) {
      throw new ApiError(429, 'RESEND_TOO_SOON', 'Vui lòng chờ trước khi gửi lại mã.', {
        retryAfterSeconds: secondsUntil(nextAllowed),
      });
    }
  }

  const { otp, data } = newOtpData();
  await authRepository.upsertOtp(user.id, data);
  await deliverOtp(user.email, otp);
};

const loginWindowMs = LOGIN_LIMIT_CONFIG.windowMinutes * 60_000;
const emailLimiter = createAttemptLimiter({ max: LOGIN_LIMIT_CONFIG.maxFailuresPerEmail, windowMs: loginWindowMs });
const ipLimiter = createAttemptLimiter({ max: LOGIN_LIMIT_CONFIG.maxFailuresPerIp, windowMs: loginWindowMs });

const tooManyAttempts = (seconds) =>
  new ApiError(429, 'TOO_MANY_ATTEMPTS', `Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ${Math.ceil(seconds / 60)} phút.`, {
    retryAfterSeconds: seconds,
  });

/** POST /auth/login → { accessToken, user } (+ refresh token cho cookie) */
export const login = async ({ email, password, remember = false }) => {
  const normalized = normalizeEmail(email);
  const emailKey = `email:${normalized}`;
  const ipKey = `ip:${currentContext().ip ?? 'unknown'}`;
  const waitSeconds = Math.max(emailLimiter.retryAfter(emailKey), ipLimiter.retryAfter(ipKey));
  if (waitSeconds) throw tooManyAttempts(waitSeconds);

  const user = await authRepository.findUserByEmail(normalized);
  const isMatch = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  // Dùng chung một thông báo để không lộ email nào đã tồn tại
  if (!user || !isMatch) {
    const blocked = Math.max(emailLimiter.fail(emailKey), ipLimiter.fail(ipKey));
    if (blocked) throw tooManyAttempts(blocked);
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng');
  }
  emailLimiter.reset(emailKey);
  if (user.status === 'LOCKED') {
    throw new ApiError(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khoá', { lockReason: user.lockedReason ?? null });
  }
  if (user.status === 'UNVERIFIED') {
    throw new ApiError(403, 'EMAIL_UNVERIFIED', 'Email chưa được xác thực');
  }

  await authRepository.updateLastLogin(user.id);
  const session = await createSession(user, remember);
  return { ...session, user: await loadPublicUser(user.id) };
};

/** POST /auth/refresh → { accessToken } (refresh token được xoay vòng) */
export const refresh = async (rawToken) => {
  const invalid = () => new ApiError(401, 'REFRESH_INVALID', 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
  if (!rawToken) throw invalid();

  const record = await authRepository.findRefreshToken(hashToken(rawToken));
  if (!record || record.expiresAt < new Date()) throw invalid();

  // Kiểm tra khoá trước: khoá tài khoản thu hồi mọi phiên, nhưng người dùng vẫn cần thấy lý do bị khoá
  const { user } = record;
  if (user.status === 'LOCKED') {
    await authRepository.revokeAllRefreshTokens(user.id);
    throw new ApiError(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khoá', { lockReason: user.lockedReason ?? null });
  }

  if (record.revokedAt) throw invalid();

  const refreshToken = randomToken();
  const ttlDays = record.remember ? TOKEN_CONFIG.refreshRememberTtlDays : TOKEN_CONFIG.refreshTtlDays;
  const sessionId = record.sessionId ?? randomUUID();
  const ctx = currentContext();
  const rotated = await authRepository.rotateRefreshToken(record.id, {
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    sessionId,
    sessionStartedAt: record.sessionStartedAt ?? record.createdAt,
    ip: ctx.ip,
    userAgent: ctx.userAgent,
    remember: record.remember,
    expiresAt: new Date(Date.now() + ttlDays * DAY),
  });
  if (!rotated) throw invalid();

  return {
    accessToken: signAccessToken({ sub: user.id, role: user.role.toLowerCase(), sid: sessionId }),
    refreshToken,
    remember: record.remember,
    refreshTtlDays: ttlDays,
  };
};

/** POST /auth/logout → 204 (thu hồi refresh token hiện tại) */
export const logout = async (rawToken) => {
  if (rawToken) await authRepository.revokeRefreshToken(hashToken(rawToken));
};

/** GET /auth/me → { user } */
export const getMe = async (userId) => ({ user: await loadPublicUser(userId) });

/** POST /auth/forgot-password → luôn 204, không tiết lộ email có tồn tại hay không */
export const forgotPassword = async ({ email }) => {
  const user = await authRepository.findUserByEmail(normalizeEmail(email));
  if (!user || user.status === 'LOCKED') return;

  const token = randomToken();
  await authRepository.replacePasswordResetToken(user.id, {
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + TOKEN_CONFIG.passwordResetTtlMinutes * MINUTE),
  });

  try {
    await sendPasswordResetEmail({
      to: user.email,
      link: `${clientUrl()}/dat-lai-mat-khau?token=${token}`,
      ttlMinutes: TOKEN_CONFIG.passwordResetTtlMinutes,
    });
  } catch (error) {
    console.error('❌ Gửi email đặt lại mật khẩu thất bại:', error.message);
  }
};

/** POST /auth/reset-password → 204 | 410 TOKEN_EXPIRED */
export const resetPassword = async ({ token, password }) => {
  const expired = () => new ApiError(410, 'TOKEN_EXPIRED', 'Liên kết đặt lại mật khẩu đã hết hạn hoặc đã được sử dụng');
  const tokenHash = hashToken(token);
  const record = await authRepository.findPasswordResetToken(tokenHash);
  if (!record || record.usedAt || record.expiresAt < new Date()) throw expired();
  const passwordHash = await bcrypt.hash(password, PASSWORD_SALT_ROUNDS);
  const done = await authRepository.resetPassword({ tokenId: record.id, tokenHash, userId: record.userId, passwordHash });
  if (!done) throw expired();
};
