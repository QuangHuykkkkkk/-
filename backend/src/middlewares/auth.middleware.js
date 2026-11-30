import * as authRepository from '../modules/auth/auth.repository.js';
import { setContextUser } from '../services/requestContext.js';
import ApiError from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/jwt.js';

const readToken = (req) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  return scheme === 'Bearer' && token ? token : null;
};

const userFromPayload = (payload) => ({ id: Number(payload.sub), role: payload.role, sessionId: payload.sid ?? null });

/**
 * Yêu cầu header: Authorization: Bearer <accessToken>
 * Thành công → req.user = { id, role, sessionId } (role: 'student' | 'employer' | 'admin')
 * - Hết hạn / sai / phiên đã bị đăng xuất → 401 UNAUTHORIZED (frontend tự gọi /auth/refresh rồi thử lại)
 * - Tài khoản bị khoá → 403 ACCOUNT_LOCKED { lockReason } (có hiệu lực ngay, không chờ access token hết hạn)
 */
export const authenticate = async (req, res, next) => {
  const token = readToken(req);
  if (!token) throw new ApiError(401, 'UNAUTHORIZED', 'Bạn chưa đăng nhập');

  let user;
  try {
    user = userFromPayload(verifyAccessToken(token));
  } catch {
    throw new ApiError(401, 'UNAUTHORIZED', 'Phiên đăng nhập đã hết hạn');
  }
  const account = await authRepository.findAccessState(user.id, user.sessionId);
  if (!account) throw new ApiError(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại');
  if (account.status === 'LOCKED') {
    throw new ApiError(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khoá', { lockReason: account.lockedReason ?? null });
  }
  if (!account.sessionActive) throw new ApiError(401, 'UNAUTHORIZED', 'Phiên đăng nhập đã bị đăng xuất');

  req.user = user;
  setContextUser(user);
  return next();
};

/**
 * Đăng nhập không bắt buộc (API công khai): token hợp lệ → req.user; không có / sai / hết hạn → bỏ qua.
 * Dùng để đánh dấu "Đã ứng tuyển" / "Đã lưu" trên thẻ tin khi sinh viên đã đăng nhập.
 */
export const optionalAuthenticate = (req, res, next) => {
  const token = readToken(req);
  if (token) {
    try {
      req.user = userFromPayload(verifyAccessToken(token));
    } catch {
      // Token hết hạn: vẫn trả dữ liệu công khai
    }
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
