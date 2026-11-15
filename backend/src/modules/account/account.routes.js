import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import validate from '../../middlewares/validate.middleware.js';
import * as accountController from './account.controller.js';
import { changePasswordValidation, updateAccountValidation } from './account.validation.js';

/**
 * Prefix: /api/v1/auth/account (dưới /auth để trình duyệt gửi kèm cookie refresh token — biết phiên nào đang dùng) — mọi người dùng đã đăng nhập (sinh viên, nhà tuyển dụng, admin).
 *
 * @openapi
 * /auth/account:
 *   get:
 *     tags: [Account]
 *     summary: Thông tin tài khoản của tôi (kèm số phiên đăng nhập)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "{ id, email, role, fullName, phone, lastLoginAt, createdAt, activeSessions, employer }" }
 *   put:
 *     tags: [Account]
 *     summary: Cập nhật họ tên, số điện thoại
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { type: object, properties: { fullName: { type: string }, phone: { type: string } } }
 *     responses:
 *       200: { description: Tài khoản sau khi lưu }
 *       409: { description: PHONE_TAKEN }
 *
 * /auth/account/change-password:
 *   post:
 *     tags: [Account]
 *     summary: Đổi mật khẩu (đăng xuất các thiết bị khác)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties: { currentPassword: { type: string }, newPassword: { type: string }, confirmPassword: { type: string } }
 *     responses:
 *       200: { description: Đã đổi }
 *       400: { description: WRONG_PASSWORD / VALIDATION_ERROR }
 *
 * /auth/account/logout-others:
 *   post:
 *     tags: [Account]
 *     summary: Đăng xuất mọi thiết bị khác
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "{ revoked }" }
 */
const router = Router();
router.use(authenticate);

router.get('/', accountController.get);
router.put('/', validate(updateAccountValidation), accountController.update);
router.post('/change-password', validate(changePasswordValidation), accountController.changePassword);
router.post('/logout-others', accountController.logoutOthers);

export default router;
