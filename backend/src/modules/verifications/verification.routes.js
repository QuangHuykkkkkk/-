import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as verificationController from './verification.controller.js';

/**
 * Prefix: /api/v1/admin/verifications — Admin duyệt xác minh NTD (Đợt 1 — Bước 2.4).
 *
 * @openapi
 * /admin/verifications:
 *   get:
 *     tags: [Admin - Verification]
 *     summary: Hàng đợi xác minh theo trạng thái
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: status, schema: { type: string, enum: [pending, needs_more_info, verified, rejected], default: pending } }
 *       - { in: query, name: page, schema: { type: integer } }
 *       - { in: query, name: pageSize, schema: { type: integer } }
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { items: [{ id: 9, employerName: "Trà Sữa Mây", legalName: "Hộ kinh doanh Trà Sữa Mây", employerType: household, attempt: 1, status: pending, submittedAt: "2026-11-13T02:00:00.000Z", decidedAt: null }], total: 1, page: 1, pageSize: 20 } }
 *
 * /admin/verifications/{id}:
 *   get:
 *     tags: [Admin - Verification]
 *     summary: Chi tiết lần gửi + giấy tờ + lần gửi trước (để so sánh)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: "request + documents: [{ key, label, file }] + previous" }
 *
 * /admin/verifications/{id}/decision:
 *   post:
 *     tags: [Admin - Verification]
 *     summary: Phê duyệt / yêu cầu bổ sung / từ chối
 *     description: "reason bắt buộc với needs_more_info và reject. flaggedFields: tên trường của wizard hoặc documents.<key>."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { action: needs_more_info, reason: "Ảnh giấy phép bị mờ", fixGuidance: "Chụp lại nơi đủ sáng, thấy rõ 4 góc", flaggedFields: ["documents.business_license"] } } } }
 *     responses:
 *       200: { description: Lần gửi sau khi quyết định }
 *       409: { description: "ALREADY_DECIDED / TAX_CODE_TAKEN" }
 *       422: { description: "VALIDATION_ERROR { fields }" }
 */
const router = Router();
router.use(authenticate, authorize('admin'));

router.get('/', verificationController.list);
router.get('/:id', verificationController.detail);
router.post('/:id/decision', verificationController.decide);

export default router;
