import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as employerDashboardController from './employerDashboard.controller.js';

/**
 * Prefix: /api/v1/employers/me/dashboard — nhà tuyển dụng.
 *
 * @openapi
 * /employers/me/dashboard/pending:
 *   get:
 *     tags: [Employer - Dashboard]
 *     summary: Số hồ sơ mới, yêu cầu đổi lịch, đề nghị chờ phản hồi (hiện trên menu)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "{ newApplications, rescheduleRequests, pendingOffers }" }
 *
 * /employers/me/dashboard/overview:
 *   get:
 *     tags: [Employer - Dashboard]
 *     summary: Tổng quan — tin, hồ sơ theo trạng thái, phỏng vấn 7 ngày tới, hồ sơ mới nhất
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Thành công }
 *
 * /employers/me/dashboard/stats:
 *   get:
 *     tags: [Employer - Dashboard]
 *     summary: Thống kê — hồ sơ theo ngày, phễu tuyển dụng, hiệu quả từng tin
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: days, schema: { type: integer, enum: [7, 30, 90] } }]
 *     responses:
 *       200: { description: Thành công }
 */
const router = Router();
router.use(authenticate, authorize('employer'));
router.get('/pending', employerDashboardController.pending);
router.get('/overview', employerDashboardController.overview);
router.get('/stats', employerDashboardController.stats);

export default router;
