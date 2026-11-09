import ApiError from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/jwt.js';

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
    return next();
  } catch {
    return next(new ApiError(401, 'UNAUTHORIZED', 'Phiên đăng nhập đã hết hạn'));
  }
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
