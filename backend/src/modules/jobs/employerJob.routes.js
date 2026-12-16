import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as controller from './employerJob.controller.js';

/**
 * Prefix: /api/v1/employer/jobs — tin tuyển dụng của NTD đang đăng nhập (Đợt 1 — Bước 3).
 * Trạng thái: draft | pending_review | changes_requested | open | paused | closed | rejected | hidden
 * Danh sách có thêm expired (tin đã đăng nhưng qua hạn nộp); chi tiết tin giữ open kèm isExpired: true
 *
 * @openapi
 * /employer/jobs:
 *   get:
 *     tags: [Employer - Jobs]
 *     summary: Danh sách tin (kèm số đếm theo trạng thái)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: status, schema: { type: string, enum: [all, draft, pending_review, changes_requested, open, expired, paused, closed, rejected, hidden] } }
 *       - { in: query, name: q, description: Tìm theo tiêu đề (không dấu), schema: { type: string } }
 *       - { in: query, name: sort, schema: { type: string, enum: [updated, deadline] } }
 *       - { in: query, name: page, schema: { type: integer } }
 *       - { in: query, name: pageSize, schema: { type: integer, maximum: 50 } }
 *     responses:
 *       200: { description: "{ items: [{ id, title, status, industryName, wardName, applicationDeadline, updatedAt, hasPendingRevision, reason, lastModeration, newApplications: 1, totalApplications: 4 }], total, counts: { all, draft, open, … } }" }
 *   post:
 *     tags: [Employer - Jobs]
 *     summary: Tạo tin nháp
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       content:
 *         application/json:
 *           example: { title: "Nhân viên phục vụ ca tối – quán cà phê", industryId: 2, jobTypeIds: [2, 3], headcount: 2, description: "Phục vụ khách tại quán.\n- Dọn bàn", skills: [{ id: 1, isRequired: true }], salaryNegotiable: false, salaryMin: 25000, salaryMax: 30000, salaryUnit: hour, useEmployerAddress: true, schedules: [{ dayOfWeek: 1, start: "18:00", end: "22:00" }], applicationDeadline: "2026-12-15", contactName: "Trần Thu Hà", contactPhone: "0901234567" }
 *     responses:
 *       201: { description: Tin nháp }
 *       422: { description: "VALIDATION_ERROR { fields } (sai kiểu / quá dài)" }
 *
 * /employer/jobs/{id}:
 *   get:
 *     tags: [Employer - Jobs]
 *     summary: Chi tiết tin (nội dung đang sửa + live + pendingRevision + lastModeration)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: OK }, 404: { description: NOT_FOUND } }
 *   put:
 *     tags: [Employer - Jobs]
 *     summary: Lưu nội dung (kèm version). Tin đang tuyển/tạm dừng → lưu bản làm việc, trang công khai không đổi
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Tin sau khi lưu }
 *       409: { description: "VERSION_CONFLICT / PENDING_REVISION_EXISTS / INVALID_STATUS" }
 *       422: { description: "VALIDATION_ERROR { fields }" }
 *   delete:
 *     tags: [Employer - Jobs]
 *     summary: Xoá tin nháp
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 204: { description: Đã xoá }, 409: { description: INVALID_STATUS } }
 *
 * /employer/jobs/{id}/quick:
 *   patch:
 *     tags: [Employer - Jobs]
 *     summary: Đổi số lượng cần tuyển / hạn nộp — không cần duyệt lại
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { headcount: 3, applicationDeadline: "2026-12-30" } } } }
 *     responses: { 200: { description: OK }, 422: { description: "VALIDATION_ERROR { fields }" } }
 *
 * /employer/jobs/{id}/submit:
 *   post:
 *     tags: [Employer - Jobs]
 *     summary: Gửi duyệt (tin mới hoặc bản sửa của tin đang công khai)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: "revision { id, kind: new|edit, submittedAt, data, job }" }
 *       403: { description: EMPLOYER_NOT_VERIFIED }
 *       409: { description: "PENDING_REVISION_EXISTS / INVALID_STATUS" }
 *       422: { description: "VALIDATION_ERROR { fields } — các lỗi còn lại" }
 *
 * /employer/jobs/{id}/withdraw-revision:
 *   post:
 *     tags: [Employer - Jobs]
 *     summary: Rút bản đang chờ duyệt (tin mới → về nháp; bản sửa → sửa tiếp)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: OK }, 409: { description: NO_PENDING_REVISION } }
 *
 * /employer/jobs/{id}/status:
 *   post:
 *     tags: [Employer - Jobs]
 *     summary: Tạm dừng / mở lại / đóng tin
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { to: closed, reason: "Đã tuyển đủ" } } } }
 *     responses: { 200: { description: OK }, 409: { description: INVALID_STATUS }, 422: { description: "Thiếu lý do đóng tin" } }
 *
 * /employer/jobs/{id}/duplicate:
 *   post:
 *     tags: [Employer - Jobs]
 *     summary: Nhân bản thành tin nháp mới
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 201: { description: Tin nháp mới } }
 */
const router = Router();
router.use(authenticate, authorize('employer'));

router.get('/', controller.list);
router.post('/', controller.create);
router.get('/:id', controller.get);
router.put('/:id', controller.update);
router.delete('/:id', controller.remove);
router.patch('/:id/quick', controller.quickUpdate);
router.post('/:id/submit', controller.submit);
router.post('/:id/withdraw-revision', controller.withdrawRevision);
router.post('/:id/status', controller.changeStatus);
router.post('/:id/duplicate', controller.duplicate);

export default router;
