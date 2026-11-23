import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as controller from './employerApplication.controller.js';

/**
 * Ứng viên theo tin + chi tiết ứng viên (Đợt 3 — Bước 1) — prefix /api/v1, quyền employer.
 * Nút hành động chỉ hiện theo allowedActions:
 *   review | schedule_interview | send_offer | view_offer | revise_offer | revoke_offer | reject
 * NTD KHÔNG có hành động "đã tuyển" — chỉ sinh viên chấp nhận đề nghị mới tạo trạng thái hired.
 *
 * @openapi
 * /employer/jobs/{id}/applications:
 *   get:
 *     tags: [Employer - Applicants]
 *     summary: Ứng viên theo tin (bảng cột / bảng dòng)
 *     description: "status: nhóm applied|reviewing|interviewing|offered|hired|closed hoặc trạng thái API, ngăn cách dấu phẩy. slots: khung cần rảnh '1@18:00-22:00,3@18:00-22:00' (1 = Thứ Hai). district: id phường/xã hoặc tỉnh. from/to: YYYY-MM-DD (ngày nộp, giờ VN). counts không phụ thuộc bộ lọc. orderedIds = toàn bộ id theo thứ tự đang xem (J/K). Điểm null hiện '—' và xếp cuối khi sort=score."
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: query, name: status, schema: { type: string, example: "applied,reviewing" } }
 *       - { in: query, name: q, description: Tên ứng viên, schema: { type: string } }
 *       - { in: query, name: skills, schema: { type: string, example: "2,5" } }
 *       - { in: query, name: school, description: Trường hoặc chuyên ngành, schema: { type: string } }
 *       - { in: query, name: district, schema: { type: string } }
 *       - { in: query, name: slots, schema: { type: string } }
 *       - { in: query, name: from, schema: { type: string, format: date } }
 *       - { in: query, name: to, schema: { type: string, format: date } }
 *       - { in: query, name: minScore, schema: { type: integer } }
 *       - { in: query, name: unseen, schema: { type: boolean } }
 *       - { in: query, name: sort, schema: { type: string, enum: [newest, score, schedule] } }
 *       - { in: query, name: page, schema: { type: integer } }
 *       - { in: query, name: pageSize, schema: { type: integer, default: 50, maximum: 200 } }
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { job: { id: 12, title: "Phục vụ ca tối", slug: phuc-vu-ca-toi, status: open, headcount: 3, hiredCount: 1 }, counts: { applied: 5, reviewing: 2, interviewing: 1, offered: 1, hired: 1, closed: 3 }, unseenCount: 4, items: [{ id: 15, student: { name: "Nguyễn Minh Anh", avatarUrl: null, school: "Đại học Kinh tế", major: Marketing }, matchedSkills: [{ id: 2, name: "Giao tiếp" }], otherSkills: [{ id: 7, name: Excel }], scheduleOverlap: { matched: 3, total: 4 }, matchScore: 85, appliedAt: "2026-11-20T02:00:00.000Z", status: applied, group: applied, unseen: true, nextInterviewAt: null, hasRescheduleRequest: false, allowedActions: [review, reject], version: 1 }], total: 13, page: 1, pageSize: 50, sort: newest, orderedIds: [15, 14], scoreNote: "Điểm chỉ mang tính tham khảo. Hãy xem hồ sơ trước khi quyết định." } }
 *       404: { description: Tin không tồn tại / không thuộc NTD }
 *
 * /employer/applications/{id}:
 *   get:
 *     tags: [Employer - Applicants]
 *     summary: Chi tiết ứng viên (hồ sơ tại thời điểm ứng tuyển)
 *     description: "Gửi kèm cùng query bộ lọc của danh sách để nav.prevId / nextId đi đúng thứ tự. contact.visible = false (SV chọn on_interview, chưa mời PV) → chỉ có phoneMasked / emailMasked + hint. cv.fileId → GET /files/{fileId}/view-url?applicationId={id}. endNote: dòng kết thúc khi không còn nút."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: "{ application, job, snapshot, snapshotAt, preferredAreas, contact, match, matchNote, schedule: { studentAvailability, jobSchedules, overlap }, cv, cvNote, interviews, nextRoundNo, currentOffer, offers, history, internalNote, allowedActions, endNote, nav: { prevId, nextId, index, total } }" }
 *       404: { description: NOT_FOUND }
 *
 * /employer/applications/{id}/seen:
 *   post:
 *     tags: [Employer - Applicants]
 *     summary: Đánh dấu đã mở hồ sơ (tắt chấm "Mới")
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 204: { description: Đã đánh dấu } }
 *
 * /employer/applications/{id}/transition:
 *   post:
 *     tags: [Employer - Applicants]
 *     summary: Chuyển sang Đang xem xét / Từ chối ứng viên
 *     description: "Từ chối: bắt buộc lý do (reason, hoặc reasonCode schedule_mismatch|missing_skills|position_filled). shareReasonWithStudent mặc định false — lý do chỉ hiện cho SV khi bật. Từ chối sẽ huỷ lịch PV sắp tới và thu hồi đề nghị đang mở. Header Idempotency-Key chống bấm hai lần."
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: header, name: Idempotency-Key, schema: { type: string } }
 *     requestBody: { content: { application/json: { example: { to: rejected, reasonCode: schedule_mismatch, reason: "Lịch rảnh chưa khớp ca cuối tuần", shareReasonWithStudent: false, version: 2 } } } }
 *     responses:
 *       200: { description: Chi tiết ứng viên sau khi chuyển }
 *       409: { description: "TRANSITION_NOT_ALLOWED { currentStatus } / VERSION_CONFLICT { currentVersion }" }
 *       422: { description: "REASON_REQUIRED { fields.reason } / VALIDATION_ERROR" }
 *
 * /employer/applications/bulk-transition:
 *   post:
 *     tags: [Employer - Applicants]
 *     summary: Thao tác hàng loạt (Bảng dòng) — xem xét / từ chối
 *     description: "Không có thao tác lọc theo điểm. Đơn không đủ điều kiện bị bỏ qua: skipped.reason = withdrawn | not_allowed | not_found."
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { ids: [15, 16, 17], to: rejected, reason: "Đã tuyển đủ", shareReasonWithStudent: true } } } }
 *     responses:
 *       200: { content: { application/json: { example: { success: true, message: "Đã xử lý 2/3, 1 đơn vừa bị ứng viên rút", data: { succeeded: [15, 16], skipped: [{ id: 17, reason: withdrawn, currentStatus: withdrawn }], total: 3, message: "Đã xử lý 2/3, 1 đơn vừa bị ứng viên rút" } } } } }
 *
 * /employer/applications/{id}/note:
 *   put:
 *     tags: [Employer - Applicants]
 *     summary: Ghi chú nội bộ (chỉ NTD xem, tự lưu)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { text: "Ứng viên nhanh nhẹn, hẹn PV tối T4" } } } }
 *     responses: { 200: { description: "{ internalNote, internalNoteUpdatedAt }" } }
 */
const router = Router();

router.get('/employer/jobs/:id/applications', authenticate, authorize('employer'), controller.listForJob);
router.post('/employer/applications/bulk-transition', authenticate, authorize('employer'), controller.bulkTransition);
router.get('/employer/applications/:id', authenticate, authorize('employer'), controller.detail);
router.post('/employer/applications/:id/seen', authenticate, authorize('employer'), controller.markSeen);
router.post('/employer/applications/:id/transition', authenticate, authorize('employer'), controller.transition);
router.put('/employer/applications/:id/note', authenticate, authorize('employer'), controller.saveNote);

export default router;
