import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import * as controller from './notification.controller.js';

/**
 * Trung tâm thông báo (Đợt 3 — Bước 4) — prefix /api/v1. Mọi vai trò đã đăng nhập.
 *
 * type dạng nhóm.sự_kiện: application.* | interview.* | offer.* | job.* | saved_job.* | verification.*
 * group: applications | interviews | offers | jobs | account
 *
 * @openapi
 * /notifications:
 *   get:
 *     tags: [Notifications]
 *     summary: Danh sách thông báo (mới nhất trước)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: filter, schema: { type: string, enum: [all, unread] } }
 *       - { in: query, name: group, schema: { type: string, enum: [applications, interviews, offers, jobs, account] } }
 *       - { in: query, name: page, schema: { type: integer } }
 *       - { in: query, name: pageSize, schema: { type: integer, default: 20 } }
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { items: [{ id: 41, type: interview.scheduled, group: interviews, title: "Lời mời phỏng vấn: Phục vụ ca tối", body: "Chuỗi Cà Phê Mộc mời bạn phỏng vấn vòng 1 lúc Thứ Tư, 19/11 · 18:00–18:30.", linkUrl: /sinh-vien/lich-phong-van, isRead: false, readAt: null, createdAt: "2026-11-17T03:00:00.000Z", important: true }], total: 12, page: 1, pageSize: 20, hasMore: false, unreadCount: 3, filter: all, group: null } }
 *
 * /notifications/unread-count:
 *   get:
 *     tags: [Notifications]
 *     summary: Số chưa đọc (gọi mỗi 30 giây khi tab hiển thị)
 *     description: "latestImportant = thông báo quan trọng chưa đọc mới nhất (lời mời PV, đề nghị, đơn mới…) có id > afterId — hiện Toast có nút Xem."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: afterId, schema: { type: integer } }]
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { count: 3, latestImportant: { id: 41, type: offer.sent, title: "Bạn nhận được đề nghị nhận việc", linkUrl: /sinh-vien/de-nghi/3 } } } } } }
 *
 * /notifications/{id}/read:
 *   post:
 *     tags: [Notifications]
 *     summary: Đánh dấu một thông báo đã đọc
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: "{ id, unreadCount }" } }
 *
 * /notifications/read-all:
 *   post:
 *     tags: [Notifications]
 *     summary: Đánh dấu tất cả đã đọc
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { description: "{ updated, unreadCount: 0 }" } }
 *
 * /notifications/read:
 *   post:
 *     tags: [Notifications]
 *     summary: Đánh dấu nhiều thông báo đã đọc
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { ids: [41, 42] } } } }
 *     responses: { 200: { description: "{ updated, unreadCount }" } }
 *
 * /notification-preferences:
 *   get:
 *     tags: [Notifications]
 *     summary: Cài đặt email theo loại thông báo của vai trò hiện tại
 *     description: "emailLocked = true (offer.sent, interview.scheduled, interview.cancelled): công tắc bị khoá, lockedReason dùng làm tooltip. emailMode digest = email gộp theo ngày."
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: [{ type: interview.scheduled, group: interviews, groupLabel: "Phỏng vấn", label: "Lời mời phỏng vấn", inApp: true, emailEnabled: true, emailLocked: true, lockedReason: "Bắt buộc vì ảnh hưởng tới kết quả tuyển dụng", emailMode: instant }] } } } }
 *   put:
 *     tags: [Notifications]
 *     summary: Lưu cài đặt email (loại bắt buộc được bỏ qua)
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: [{ type: application.reviewing, emailEnabled: true }] } } }
 *     responses:
 *       200: { description: Cài đặt sau khi lưu }
 *       422: { description: "VALIDATION_ERROR { fields }" }
 *
 * /dev/email-templates:
 *   get:
 *     tags: [Notifications]
 *     summary: (Chỉ dev) Danh sách mẫu email để xem trước
 *     responses: { 200: { description: "[{ name, previewUrl }]" } }
 *
 * /dev/email-templates/{name}:
 *   get:
 *     tags: [Notifications]
 *     summary: (Chỉ dev) HTML mẫu email với dữ liệu giả (trang /kitchen-sink/email nhúng vào iframe)
 *     parameters: [{ in: path, name: name, required: true, schema: { type: string, enum: [interview-scheduled, interview-updated, interview-cancelled, offer-sent, offer-accepted, application-rejected, generic, digest] } }]
 *     responses: { 200: { description: text/html } }
 */
const router = Router();

router.get('/notifications', authenticate, controller.list);
router.get('/notifications/unread-count', authenticate, controller.unreadCount);
router.post('/notifications/read-all', authenticate, controller.markAll);
router.post('/notifications/read', authenticate, controller.markMany);
router.post('/notifications/:id/read', authenticate, controller.markOne);
router.get('/notification-preferences', authenticate, controller.getPreferences);
router.put('/notification-preferences', authenticate, controller.updatePreferences);

/** Xem trước mẫu email — chỉ ngoài production */
export const devEmailRouter = Router();
devEmailRouter.get('/email-templates', controller.listEmailTemplates);
devEmailRouter.get('/email-templates/:name', controller.previewEmail);

export default router;
