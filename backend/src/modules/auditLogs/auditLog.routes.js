import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as auditLogController from './auditLog.controller.js';

/**
 * Prefix: /api/v1/admin/audit-logs — chỉ admin, chỉ đọc.
 *
 * @openapi
 * /admin/audit-logs:
 *   get:
 *     tags: [Admin - Audit log]
 *     summary: Nhật ký thao tác của quản trị viên (mới nhất trước)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: action, schema: { type: string, enum: [user, job, verification, report, category] } }
 *       - { in: query, name: targetType, schema: { type: string } }
 *       - { in: query, name: actorId, schema: { type: integer } }
 *       - { in: query, name: q, schema: { type: string } }
 *       - { in: query, name: from, schema: { type: string, format: date } }
 *       - { in: query, name: to, schema: { type: string, format: date } }
 *       - { in: query, name: page, schema: { type: integer } }
 *     responses:
 *       200: { description: "{ items, total, page, pageSize, actors }" }
 */
const router = Router();
router.use(authenticate, authorize('admin'));
router.get('/', auditLogController.list);

export default router;
