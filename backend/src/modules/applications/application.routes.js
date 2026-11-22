import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as controller from './application.controller.js';

/**
 * Ứng tuyển (Đợt 2 — Bước 2) — prefix /api/v1:
 *   GET  /jobs/:id/apply-eligibility, GET /jobs/:id/apply-preview, POST /applications
 * Đơn của sinh viên (Đợt 2 — Bước 3) — prefix /api/v1/student/applications.
 *
 * Trạng thái đơn (API): applied | reviewing | interviewing | offered | hired | rejected | withdrawn | offer_declined
 *
 * @openapi
 * /jobs/{id}/apply-eligibility:
 *   get:
 *     tags: [Student - Applications]
 *     summary: Điều kiện ứng tuyển (để hiển thị nút "Ứng tuyển ngay")
 *     description: "state: eligible | already_applied { applicationId, applicationStatus } | can_reapply { lastApplicationId, lastApplicationStatus, lastWithdrawnAt, lastClosedAt } | closed | expired | hidden | paused { message }"
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, description: id hoặc slug-id, schema: { type: string } }]
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { jobId: 1024, state: can_reapply, lastApplicationId: 7, lastApplicationStatus: withdrawn, lastWithdrawnAt: "2026-11-12T03:00:00.000Z", lastClosedAt: "2026-11-12T03:00:00.000Z" } } } } }
 *       404: { description: Tin không tồn tại }
 *
 * /jobs/{id}/apply-preview:
 *   get:
 *     tags: [Student - Applications]
 *     summary: Dữ liệu trang xác nhận ứng tuyển
 *     description: "Khi eligibility.state không phải eligible / can_reapply: chỉ có eligibility + job (không hiện form). match = null khi hồ sơ thiếu dữ liệu (chưa có lịch rảnh hoặc kỹ năng). missingRequired ⊂ [fullName, phone, schoolName, availability] — khác rỗng thì mở Hồ sơ nhanh."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string } }]
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { eligibility: { state: eligible }, job: { id: 1024, slug: phuc-vu-quan-ca-phe, title: "Phục vụ quán cà phê", state: open, employer: { id: 2, name: "Chuỗi Cà Phê Mộc", slug: chuoi-ca-phe-moc-2, logoUrl: null, verifiedAt: "2026-11-01T00:00:00.000Z" }, salaryMin: 25000, salaryMax: 30000, salaryUnit: hour, salaryNegotiable: false, areaText: "Phường Xuân Hòa, TP. Hồ Chí Minh", deadline: "2026-12-01", schedules: [{ dayOfWeek: 1, start: "18:00", end: "22:00" }] }, profileSummary: { avatarUrl: null, fullName: "Nguyễn Minh Anh", schoolName: "Trường Đại học Kinh tế TP. Hồ Chí Minh", major: Marketing, skills: [{ skillId: 2, name: "Giao tiếp", level: 4 }], skillCount: 3, experienceCount: 1 }, cvs: [{ id: 1, title: "CV phục vụ", isDefault: true }], defaultCvId: 1, availability: { slots: [], updatedAt: null }, overlap: { matchedSlots: 3, totalSlots: 4, matchedMinutes: 720, totalMinutes: 960, slots: [{ dayOfWeek: 1, start: "18:00", end: "22:00", covered: true }] }, match: { total: 85, skill: 100, schedule: 75, location: 100, industry: 50, profile: 80, confidence: high }, missingRequired: [], contactSharePolicy: on_interview, coverMessageMax: 500 } }
 *
 * /applications:
 *   post:
 *     tags: [Student - Applications]
 *     summary: Gửi đơn ứng tuyển
 *     description: "Header Idempotency-Key (UUID tạo khi vào trang): gửi lại cùng khoá → 200 { applicationId, replayed: true }, không tạo đơn thứ hai. cvId = null → chỉ dùng hồ sơ trực tuyến. Đơn lưu bản chụp hồ sơ, CV, lịch rảnh và nội dung tin tại lúc nộp."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: header, name: Idempotency-Key, schema: { type: string, example: 3f0c7a9e-5b1d-4c2e-9a8f-1b2c3d4e5f60 } }]
 *     requestBody: { content: { application/json: { example: { jobId: 1024, cvId: 1, coverMessage: "Em có thể bắt đầu từ tuần sau." } } } }
 *     responses:
 *       201: { content: { application/json: { example: { success: true, data: { applicationId: 15, status: applied, replayed: false } } } } }
 *       409: { description: "ALREADY_APPLIED { applicationId }" }
 *       410: { description: "JOB_CLOSED { reason: closed | expired | hidden | paused, jobId, slug }" }
 *       422: { description: "PROFILE_INCOMPLETE { missing } / VALIDATION_ERROR { fields } / IDEMPOTENCY_KEY_REUSED" }
 *
 * /student/applications:
 *   get:
 *     tags: [Student - Applications]
 *     summary: Đơn ứng tuyển của tôi (đơn cần phản hồi luôn ở đầu)
 *     description: "Tab active: applied, reviewing, interviewing, offered · hired · closed: rejected, withdrawn, offer_declined. needsActionReason: interview_confirm | offer_response."
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: tab, schema: { type: string, enum: [active, hired, closed] } }
 *       - { in: query, name: q, description: Tên việc hoặc tên NTD, schema: { type: string } }
 *       - { in: query, name: sort, schema: { type: string, enum: [updated, applied] } }
 *       - { in: query, name: page, schema: { type: integer } }
 *       - { in: query, name: pageSize, schema: { type: integer, default: 10 } }
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { items: [{ id: 15, status: interviewing, job: { id: 1024, slug: phuc-vu-quan-ca-phe, title: "Phục vụ quán cà phê", status: open }, employer: { id: 2, name: "Chuỗi Cà Phê Mộc", slug: chuoi-ca-phe-moc-2, logoUrl: null, verifiedAt: "2026-11-01T00:00:00.000Z" }, appliedAt: "2026-11-10T02:00:00.000Z", statusChangedAt: "2026-11-18T08:00:00.000Z", needsAction: true, needsActionReason: interview_confirm, hasUnseenUpdate: true, progress: { steps: [applied, reviewing, interviewing, offered, hired], reachedIndex: 2, currentStep: interviewing, ended: false, endStatus: null, skippedInterview: false } }], total: 4, page: 1, pageSize: 10, tab: active, counts: { active: 4, hired: 1, closed: 3 }, unseenCount: 2 } }
 *
 * /student/applications/{id}:
 *   get:
 *     tags: [Student - Applications]
 *     summary: Chi tiết đơn
 *     description: "snapshot = hồ sơ tại lúc nộp; jobRevision = nội dung tin tại lúc nộp (job.hasNewerRevision cho biết tin đã sửa sau đó). allowedActions ⊂ [withdraw, reapply] — chỉ hiện nút Rút hồ sơ khi có withdraw. history mới nhất ở đầu."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: "{ application, job, jobRevision, employer, snapshot, history, progress, interview, offer, needsActionReason, contactVisibleToEmployer, allowedActions }" }
 *       404: { description: NOT_FOUND }
 *
 * /student/applications/{id}/seen:
 *   post:
 *     tags: [Student - Applications]
 *     summary: Đánh dấu đã xem (tắt chấm "Mới")
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 204: { description: Đã đánh dấu } }
 *
 * /student/applications/{id}/withdraw:
 *   post:
 *     tags: [Student - Applications]
 *     summary: Rút hồ sơ (chỉ khi applied / reviewing)
 *     description: "reason (tuỳ chọn): found_other_job | schedule_changed | not_suitable | other; note tối đa 300 ký tự."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { reason: schedule_changed, note: "", version: 1 } } } }
 *     responses:
 *       200: { description: Chi tiết đơn sau khi rút }
 *       409: { description: "TRANSITION_NOT_ALLOWED { currentStatus } / VERSION_CONFLICT { currentVersion }" }
 */
export const applyRouter = Router();
applyRouter.get('/jobs/:id/apply-eligibility', authenticate, authorize('student'), controller.eligibility);
applyRouter.get('/jobs/:id/apply-preview', authenticate, authorize('student'), controller.preview);
applyRouter.post('/applications', authenticate, authorize('student'), controller.apply);

export const studentApplicationRouter = Router();
studentApplicationRouter.use(authenticate, authorize('student'));
studentApplicationRouter.get('/', controller.list);
studentApplicationRouter.get('/:id', controller.detail);
studentApplicationRouter.post('/:id/seen', controller.markSeen);
studentApplicationRouter.post('/:id/withdraw', controller.withdraw);
