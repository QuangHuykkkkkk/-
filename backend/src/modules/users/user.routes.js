import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as controller from './user.controller.js';

/**
 * Admin › Người dùng (Đợt 4 — Bước 2) và Tài khoản của tôi (Đợt 5 — Bước 5). Prefix /api/v1.
 *
 * @openapi
 * /admin/users:
 *   get:
 *     tags: [Admin - Users]
 *     summary: Danh sách người dùng
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: q, description: Tên hoặc email, schema: { type: string } }
 *       - { in: query, name: role, schema: { type: string, enum: [student, employer, admin] } }
 *       - { in: query, name: status, schema: { type: string, enum: [unverified, active, locked] } }
 *       - { in: query, name: verification, description: Chỉ áp dụng cho NTD, schema: { type: string, enum: [not_submitted, pending, needs_more_info, verified, rejected] } }
 *       - { in: query, name: from, schema: { type: string, format: date } }
 *       - { in: query, name: to, schema: { type: string, format: date } }
 *       - { in: query, name: sort, description: "email | role | status | createdAt | lastLoginAt; thêm '-' ở đầu = giảm dần", schema: { type: string, default: -createdAt } }
 *       - { in: query, name: page, schema: { type: integer } }
 *     responses: { 200: { description: "{ items, total, page, pageSize, sort }" } }
 *
 * /admin/users/export.csv:
 *   get:
 *     tags: [Admin - Users]
 *     summary: Xuất CSV theo bộ lọc hiện tại (không có SĐT, email che một phần)
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { description: text/csv }, 422: { description: "TOO_MANY_ROWS { total, max }" } }
 *
 * /admin/users/{id}:
 *   get:
 *     tags: [Admin - Users]
 *     summary: Chi tiết người dùng
 *     description: "allowedActions: lock | unlock | revoke_sessions (rỗng với quản trị viên và chính mình). statusHistory.actor = null → Hệ thống."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: "{ user, profileSummary, counts, statusHistory, sessions, allowedActions }" }, 404: { description: NOT_FOUND } }
 *
 * /admin/users/{id}/lock-impact:
 *   get:
 *     tags: [Admin - Users]
 *     summary: Xem trước ảnh hưởng khi khoá
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { role: employer, hiddenJobs: 2, pendingJobs: 1, activeApplications: 8, upcomingInterviews: 1, openOffers: 1, notes: ["Lịch sử ứng tuyển và dữ liệu kiểm duyệt được giữ nguyên"] } } } } }
 *
 * /admin/users/{id}/lock:
 *   post:
 *     tags: [Admin - Users]
 *     summary: Khoá tài khoản (Idempotency-Key)
 *     description: "Đăng xuất mọi thiết bị ngay. NTD: ẩn tin đang công khai, huỷ lịch phỏng vấn sắp tới và thu hồi đề nghị đang mở (có báo ứng viên); đơn ứng tuyển giữ nguyên. publicMessage (mặc định = reason) hiện cho người dùng khi đăng nhập."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { reason: "Lừa đảo", publicMessage: "Tài khoản vi phạm quy định về an toàn tuyển dụng", reportId: 8, confirmEmail: ntd@example.com } } } }
 *     responses: { 200: { description: "{ id, status, hiddenJobs, cancelledInterviews, revokedOffers }" }, 403: { description: Tài khoản quản trị viên / chính mình }, 409: { description: ALREADY_LOCKED }, 422: { description: "EMAIL_MISMATCH | VALIDATION_ERROR" } }
 *
 * /admin/users/{id}/unlock:
 *   post:
 *     tags: [Admin - Users]
 *     summary: Mở khoá (Idempotency-Key)
 *     description: Tin từng bị ẩn do khoá chuyển về "Cần chỉnh sửa", NTD phải gửi duyệt lại.
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { reason: "Đã xác minh lại thông tin" } } } }
 *     responses: { 200: { description: "{ id, status, reopenedJobs }" }, 409: { description: NOT_LOCKED } }
 *
 * /admin/users/{id}/revoke-sessions:
 *   post:
 *     tags: [Admin - Users]
 *     summary: Đăng xuất người dùng khỏi mọi thiết bị
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: "{ revokedSessions }" } }
 *
 * /me/password:
 *   post:
 *     tags: [Account]
 *     summary: Đổi mật khẩu
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { currentPassword: MatKhauCu1, newPassword: MatKhauMoi2, signOutOthers: true } } } }
 *     responses: { 200: { description: "{ revokedSessions }" }, 400: { description: "WRONG_PASSWORD { fields.currentPassword }" }, 422: { description: VALIDATION_ERROR } }
 *
 * /me/contact:
 *   get:
 *     tags: [Account]
 *     summary: Thông tin liên hệ (SV = hồ sơ cá nhân, NTD = hồ sơ đơn vị)
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { description: "{ loginEmail, contactEmail, phone, version, note }" } }
 *   patch:
 *     tags: [Account]
 *     summary: Cập nhật liên hệ (chỉ áp dụng cho đơn mới)
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { contactEmail: lienhe@gmail.com, phone: "0901234567", version: 3 } } } }
 *     responses: { 200: { description: Liên hệ sau khi lưu }, 409: { description: VERSION_CONFLICT }, 422: { description: VALIDATION_ERROR } }
 *
 * /me/sessions:
 *   get:
 *     tags: [Account]
 *     summary: Các thiết bị đang đăng nhập
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: [{ id: "0b8f…", device: desktop, browser: Chrome, os: Windows, location: null, ipMasked: "113.161.*.*", lastActiveAt: "2026-11-30T01:45:00.000Z", current: true }] } } } }
 *
 * /me/sessions/revoke-others:
 *   post:
 *     tags: [Account]
 *     summary: Đăng xuất mọi thiết bị khác
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { description: "{ revokedSessions }" } }
 *
 * /me/sessions/{id}:
 *   delete:
 *     tags: [Account]
 *     summary: Đăng xuất một thiết bị
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses: { 200: { description: "{ revokedSessions }" }, 404: { description: NOT_FOUND }, 409: { description: CURRENT_SESSION } }
 */
const router = Router();
const admin = [authenticate, authorize('admin')];
const member = [authenticate, authorize('student', 'employer')];

router.get('/admin/users', admin, controller.list);
router.get('/admin/users/export.csv', admin, controller.exportCsv);
router.get('/admin/users/:id', admin, controller.detail);
router.get('/admin/users/:id/lock-impact', admin, controller.lockImpact);
router.post('/admin/users/:id/lock', admin, controller.lock);
router.post('/admin/users/:id/unlock', admin, controller.unlock);
router.post('/admin/users/:id/revoke-sessions', admin, controller.revokeSessions);

router.post('/me/password', authenticate, controller.changePassword);
router.get('/me/contact', member, controller.getContact);
router.patch('/me/contact', member, controller.updateContact);
router.get('/me/sessions', authenticate, controller.mySessions);
router.post('/me/sessions/revoke-others', authenticate, controller.revokeOthers);
router.delete('/me/sessions/:id', authenticate, controller.revokeOne);

export default router;
