import { REFRESH_COOKIE_NAME } from '../../config/auth.js';
import * as accountService from './account.service.js';

const ok = (res, message, data) => res.json({ success: true, message, data });
/** Refresh token của phiên hiện tại (cookie httpOnly) — để giữ lại khi đăng xuất các thiết bị khác */
const currentToken = (req) => req.cookies?.[REFRESH_COOKIE_NAME];

export const get = async (req, res) => ok(res, 'Thông tin tài khoản', await accountService.getAccount(req.user.id));

export const update = async (req, res) =>
  ok(res, 'Đã lưu thông tin tài khoản', await accountService.updateAccount(req.user.id, req.body));

export const changePassword = async (req, res) => {
  await accountService.changePassword(req.user.id, req.body, currentToken(req));
  ok(res, 'Đã đổi mật khẩu, các thiết bị khác đã được đăng xuất', null);
};

export const logoutOthers = async (req, res) =>
  ok(res, 'Đã đăng xuất các thiết bị khác', await accountService.logoutOthers(req.user.id, currentToken(req)));
