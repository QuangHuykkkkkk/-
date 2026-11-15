import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import * as notificationController from './notification.controller.js';

/**
 * Prefix: /api/v1/notifications — mọi người dùng đã đăng nhập.
 *
 * @openapi
 * /notifications:
 *   get:
 *     tags: [Notifications]
 *     summary: Thông báo của tôi (mới nhất trước)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: unread, schema: { type: boolean } }
 *       - { in: query, name: page, schema: { type: integer } }
 *     responses:
 *       200: { description: "{ items, total, unread, page, pageSize }" }
 *
 * /notifications/unread-count:
 *   get:
 *     tags: [Notifications]
 *     summary: Số thông báo chưa đọc
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "{ unread }" }
 *
 * /notifications/{id}/read:
 *   post:
 *     tags: [Notifications]
 *     summary: Đánh dấu đã đọc
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: "{ unread }" }
 *
 * /notifications/read-all:
 *   post:
 *     tags: [Notifications]
 *     summary: Đánh dấu tất cả đã đọc
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "{ unread: 0 }" }
 */
const router = Router();
router.use(authenticate);
router.get('/', notificationController.list);
router.get('/unread-count', notificationController.unreadCount);
router.post('/read-all', notificationController.markAllRead);
router.post('/:id/read', notificationController.markRead);

export default router;
