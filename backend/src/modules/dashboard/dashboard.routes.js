import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as controller from './dashboard.controller.js';

/**
 * Trang của tôi (SV) + Tổng quan (NTD) — khối "Cần xử lý" (Đợt 3 — Bước 5). Prefix /api/v1.
 *
 * @openapi
 * /student/dashboard:
 *   get:
 *     tags: [Dashboard]
 *     summary: Trang của tôi (sinh viên)
 *     description: "pendingActions (sắp theo dueAt): interview_confirm (quickAction POST apiPath) | offer_respond | interview_soon (quickAction directions / join_meeting) | saved_expiring (quickAction apply). Rỗng → allDoneMessage. completeness.show = pct < 80. jobsForSchedule: 4 việc mới hợp lịch rảnh (chưa ứng tuyển)."
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { greeting: { name: "Nguyễn Minh Anh" }, pendingCount: 2, pendingActions: [{ kind: interview_confirm, dueAt: "2026-11-19T11:00:00.000Z", title: "Xác nhận lịch phỏng vấn", subtitle: "Phục vụ ca tối · Thứ Tư, 19/11 · 18:00–18:30", linkUrl: /sinh-vien/lich-phong-van, entityId: 7, quickAction: { type: confirm_interview, method: POST, apiPath: /student/interviews/7/confirm } }, { kind: offer_respond, dueAt: "2026-11-29T16:59:59.000Z", title: "Đề nghị nhận việc chờ bạn phản hồi", linkUrl: /sinh-vien/de-nghi/3, entityId: 3, expiringSoon: false }], allDoneMessage: null, activeApplications: [], upcomingInterviews: [], completeness: { pct: 70, topMissing: { key: cvs, section: cvs, label: "Tải lên CV" }, show: true }, jobsForSchedule: [] } }
 *
 * /employer/dashboard:
 *   get:
 *     tags: [Dashboard]
 *     summary: Tổng quan nhà tuyển dụng
 *     description: "todo (chỉ mục có count > 0): new_applications (theo từng tin) | reschedule_requests | interviews_today | missing_results | offers_expiring (< 24 giờ) | jobs_need_changes | jobs_expiring (≤ 3 ngày). Mỗi mục có linkUrl + filter để mở đúng danh sách đã lọc. funnel: số đơn đã từng đạt từng bước, conversionToNext (%), kèm rejected / withdrawn; jobId lọc theo tin (mặc định tất cả tin đang tuyển)."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: jobId, schema: { type: integer } }]
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { verificationStatus: verified, showVerificationBanner: false, todo: [{ kind: new_applications, count: 5, label: "Phục vụ ca tối: 5 đơn mới", linkUrl: "/ntd/tin/12/ung-vien?status=applied&unseen=1", filter: { jobId: 12, status: applied, unseen: true } }], emptyTodoMessage: null, todayInterviews: [], funnel: { applied: 20, reviewing: 12, interviewing: 6, offered: 3, hired: 1, rejected: 5, withdrawn: 2, steps: [{ key: applied, count: 20, pctOfApplied: 100, conversionToNext: 60 }], note: "Tỷ lệ = số đơn đã từng đạt bước sau / số đơn đã từng đạt bước này" }, funnelJobOptions: [{ id: 12, title: "Phục vụ ca tối" }], openJobs: [{ id: 12, title: "Phục vụ ca tối", newCount: 5, totalCount: 20, hiredCount: 1, headcount: 3, deadline: "2026-12-01", daysLeft: 9 }] } }
 */
const router = Router();

router.get('/student/dashboard', authenticate, authorize('student'), controller.student);
router.get('/employer/dashboard', authenticate, authorize('employer'), controller.employer);

export default router;
