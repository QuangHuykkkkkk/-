import ApiError from '../utils/ApiError.js';
import { verifyToken } from '../utils/jwt.js';

// Yêu cầu header: Authorization: Bearer <token>
export const authenticate = (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(new ApiError(401, 'Bạn chưa đăng nhập'));
  }

  try {
    const payload = verifyToken(token);
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch {
    next(new ApiError(401, 'Token không hợp lệ hoặc đã hết hạn'));
  }
};

// Giới hạn quyền theo vai trò, ví dụ: authorize('ADMIN', 'EMPLOYER')
export const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, 'Bạn không có quyền truy cập'));
    }
    next();
  };
