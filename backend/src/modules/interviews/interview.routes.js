import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as controller from './interview.controller.js';

/**
 * Lịch phỏng vấn NTD ↔ SV (Đợt 3 — Bước 2) — prefix /api/v1.
 * Thời gian: gửi ISO có múi giờ ("2026-11-19T18:00:00+07:00"); trả về ISO UTC, hiển thị theo Asia/Ho_Chi_Minh.
 * mode: onsite | online. status: scheduled | confirmed | reschedule_requested | cancelled | completed | no_show.
 *
 * @openapi
 * /employer/applications/{id}/interview-draft:
 *   get:
 *     tags: [Interviews]
 *     summary: Dữ liệu mở form hẹn phỏng vấn (vòng tự tăng, địa chỉ tin, gợi ý khung giờ)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { candidate: { applicationId: 15, name: "Nguyễn Minh Anh", avatarUrl: null }, job: { id: 12, title: "Phục vụ ca tối" }, roundNo: 1, canSchedule: true, firstInterview: true, defaultAddress: "12 Lê Lợi, Phường Sài Gòn, TP. Hồ Chí Minh", durationOptions: [15, 30, 45, 60], noteTemplates: ["Mang theo CCCD bản photo."], suggestions: [{ startsAt: "2026-11-24T11:00:00.000Z", endsAt: "2026-11-24T11:30:00.000Z", label: "Thứ Hai, 24/11 · 18:00–18:30" }] } } } } }
 *
 * /employer/applications/{id}/interview-suggestions:
 *   get:
 *     tags: [Interviews]
 *     summary: 3–5 khung giờ trong lịch rảnh của SV ở N ngày tới (không trùng lịch khác)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: query, name: days, schema: { type: integer, default: 7 } }
 *       - { in: query, name: duration, schema: { type: integer, default: 30 } }
 *     responses: { 200: { description: "[{ startsAt, endsAt, label }]" } }
 *
 * /employer/applications/{id}/interview-check:
 *   get:
 *     tags: [Interviews]
 *     summary: Cảnh báo mềm cho giờ đang chọn
 *     description: "warnings.code: OUTSIDE_AVAILABILITY ('Ứng viên không rảnh vào giờ này') | EMPLOYER_CONFLICT ('Bạn đã có lịch với Nguyễn A lúc 18:00') | CANDIDATE_CONFLICT"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: query, name: startsAt, required: true, schema: { type: string } }
 *       - { in: query, name: endsAt, schema: { type: string } }
 *       - { in: query, name: duration, schema: { type: integer } }
 *       - { in: query, name: excludeInterviewId, schema: { type: integer } }
 *     responses: { 200: { description: "{ warnings: [{ code, message }] }" } }
 *
 * /employer/interviews:
 *   post:
 *     tags: [Interviews]
 *     summary: Gửi lời mời phỏng vấn (lịch đầu tiên → đơn chuyển sang Mời phỏng vấn)
 *     description: "Chỉ khi đơn ở reviewing / interviewing. onsite: locationAddress bắt buộc. online: meetingUrl bắt buộc, phải https. Gửi endsAt hoặc durationMinutes. Cảnh báo không chặn (warnings)."
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { applicationId: 15, startsAt: "2026-11-24T18:00:00+07:00", endsAt: "2026-11-24T18:30:00+07:00", mode: onsite, locationAddress: "12 Lê Lợi, Phường Sài Gòn", noteToCandidate: "Mang theo CCCD bản photo." } } } }
 *     responses:
 *       201: { description: "{ interview, warnings, application: { id, status: interviewing } }" }
 *       409: { description: "TRANSITION_NOT_ALLOWED { currentStatus }" }
 *       422: { description: "VALIDATION_ERROR { fields }" }
 *   get:
 *     tags: [Interviews]
 *     summary: Lịch phỏng vấn của NTD (danh sách / tuần) + khối Cần xử lý
 *     description: "view=list: từ hôm nay (mặc định), mỗi item có dayGroup today|tomorrow|this_week|later|past. view=week: mặc định Thứ Hai → Chủ nhật tuần này. needsAction: { rescheduleRequests, missingResults }."
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: view, schema: { type: string, enum: [list, week] } }
 *       - { in: query, name: from, schema: { type: string, format: date } }
 *       - { in: query, name: to, schema: { type: string, format: date } }
 *       - { in: query, name: jobId, schema: { type: string } }
 *       - { in: query, name: status, schema: { type: string, example: "scheduled,confirmed" } }
 *     responses: { 200: { description: "{ view, from, to, items, needsAction }" } }
 *
 * /employer/interviews/{id}:
 *   get:
 *     tags: [Interviews]
 *     summary: Chi tiết lịch (kèm lịch sử yêu cầu đổi giờ)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: Chi tiết lịch } }
 *   put:
 *     tags: [Interviews]
 *     summary: Sửa lịch đã gửi (kèm version) — đổi giờ → về "Chờ xác nhận", lưu giờ cũ
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { startsAt: "2026-11-25T18:00:00+07:00", durationMinutes: 30, mode: online, meetingUrl: "https://meet.google.com/abc-defg-hij", version: 1 } } } }
 *     responses:
 *       200: { description: "{ interview, warnings }" }
 *       409: { description: "VERSION_CONFLICT / INTERVIEW_NOT_EDITABLE" }
 *
 * /employer/interviews/{id}/cancel:
 *   post:
 *     tags: [Interviews]
 *     summary: Huỷ lịch (bắt buộc lý do, Idempotency-Key)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { reason: "Quản lý có việc đột xuất" } } } }
 *     responses: { 200: { description: "{ interview }" } }
 *
 * /employer/interviews/{id}/reschedule/{requestId}:
 *   post:
 *     tags: [Interviews]
 *     summary: Xử lý yêu cầu đổi giờ của SV
 *     description: "accept + slotIndex → lịch đổi sang khung đó, trạng thái Đã xác nhận. decline → giữ giờ cũ. 'Đề xuất giờ khác' = PUT /employer/interviews/{id}."
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: path, name: requestId, required: true, schema: { type: integer } }
 *     requestBody: { content: { application/json: { example: { action: accept, slotIndex: 0 } } } }
 *     responses:
 *       200: { description: "{ interview }" }
 *       409: { description: "REQUEST_NOT_PENDING / SLOT_IN_PAST" }
 *
 * /employer/interviews/{id}/result:
 *   post:
 *     tags: [Interviews]
 *     summary: Ghi kết quả sau phỏng vấn (chỉ sau giờ kết thúc)
 *     description: "noShow = true → trạng thái no_show. resultNote chỉ NTD xem. nextStep.action: send_offer (Đạt) | reject (Không đạt / vắng mặt) | null."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { result: passed, noShow: false, resultNote: "Giao tiếp tốt" } } } }
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { interview: { id: 7, status: completed, result: passed }, nextStep: { action: send_offer, message: "Gửi đề nghị ngay?" } } } } } }
 *       409: { description: INTERVIEW_NOT_ENDED }
 *
 * /student/interviews:
 *   get:
 *     tags: [Interviews]
 *     summary: Lịch phỏng vấn của tôi
 *     description: "Mỗi item: previous (giờ cũ — gạch ngang) khi changed, cancelReason, pendingReschedule, joinWindow (Vào phòng họp bật từ 15 phút trước tới lúc kết thúc), mapUrl (Chỉ đường), allowedActions ⊂ [confirm, request_reschedule, add_to_calendar]."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: tab, schema: { type: string, enum: [upcoming, past, cancelled] } }]
 *     responses: { 200: { description: "{ tab, counts, items }" } }
 *
 * /student/interviews/{id}/confirm:
 *   post:
 *     tags: [Interviews]
 *     summary: Xác nhận tham gia
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: Lịch sau khi xác nhận }, 409: { description: INTERVIEW_NOT_EDITABLE } }
 *
 * /student/interviews/{id}/reschedule-request:
 *   post:
 *     tags: [Interviews]
 *     summary: Xin đổi giờ (1–3 khung, lời nhắn bắt buộc)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { proposedSlots: [{ startsAt: "2026-11-26T18:00:00+07:00", endsAt: "2026-11-26T18:30:00+07:00" }], message: "Hôm đó mình có lịch thi" } } } }
 *     responses:
 *       201: { description: Lịch sau khi gửi đề xuất }
 *       409: { description: "PENDING_EXISTS — đang có yêu cầu chờ NTD phản hồi" }
 *
 * /student/interviews/{id}/reschedule-suggestions:
 *   get:
 *     tags: [Interviews]
 *     summary: Gợi ý khung giờ từ lịch rảnh của bạn
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: "[{ startsAt, endsAt, label }]" } }
 */
const router = Router();
const employer = [authenticate, authorize('employer')];
const student = [authenticate, authorize('student')];

router.get('/employer/applications/:id/interview-draft', ...employer, controller.draft);
router.get('/employer/applications/:id/interview-suggestions', ...employer, controller.suggestions);
router.get('/employer/applications/:id/interview-check', ...employer, controller.check);
router.post('/employer/interviews', ...employer, controller.create);
router.get('/employer/interviews', ...employer, controller.list);
router.get('/employer/interviews/:id', ...employer, controller.detail);
router.put('/employer/interviews/:id', ...employer, controller.update);
router.post('/employer/interviews/:id/cancel', ...employer, controller.cancel);
router.post('/employer/interviews/:id/reschedule/:requestId', ...employer, controller.respondReschedule);
router.post('/employer/interviews/:id/result', ...employer, controller.recordResult);

router.get('/student/interviews', ...student, controller.studentList);
router.post('/student/interviews/:id/confirm', ...student, controller.confirm);
router.post('/student/interviews/:id/reschedule-request', ...student, controller.requestReschedule);
router.get('/student/interviews/:id/reschedule-suggestions', ...student, controller.studentSuggestions);

export default router;
