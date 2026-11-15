import ApiError from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { isLocked } from '../utils/lockedUsers.js';

/**
 * Yêu cầu header: Authorization: Bearer <accessToken>
 * Thành công → req.user = { id, role } (role: 'student' | 'employer' | 'admin')
 * Hết hạn / sai → 401 UNAUTHORIZED (frontend sẽ tự gọi /auth/refresh rồi thử lại)
 */
export const authenticate = (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(new ApiError(401, 'UNAUTHORIZED', 'Bạn chưa đăng nhập'));
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = { id: Number(payload.sub), role: payload.role };
  } catch {
    return next(new ApiError(401, 'UNAUTHORIZED', 'Phiên đăng nhập đã hết hạn'));
  }
  // Tài khoản vừa bị admin khoá: chặn ngay, không chờ access token hết hạn
  if (isLocked(req.user.id)) {
    return next(new ApiError(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khoá'));
  }
  return next();
};

/** Giới hạn quyền theo vai trò, ví dụ: authorize('admin', 'employer') */
export const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập'));
    }
    return next();
  };
