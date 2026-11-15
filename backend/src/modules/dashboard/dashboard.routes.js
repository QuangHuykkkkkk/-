import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as dashboardController from './dashboard.controller.js';

/**
 * Prefix: /api/v1/admin/dashboard — chỉ admin.
 *
 * @openapi
 * /admin/dashboard/pending:
 *   get:
 *     tags: [Admin - Dashboard]
 *     summary: Số việc cần xử lý (hồ sơ xác minh, tin chờ duyệt, báo cáo) — hiện trên menu
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "{ verifications, jobs, reports }" }
 *
 * /admin/dashboard/overview:
 *   get:
 *     tags: [Admin - Dashboard]
 *     summary: Số liệu tổng quan + hoạt động gần đây
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Thành công }
 *
 * /admin/dashboard/timeseries:
 *   get:
 *     tags: [Admin - Dashboard]
 *     summary: Số người dùng mới / tin đăng / báo cáo / hồ sơ xác minh theo ngày
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: days, schema: { type: integer, enum: [7, 30, 90], default: 30 } }]
 *     responses:
 *       200: { description: "{ days, series: [{ date, users, jobs, reports, verifications }] }" }
 *
 * /admin/dashboard/breakdown:
 *   get:
 *     tags: [Admin - Dashboard]
 *     summary: Phân bổ tin theo ngành / tỉnh, lý do báo cáo, tỉ lệ duyệt xác minh, tỉ lệ tin tự duyệt
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Thành công }
 */
const router = Router();
router.use(authenticate, authorize('admin'));

router.get('/pending', dashboardController.pending);
router.get('/overview', dashboardController.overview);
router.get('/timeseries', dashboardController.timeseries);
router.get('/breakdown', dashboardController.breakdown);

export default router;
