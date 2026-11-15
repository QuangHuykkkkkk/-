import { auditContext, recordAudit } from '../../services/auditLog.js';
import * as userService from './user.service.js';

const ok = (res, status, message, data) => res.status(status).json({ success: true, message, data });
const ROLE_LABEL = { student: 'Sinh viên', employer: 'Nhà tuyển dụng', admin: 'Quản trị viên' };

export const list = async (req, res) => ok(res, 200, 'Lấy danh sách người dùng thành công', await userService.list(req.query));
export const detail = async (req, res) => ok(res, 200, 'Lấy thông tin người dùng thành công', await userService.detail(req.params.id));

export const createAdmin = async (req, res) => {
  const user = await userService.createAdmin(req.body);
  await recordAudit(auditContext(req), {
    action: 'user.create_admin',
    targetType: 'user',
    targetId: user.id,
    summary: `Tạo tài khoản quản trị viên ${user.email}`,
  });
  ok(res, 201, 'Đã tạo tài khoản quản trị viên', user);
};

export const lock = async (req, res) => {
  const { user } = await userService.lock(req.user.id, req.params.id, req.body.reason);
  await recordAudit(auditContext(req), {
    action: 'user.lock',
    targetType: 'user',
    targetId: user.id,
    summary: `Khoá tài khoản ${user.email}`,
    metadata: { reason: user.lockedReason },
  });
  ok(res, 200, 'Đã khoá tài khoản', user);
};

export const unlock = async (req, res) => {
  const { user, before } = await userService.unlock(req.params.id);
  await recordAudit(auditContext(req), {
    action: 'user.unlock',
    targetType: 'user',
    targetId: user.id,
    summary: `Mở khoá tài khoản ${user.email}`,
    metadata: { previousReason: before.lockedReason },
  });
  ok(res, 200, 'Đã mở khoá tài khoản', user);
};

export const changeRole = async (req, res) => {
  const { user, before } = await userService.changeRole(req.user.id, req.params.id, req.body.role);
  const from = before.role.code.toLowerCase();
  await recordAudit(auditContext(req), {
    action: 'user.change_role',
    targetType: 'user',
    targetId: user.id,
    summary: `Đổi vai trò ${user.email}: ${ROLE_LABEL[from]} → ${ROLE_LABEL[user.role]}`,
    metadata: { from, to: user.role },
  });
  ok(res, 200, 'Đã đổi vai trò. Người dùng cần đăng nhập lại.', user);
};
