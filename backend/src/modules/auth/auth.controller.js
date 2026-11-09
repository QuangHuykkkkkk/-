import { REFRESH_COOKIE_NAME, refreshCookieOptions } from '../../config/auth.js';
import * as authService from './auth.service.js';

/**
 * Controller: nhận request, gọi service, trả response.
 * Thành công: { success: true, message, data } — riêng các API 204 không có body.
 * Refresh token chỉ nằm trong cookie httpOnly, không bao giờ trả trong body.
 */

const DAY = 24 * 60 * 60 * 1000;

/** Có "Ghi nhớ đăng nhập" → cookie lưu lâu dài; không → cookie phiên (mất khi đóng trình duyệt) */
const setRefreshCookie = (res, { refreshToken, remember, refreshTtlDays }) => {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...refreshCookieOptions(),
    ...(remember && { maxAge: refreshTtlDays * DAY }),
  });
};

const readRefreshCookie = (req) => req.cookies?.[REFRESH_COOKIE_NAME];

const ok = (res, status, message, data) => res.status(status).json({ success: true, message, data });

export const register = async (req, res) => {
  const data = await authService.register(req.body);
  ok(res, 201, 'Đăng ký thành công. Vui lòng kiểm tra email để lấy mã xác thực.', data);
};

export const verifyEmail = async (req, res) => {
  const { user, accessToken, ...session } = await authService.verifyEmail(req.body);
  setRefreshCookie(res, session);
  ok(res, 200, 'Xác thực email thành công', { accessToken, user });
};

export const resendOtp = async (req, res) => {
  await authService.resendOtp(req.body);
  res.status(204).end();
};

export const login = async (req, res) => {
  const { user, accessToken, ...session } = await authService.login(req.body);
  setRefreshCookie(res, session);
  ok(res, 200, 'Đăng nhập thành công', { accessToken, user });
};

export const refresh = async (req, res) => {
  try {
    const { accessToken, ...session } = await authService.refresh(readRefreshCookie(req));
    setRefreshCookie(res, session);
    ok(res, 200, 'Làm mới phiên đăng nhập thành công', { accessToken });
  } catch (error) {
    res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions());
    throw error;
  }
};

export const logout = async (req, res) => {
  await authService.logout(readRefreshCookie(req));
  res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions());
  res.status(204).end();
};

export const me = async (req, res) => {
  const data = await authService.getMe(req.user.id);
  ok(res, 200, 'Lấy thông tin thành công', data);
};

export const forgotPassword = async (req, res) => {
  await authService.forgotPassword(req.body);
  res.status(204).end();
};

export const resetPassword = async (req, res) => {
  await authService.resetPassword(req.body);
  res.status(204).end();
};
