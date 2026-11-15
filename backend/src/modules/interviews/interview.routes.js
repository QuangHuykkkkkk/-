import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import validate from '../../middlewares/validate.middleware.js';
import * as interviewController from './interview.controller.js';
import { cancelValidation, interviewValidation, rescheduleRequestValidation, respondRequestValidation } from './interview.validation.js';

/**
 * @openapi
 * components:
 *   schemas:
 *     InterviewInput:
 *       type: object
 *       required: [scheduledAt, mode]
 *       properties:
 *         scheduledAt: { type: string, format: date-time, description: "≥ 30 phút nữa, ≤ 60 ngày" }
 *         durationMinutes: { type: integer, default: 30, minimum: 15, maximum: 240 }
 *         mode: { type: string, enum: [offline, online, phone] }
 *         location: { type: string, description: "Bắt buộc khi offline" }
 *         meetingUrl: { type: string, description: "Bắt buộc khi online" }
 *         note: { type: string }
 *
 * /employers/me/interviews:
 *   get:
 *     tags: [Employer - Interviews]
 *     summary: Lịch phỏng vấn (sắp tới / yêu cầu đổi lịch / đã qua)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: scope, schema: { type: string, enum: [upcoming, requests, past] } }]
 *     responses:
 *       200: { description: "{ items, counts }" }
 *
 * /employers/me/applications/{applicationId}/interviews:
 *   post:
 *     tags: [Employer - Interviews]
 *     summary: Hẹn phỏng vấn ứng viên (không trùng giờ với buổi khác)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: applicationId, required: true, schema: { type: integer } }]
 *     requestBody: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/InterviewInput' } } } }
 *     responses:
 *       201: { description: Đã hẹn }
 *       409: { description: "TIME_CONFLICT | INTERVIEW_EXISTS | INVALID_STATUS" }
 *
 * /employers/me/interviews/{id}:
 *   put:
 *     tags: [Employer - Interviews]
 *     summary: Dời lịch / sửa thông tin (sinh viên xác nhận lại)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/InterviewInput' } } } }
 *     responses:
 *       200: { description: Đã cập nhật }
 *
 * /employers/me/interviews/{id}/{action}:
 *   post:
 *     tags: [Employer - Interviews]
 *     summary: "Huỷ lịch (cancel { reason }) · Đánh dấu đã phỏng vấn (complete) · Trả lời yêu cầu đổi lịch (reschedule-response { accept, note })"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: path, name: action, required: true, schema: { type: string, enum: [cancel, complete, reschedule-response] } }
 *     responses:
 *       200: { description: Thành công }
 *
 * /interviews/{id}/confirm:
 *   post:
 *     tags: [Student - Interviews]
 *     summary: Sinh viên xác nhận tham gia
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Thành công }
 *
 * /interviews/{id}/reschedule-request:
 *   post:
 *     tags: [Student - Interviews]
 *     summary: Sinh viên xin đổi lịch { proposedAt, reason }
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Thành công }
 */
export const employerInterviewRoutes = Router();
employerInterviewRoutes.use(authenticate, authorize('employer'));
employerInterviewRoutes.get('/', interviewController.listForEmployer);
employerInterviewRoutes.put('/:id', validate(interviewValidation), interviewController.update);
employerInterviewRoutes.post('/:id/cancel', validate(cancelValidation), interviewController.cancel);
employerInterviewRoutes.post('/:id/complete', interviewController.complete);
employerInterviewRoutes.post('/:id/reschedule-response', validate(respondRequestValidation), interviewController.respondRequest);

/** Gắn dưới /employers/me/applications/:applicationId/interviews */
export const applicationInterviewRoutes = Router({ mergeParams: true });
applicationInterviewRoutes.use(authenticate, authorize('employer'));
applicationInterviewRoutes.post('/', validate(interviewValidation), interviewController.create);

export const studentInterviewRoutes = Router();
studentInterviewRoutes.use(authenticate, authorize('student'));
studentInterviewRoutes.post('/:id/confirm', interviewController.confirm);
studentInterviewRoutes.post('/:id/reschedule-request', validate(rescheduleRequestValidation), interviewController.requestReschedule);
