import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as controller from './moderation.controller.js';

/**
 * Prefix: /api/v1/admin/moderation/jobs — Admin kiểm duyệt tin (Đợt 1 — Bước 3.4).
 *
 * @openapi
 * /admin/moderation/jobs:
 *   get:
 *     tags: [Admin - Moderation]
 *     summary: Hàng đợi kiểm duyệt
 *     description: "new / revisions: cũ nhất trước; các tab khác: cập nhật gần nhất trước"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: tab, schema: { type: string, enum: [new, revisions, changes_requested, published, hidden], default: new } }
 *       - { in: query, name: page, schema: { type: integer } }
 *       - { in: query, name: pageSize, schema: { type: integer } }
 *     responses:
 *       200: { description: "{ items: [{ id, title, status, employerName, employerVerifiedAt, submittedAt, revisionId, revisionKind, flagsCount }], total }" }
 *
 * /admin/moderation/jobs/{id}:
 *   get:
 *     tags: [Admin - Moderation]
 *     summary: Chi tiết để duyệt (bản công khai, bản chờ duyệt + changedFields, cờ cảnh báo, thông tin NTD, lịch sử)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: "{ id, status, job, revision: { id, kind, submittedAt, data, changedFields }, previousApproved, flags: [{ code: sensitive_keywords|abnormal_salary|employer_unverified|employer_has_reports|duplicate_job, … }], employerSummary, employer, lastModeration, history }" }
 *
 * /admin/moderation/jobs/{id}/decision:
 *   post:
 *     tags: [Admin - Moderation]
 *     summary: Phê duyệt / yêu cầu chỉnh sửa / từ chối / ẩn / bỏ ẩn
 *     description: "reason bắt buộc với request_changes, reject, hide. revisionId: bản Admin đang xem (sai → 409 REVISION_CHANGED). sections: mục cần sửa."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { action: request_changes, reason: "Lương không rõ ràng", revisionId: 12, sections: [salary] } } } }
 *     responses:
 *       200: { description: "{ id, status, version }" }
 *       409: { description: "NO_PENDING_REVISION / REVISION_CHANGED / INVALID_STATUS" }
 *       422: { description: "VALIDATION_ERROR { fields }" }
 */
const router = Router();
router.use(authenticate, authorize('admin'));

router.get('/', controller.list);
router.get('/:id', controller.detail);
router.post('/:id/decision', controller.decide);

export default router;
