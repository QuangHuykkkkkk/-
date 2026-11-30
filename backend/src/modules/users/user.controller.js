import { sendCsv } from '../../utils/csv.js';
import { todayIso } from '../../utils/date.js';
import { ok } from '../../utils/http.js';
import * as accountService from './account.service.js';
import * as service from './user.service.js';

const keyOf = (req) => req.get('Idempotency-Key');

// ---------------- Admin ----------------

export const list = async (req, res) => ok(res, await service.list(req.query));
export const exportCsv = async (req, res) => sendCsv(res, `nguoi-dung-${todayIso()}.csv`, await service.exportCsv(req.query));
export const detail = async (req, res) => ok(res, await service.detail(req.user, req.params.id));
export const lockImpact = async (req, res) => ok(res, await service.lockImpact(req.user, req.params.id));
export const lock = async (req, res) =>
  ok(res, await service.lock(req.user, req.params.id, req.body, keyOf(req)), { message: 'Đã khoá tài khoản' });
export const unlock = async (req, res) =>
  ok(res, await service.unlock(req.user, req.params.id, req.body, keyOf(req)), { message: 'Đã mở khoá tài khoản' });
export const revokeSessions = async (req, res) =>
  ok(res, await service.revokeUserSessions(req.user, req.params.id), { message: 'Đã đăng xuất mọi thiết bị' });

// ---------------- Tài khoản của tôi ----------------

export const changePassword = async (req, res) =>
  ok(res, await accountService.changePassword(req.user, req.body), { message: 'Đã đổi mật khẩu' });
export const getContact = async (req, res) => ok(res, await accountService.getContact(req.user));
export const updateContact = async (req, res) =>
  ok(res, await accountService.updateContact(req.user, req.body), { message: 'Đã lưu thay đổi' });
export const mySessions = async (req, res) => ok(res, await accountService.mySessions(req.user));
export const revokeOthers = async (req, res) =>
  ok(res, await accountService.revokeOthers(req.user), { message: 'Đã đăng xuất các thiết bị khác' });
export const revokeOne = async (req, res) =>
  ok(res, await accountService.revokeOne(req.user, req.params.id), { message: 'Đã đăng xuất thiết bị' });
