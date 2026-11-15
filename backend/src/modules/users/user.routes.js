import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import validate from '../../middlewares/validate.middleware.js';
import * as userController from './user.controller.js';
import { createAdminValidation, lockValidation, roleValidation } from './user.validation.js';

/**
 * Prefix: /api/v1/admin/users — chỉ admin.
 *
 * @openapi
 * /admin/users:
 *   get:
 *     tags: [Admin - Users]
 *     summary: Danh sách người dùng
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: q, schema: { type: string }, description: "Email, họ tên, SĐT, tên đơn vị" }
 *       - { in: query, name: role, schema: { type: string, enum: [student, employer, admin] } }
 *       - { in: query, name: status, schema: { type: string, enum: [unverified, active, locked] } }
 *       - { in: query, name: page, schema: { type: integer } }
 *     responses:
 *       200: { description: "{ items, total, page, pageSize }" }
 *   post:
 *     tags: [Admin - Users]
 *     summary: Tạo tài khoản quản trị viên
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password, fullName]
 *             properties:
 *               email: { type: string }
 *               password: { type: string, description: "≥ 10 ký tự, có chữ hoa, chữ thường, số" }
 *               fullName: { type: string }
 *     responses:
 *       201: { description: Đã tạo }
 *       409: { description: EMAIL_TAKEN }
 *
 * /admin/users/{id}:
 *   get:
 *     tags: [Admin - Users]
 *     summary: Chi tiết người dùng + tin tuyển dụng + lịch sử xử lý
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Thành công }
 *
 * /admin/users/{id}/lock:
 *   post:
 *     tags: [Admin - Users]
 *     summary: Khoá tài khoản (đăng xuất mọi thiết bị, chặn ngay lập tức)
 *     description: Tin tuyển dụng của nhà tuyển dụng bị khoá không còn hiện trên trang tìm việc.
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { required: true, content: { application/json: { schema: { type: object, properties: { reason: { type: string } } } } } }
 *     responses:
 *       200: { description: Đã khoá }
 *       409: { description: "CANNOT_LOCK_SELF | ALREADY_LOCKED | LAST_ADMIN" }
 *
 * /admin/users/{id}/unlock:
 *   post:
 *     tags: [Admin - Users]
 *     summary: Mở khoá tài khoản
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Đã mở khoá }
 *
 * /admin/users/{id}/role:
 *   post:
 *     tags: [Admin - Users]
 *     summary: Đổi vai trò (người dùng phải đăng nhập lại)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { required: true, content: { application/json: { schema: { type: object, properties: { role: { type: string, enum: [student, employer, admin] } } } } } }
 *     responses:
 *       200: { description: Đã đổi }
 *       409: { description: "CANNOT_CHANGE_SELF | SAME_ROLE | LAST_ADMIN" }
 */
const router = Router();
router.use(authenticate, authorize('admin'));

router.get('/', userController.list);
router.post('/', validate(createAdminValidation), userController.createAdmin);
router.get('/:id', userController.detail);
router.post('/:id/lock', validate(lockValidation), userController.lock);
router.post('/:id/unlock', userController.unlock);
router.post('/:id/role', validate(roleValidation), userController.changeRole);

export default router;
