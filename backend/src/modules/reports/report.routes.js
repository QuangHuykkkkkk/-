import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as controller from './report.controller.js';

/**
 * Báo cáo vi phạm (Đợt 4 — Bước 1). Prefix /api/v1.
 * Lý do báo cáo: GET /catalog/report-reasons. Bằng chứng: POST /files (purpose=report_evidence).
 *
 * @openapi
 * /reports/config:
 *   get:
 *     tags: [Reports]
 *     summary: Giới hạn form báo cáo + cảnh báo khẩn cấp (lý do mức 3)
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { dailyLimit: 10, descriptionMin: 20, descriptionMax: 2000, maxEvidence: 5, maxEvidenceMb: 10, urgentNotice: "Nếu bạn đã bị mất tiền hoặc giấy tờ, hãy báo cơ quan công an gần nhất." } }
 *
 * /reports:
 *   post:
 *     tags: [Reports]
 *     summary: Gửi báo cáo vi phạm (SV, NTD)
 *     description: "Header Idempotency-Key để chống gửi hai lần. Mỗi người chỉ có 1 báo cáo đang mở cho một đối tượng; tối đa 10 báo cáo/ngày (REPORT_DAILY_LIMIT)."
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { targetType: job_post, jobPostId: 12, reasonId: 1, description: "Nhà tuyển dụng yêu cầu chuyển 500.000 đ giữ chỗ trước khi phỏng vấn.", evidenceFileIds: [34] } } } }
 *     responses:
 *       201: { content: { application/json: { example: { success: true, data: { id: 8 } } } } }
 *       403: { description: "OWN_TARGET: tin hoặc đơn vị của chính mình" }
 *       409: { description: "REPORT_ALREADY_OPEN { reportId }" }
 *       422: { description: "VALIDATION_ERROR { fields }" }
 *       429: { description: "DAILY_LIMIT { limit, retryAt }" }
 *
 * /me/reports:
 *   get:
 *     tags: [Reports]
 *     summary: Báo cáo của tôi
 *     description: "publicOutcome chỉ nêu kết quả chung, không nêu chi tiết xử lý nội bộ."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: page, schema: { type: integer } }, { in: query, name: pageSize, schema: { type: integer } }]
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { items: [{ id: 8, target: { type: job_post, title: "Cộng tác viên online", employerName: "Công ty ABC", url: null }, reason: "Dấu hiệu lừa đảo khác", status: resolved, publicOutcome: "Đã xử lý: tin đã bị gỡ", createdAt: "2026-11-28T02:00:00.000Z" }], total: 1, page: 1, pageSize: 10 } } } } }
 *
 * /admin/reports:
 *   get:
 *     tags: [Admin - Reports]
 *     summary: Hàng đợi báo cáo
 *     description: "Mặc định: mức nghiêm trọng giảm dần, rồi chờ lâu nhất. grouped=1 → mỗi đối tượng một mục kèm reportCount, reportIds."
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: tab, schema: { type: string, enum: [pending, reviewing, resolved] } }
 *       - { in: query, name: scope, description: "Tab reviewing: mine (mặc định) | all", schema: { type: string, enum: [mine, all] } }
 *       - { in: query, name: reasonId, schema: { type: integer } }
 *       - { in: query, name: targetType, schema: { type: string, enum: [job_post, employer] } }
 *       - { in: query, name: from, schema: { type: string, format: date } }
 *       - { in: query, name: to, schema: { type: string, format: date } }
 *       - { in: query, name: grouped, schema: { type: boolean } }
 *       - { in: query, name: sort, schema: { type: string, enum: [severity, oldest, newest] } }
 *       - { in: query, name: page, schema: { type: integer } }
 *     responses: { 200: { description: "{ items, total, counts: { pending, reviewingMine, reviewingAll, resolved } }" }, 403: { description: FORBIDDEN } }
 *
 * /admin/reports/{id}:
 *   get:
 *     tags: [Admin - Reports]
 *     summary: Chi tiết báo cáo, người báo cáo, bằng chứng, đối tượng, NTD, báo cáo liên quan, lịch sử
 *     description: "target.moderation cùng định dạng GET /admin/moderation/jobs/:id. allowedActions: assign | note | resolve; resolutions: kết luận chọn được + hậu quả."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: OK }, 404: { description: NOT_FOUND } }
 *
 * /admin/reports/{id}/assign:
 *   post:
 *     tags: [Admin - Reports]
 *     summary: Nhận xử lý (cập nhật có điều kiện, hai Admin không thể cùng nhận)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: Chi tiết báo cáo }, 409: { description: "ALREADY_ASSIGNED { assignedTo } | ALREADY_RESOLVED" } }
 *
 * /admin/reports/{id}/actions:
 *   post:
 *     tags: [Admin - Reports]
 *     summary: Thêm ghi chú nội bộ (chỉ Admin đang xử lý)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { actionType: note, note: "Đã gọi điện xác nhận với đơn vị" } } } }
 *     responses: { 200: { description: Chi tiết báo cáo } }
 *
 * /admin/reports/{id}/resolve:
 *   post:
 *     tags: [Admin - Reports]
 *     summary: Kết luận báo cáo
 *     description: "warningMessage (nội dung gửi NTD) bắt buộc với warning, request_changes, job_hidden. account_locked cần lock { reason, publicMessage, confirmEmail }: khoá và kết luận trong cùng transaction. applyToRelatedIds: báo cáo cùng đối tượng; báo cáo Admin khác đang giữ → skipped."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { resolution: job_hidden, note: "Đối chiếu ảnh chuyển khoản", warningMessage: "Tin yêu cầu ứng viên đặt cọc", applyToRelatedIds: [9, 10] } } } }
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { resolvedIds: [8, 9], skipped: [{ id: 10, reason: assigned_to_other }], resolution: job_hidden } } } } }
 *       409: { description: "NOT_ASSIGNED | ALREADY_ASSIGNED | ALREADY_RESOLVED | RESOLUTION_NOT_ALLOWED | INVALID_STATUS" }
 *       422: { description: "VALIDATION_ERROR | EMAIL_MISMATCH" }
 */
const router = Router();
const user = [authenticate, authorize('student', 'employer')];
const admin = [authenticate, authorize('admin')];

router.get('/reports/config', controller.config);
router.post('/reports', user, controller.create);
router.get('/me/reports', user, controller.listMine);

router.get('/admin/reports', admin, controller.adminList);
router.get('/admin/reports/:id', admin, controller.adminDetail);
router.post('/admin/reports/:id/assign', admin, controller.assign);
router.post('/admin/reports/:id/actions', admin, controller.addAction);
router.post('/admin/reports/:id/resolve', admin, controller.resolve);

export default router;
