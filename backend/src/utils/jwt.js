import jwt from 'jsonwebtoken';
import { TOKEN_CONFIG } from '../config/auth.js';

/**
 * Access token (JWT, ngắn hạn) — gửi qua header Authorization: Bearer <token>.
 * Payload: { sub: userId, role: 'student'|'employer'|'admin', sid?: mã phiên đăng nhập }
 */
export const signAccessToken = (payload) =>
  jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: TOKEN_CONFIG.accessTokenExpiresIn });

export const verifyAccessToken = (token) => jwt.verify(token, process.env.JWT_SECRET);
