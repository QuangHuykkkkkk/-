import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import { sendCsv } from '../../utils/csv.js';
import { todayIso } from '../../utils/date.js';
import { ok } from '../../utils/http.js';
import * as dashboardService from './adminDashboard.service.js';
import * as adminStats from './adminStats.service.js';
import * as employerStats from './employerStats.service.js';

/**
 * Tổng quan Admin (Đợt 4 — Bước 3) và thống kê (Đợt 5 — Bước 4). Prefix /api/v1.
 * Ngày theo giờ Việt Nam, tính cả ngày cuối. Không truyền groupBy → tự chọn (≤ 31 ngày: ngày, ≤ 6 tháng: tuần, còn lại: tháng).
 *
 * @openapi
 * /admin/dashboard:
 *   get:
 *     tags: [Admin - Dashboard]
 *     summary: Việc cần xử lý, 8 thẻ số liệu, biểu đồ, kiểm duyệt gần đây, báo cáo đang mở theo Admin
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: range, schema: { type: integer, enum: [7, 30, 90], default: 30 } }]
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { queues: { verificationsPending: { count: 2, oldestHours: 30 }, jobsPending: { count: 5, newJobs: 4, revisions: 1, oldestHours: 72 }, reportsOpen: { count: 3, pending: 2, severe: 1, oldestHours: 10 }, verificationsResubmitted: { count: 1, oldestHours: 5 } }, stats: [{ key: users, label: "Tổng tài khoản", value: 120, deltaPct: 12.5, recent: 18, spark: [0, 1], url: /admin/nguoi-dung }], series: { applicationsDaily: [{ date: "2026-11-30", applications: 4, hired: 1 }], jobsApprovedDaily: [{ date: "2026-11-30", count: 2 }] }, recentModeration: [], adminWorkload: [{ admin: null, openReports: 2 }], updatedAt: "2026-11-30T01:45:00.000Z" } } } } }
 *
 * /admin/queue-counts:
 *   get:
 *     tags: [Admin - Dashboard]
 *     summary: Số đếm cho badge ở thanh bên (cùng nguồn với dashboard)
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { content: { application/json: { example: { success: true, data: { verifications: 2, jobs: 5, reports: 3 } } } } } }
 *
 * /admin/stats/{tab}:
 *   get:
 *     tags: [Admin - Stats]
 *     summary: Thống kê hệ thống theo mục
 *     description: "series / breakdowns: { title, xKey, xLabel, columns, data }. Tỷ lệ tuyển dùng mẫu số là đơn NỘP TRONG KỲ. locationLevel=district → phường/xã (đơn vị hành chính 2 cấp). Mục safety không có so sánh kỳ trước."
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: tab, required: true, schema: { type: string, enum: [users, jobs, applications, safety] } }
 *       - { in: query, name: from, schema: { type: string, format: date } }
 *       - { in: query, name: to, schema: { type: string, format: date } }
 *       - { in: query, name: groupBy, schema: { type: string, enum: [day, week, month, quarter] } }
 *       - { in: query, name: compare, schema: { type: boolean } }
 *       - { in: query, name: locationLevel, schema: { type: string, enum: [province, district] } }
 *     responses: { 200: { description: "{ period, cards, series, breakdowns, definitions }" }, 422: { description: VALIDATION_ERROR } }
 *
 * /admin/stats/{tab}/export.csv:
 *   get:
 *     tags: [Admin - Stats]
 *     summary: Xuất CSV đúng dữ liệu của một biểu đồ
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: tab, required: true, schema: { type: string } }
 *       - { in: query, name: chart, required: true, description: Khoá trong series hoặc breakdowns, schema: { type: string } }
 *     responses: { 200: { description: text/csv }, 404: { description: NOT_FOUND } }
 *
 * /employer/stats:
 *   get:
 *     tags: [Employer - Stats]
 *     summary: Thống kê tuyển dụng của NTD (không có số liệu sau tuyển dụng)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: jobId, schema: { type: integer } }
 *       - { in: query, name: from, schema: { type: string, format: date } }
 *       - { in: query, name: to, schema: { type: string, format: date } }
 *       - { in: query, name: groupBy, schema: { type: string, enum: [day, week, month, quarter] } }
 *       - { in: query, name: compare, schema: { type: boolean } }
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { period: { from: "2026-11-01", to: "2026-11-30", groupBy: day, days: 30, previous: null }, cards: { total: 20, reviewing: 12, interviewing: 6, offered: 3, hired: 2, rejected: 5, withdrawn: 1, avgFirstResponseHours: 8.5, offerAcceptRate: 66.7 }, funnel: { applied: 20, reviewing: 12, interviewing: 6, offered: 3, hired: 2, exits: { rejected: 5, withdrawn: 1, offerDeclined: 1 } }, series: [{ period: "2026-11-01", applications: 2 }], byJob: [{ jobId: 12, title: "Phục vụ ca tối", status: open, total: 20, interviewing: 6, offered: 3, hired: 2, headcount: 3, hireRate: 10 }], definitions: {} } } } } }
 *
 * /employer/stats/export.csv:
 *   get:
 *     tags: [Employer - Stats]
 *     summary: Xuất CSV bảng theo tin
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { description: text/csv } }
 */
const router = Router();
const admin = [authenticate, authorize('admin')];
const employer = [authenticate, authorize('employer')];

router.get('/admin/dashboard', admin, async (req, res) => ok(res, await dashboardService.dashboard(req.query)));
router.get('/admin/queue-counts', admin, async (req, res) => ok(res, await dashboardService.queueCounts()));

router.get('/admin/stats/:tab', admin, async (req, res) => ok(res, await adminStats.stats(req.params.tab, req.query)));
router.get('/admin/stats/:tab/export.csv', admin, async (req, res) => {
  const csv = await adminStats.exportCsv(req.params.tab, req.query);
  sendCsv(res, `thong-ke-${req.params.tab}-${req.query.chart}-${todayIso()}.csv`, csv);
});

router.get('/employer/stats', employer, async (req, res) => ok(res, await employerStats.stats(req.user, req.query)));
router.get('/employer/stats/export.csv', employer, async (req, res) =>
  sendCsv(res, `thong-ke-theo-tin-${todayIso()}.csv`, await employerStats.exportByJob(req.user, req.query)),
);

export default router;
