import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import validate from '../../middlewares/validate.middleware.js';
import * as applicationController from './application.controller.js';
import { applyValidation, statusValidation, withdrawValidation } from './application.validation.js';

/**
 * @openapi
 * /jobs/{jobId}/apply:
 *   post:
 *     tags: [Applications]
 *     summary: Sinh viên ứng tuyển (cập nhật luôn họ tên, SĐT, trường, ngành vào hồ sơ)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: jobId, required: true, schema: { type: integer } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [fullName, phone]
 *             properties:
 *               fullName: { type: string }
 *               phone: { type: string }
 *               school: { type: string }
 *               major: { type: string }
 *               yearOfStudy: { type: integer }
 *               coverLetter: { type: string }
 *     responses:
 *       201: { description: Đã gửi }
 *       409: { description: "JOB_NOT_OPEN | ALREADY_APPLIED | PHONE_TAKEN" }
 *
 * /applications/mine:
 *   get:
 *     tags: [Applications]
 *     summary: Đơn ứng tuyển của tôi (kèm lịch phỏng vấn, đề nghị nhận việc)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Thành công }
 *
 * /applications/{id}/withdraw:
 *   post:
 *     tags: [Applications]
 *     summary: Sinh viên rút hồ sơ
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Đã rút }
 */
export const applyRoutes = Router();
applyRoutes.post('/:jobId/apply', authenticate, authorize('student'), validate(applyValidation), applicationController.apply);

export const studentApplicationRoutes = Router();
studentApplicationRoutes.use(authenticate, authorize('student'));
studentApplicationRoutes.get('/mine', applicationController.listMine);
studentApplicationRoutes.post('/:id/withdraw', validate(withdrawValidation), applicationController.withdraw);

/**
 * @openapi
 * /employers/me/applications:
 *   get:
 *     tags: [Employer - Candidates]
 *     summary: Ứng viên của các tin của tôi + số lượng theo trạng thái + danh sách tin để lọc
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: status, schema: { type: string, enum: [applied, reviewing, shortlisted, interviewing, offered, hired, rejected, withdrawn] } }
 *       - { in: query, name: jobId, schema: { type: integer } }
 *       - { in: query, name: q, schema: { type: string } }
 *       - { in: query, name: page, schema: { type: integer } }
 *     responses:
 *       200: { description: "{ items, total, counts, jobs }" }
 *
 * /employers/me/applications/{id}:
 *   get:
 *     tags: [Employer - Candidates]
 *     summary: Hồ sơ ứng viên (mở lần đầu → tự chuyển "Đang xem xét")
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Thành công }
 *
 * /employers/me/applications/{id}/status:
 *   post:
 *     tags: [Employer - Candidates]
 *     summary: "Đổi trạng thái: shortlisted (danh sách ngắn) · reviewing (bỏ khỏi danh sách ngắn) · rejected (kèm lý do)"
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status: { type: string, enum: [reviewing, shortlisted, rejected] }
 *               note: { type: string }
 *     responses:
 *       200: { description: Thành công }
 *       409: { description: INVALID_STATUS }
 */
export const employerApplicationRoutes = Router();
employerApplicationRoutes.use(authenticate, authorize('employer'));
employerApplicationRoutes.get('/', applicationController.listForEmployer);
employerApplicationRoutes.get('/:id', applicationController.getForEmployer);
employerApplicationRoutes.post('/:id/status', validate(statusValidation), applicationController.updateStatus);
