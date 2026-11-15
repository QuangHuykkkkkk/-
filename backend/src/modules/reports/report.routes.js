import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import validate from '../../middlewares/validate.middleware.js';
import * as reportController from './report.controller.js';
import { createReportValidation, dismissValidation, resolveValidation } from './report.validation.js';

/**
 * @openapi
 * /reports:
 *   post:
 *     tags: [Reports]
 *     summary: Báo cáo vi phạm một tin tuyển dụng / nhà tuyển dụng
 *     description: Tin bị từ 3 người trở lên báo cáo (chưa xử lý) sẽ tự tạm gỡ chờ admin kiểm duyệt. Tối đa 10 báo cáo/ngày.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [targetType, targetId, reason, description]
 *             properties:
 *               targetType: { type: string, enum: [job, employer] }
 *               targetId: { type: integer }
 *               reason: { type: string, enum: [scam, misleading_information, inappropriate_content, discrimination, spam, other] }
 *               description: { type: string }
 *               evidenceUrl: { type: string }
 *     responses:
 *       201: { description: Đã gửi }
 *       409: { description: "DUPLICATE_REPORT | OWN_TARGET" }
 *       429: { description: TOO_MANY_REPORTS }
 *
 * /reports/mine:
 *   get:
 *     tags: [Reports]
 *     summary: Báo cáo tôi đã gửi
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Thành công }
 */
export const reportRoutes = Router();
reportRoutes.use(authenticate, authorize('student', 'employer'));
reportRoutes.post('/', validate(createReportValidation), reportController.create);
reportRoutes.get('/mine', reportController.listMine);

/**
 * @openapi
 * /admin/reports:
 *   get:
 *     tags: [Admin - Reports]
 *     summary: Danh sách báo cáo vi phạm
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: status, schema: { type: string, enum: [pending, reviewing, resolved, dismissed, all], default: pending } }
 *       - { in: query, name: targetType, schema: { type: string, enum: [job, employer] } }
 *       - { in: query, name: reason, schema: { type: string } }
 *       - { in: query, name: page, schema: { type: integer } }
 *     responses:
 *       200: { description: "{ items, total, page, pageSize }" }
 *
 * /admin/reports/{id}:
 *   get:
 *     tags: [Admin - Reports]
 *     summary: Chi tiết báo cáo + các báo cáo khác về cùng đối tượng
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Thành công }
 *
 * /admin/reports/{id}/review:
 *   post:
 *     tags: [Admin - Reports]
 *     summary: Nhận xử lý (chờ → đang xử lý)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Thành công }
 *
 * /admin/reports/{id}/resolve:
 *   post:
 *     tags: [Admin - Reports]
 *     summary: Xác nhận vi phạm — có thể ẩn tin và / hoặc khoá tài khoản nhà tuyển dụng
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [note]
 *             properties:
 *               note: { type: string }
 *               hideJob: { type: boolean }
 *               lockEmployer: { type: boolean }
 *     responses:
 *       200: { description: Thành công }
 *
 * /admin/reports/{id}/dismiss:
 *   post:
 *     tags: [Admin - Reports]
 *     summary: Kết luận không vi phạm
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { required: true, content: { application/json: { schema: { type: object, properties: { note: { type: string } } } } } }
 *     responses:
 *       200: { description: Thành công }
 */
export const adminReportRoutes = Router();
adminReportRoutes.use(authenticate, authorize('admin'));
adminReportRoutes.get('/', reportController.list);
adminReportRoutes.get('/:id', reportController.detail);
adminReportRoutes.post('/:id/review', reportController.review);
adminReportRoutes.post('/:id/resolve', validate(resolveValidation), reportController.resolve);
adminReportRoutes.post('/:id/dismiss', validate(dismissValidation), reportController.dismiss);
