import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import validate from '../../middlewares/validate.middleware.js';
import * as jobController from './job.controller.js';
import { jobBodyValidation, reasonValidation } from './job.validation.js';

/**
 * @openapi
 * components:
 *   schemas:
 *     JobInput:
 *       type: object
 *       required: [title]
 *       properties:
 *         submit: { type: boolean, description: "true = gửi đăng (kiểm tra đầy đủ); false/bỏ trống = lưu nháp (chỉ cần tiêu đề)" }
 *         title: { type: string, example: Phục vụ quán cà phê ca tối }
 *         industryId: { type: integer, example: 1 }
 *         vacancies: { type: integer, example: 3 }
 *         workArrangement: { type: string, enum: [onsite, remote, hybrid] }
 *         locationId: { type: integer, description: "Tỉnh/thành (GET /jobs/meta)" }
 *         address: { type: string, example: 12 Lê Lợi, Phường Bến Thành }
 *         salaryType: { type: string, enum: [hourly, daily, monthly, negotiable] }
 *         salaryMin: { type: integer, example: 25000 }
 *         salaryMax: { type: integer, example: 30000 }
 *         isScheduleFlexible: { type: boolean }
 *         schedules:
 *           type: array
 *           items: { type: object, properties: { dayOfWeek: { type: integer, minimum: 1, maximum: 7 }, start: { type: string, example: "18:00" }, end: { type: string, example: "22:00" } } }
 *         description: { type: string }
 *         requirements: { type: string }
 *         benefits: { type: string }
 *         skills:
 *           type: array
 *           items: { type: object, properties: { skillId: { type: integer }, isRequired: { type: boolean } } }
 *         deadline: { type: string, format: date, description: "Từ ngày mai đến tối đa 60 ngày" }
 *
 * /jobs/meta:
 *   get:
 *     tags: [Jobs]
 *     summary: Danh mục để đăng / lọc tin (tỉnh/thành, ngành nghề, kỹ năng, giới hạn, lương tối thiểu)
 *     responses:
 *       200: { description: Thành công }
 *
 * /jobs:
 *   get:
 *     tags: [Jobs]
 *     summary: Tìm việc — chỉ tin đang tuyển, còn hạn, của nhà tuyển dụng đã xác minh
 *     parameters:
 *       - { in: query, name: q, schema: { type: string } }
 *       - { in: query, name: locationId, schema: { type: integer } }
 *       - { in: query, name: industryId, schema: { type: integer } }
 *       - { in: query, name: salaryType, schema: { type: string, enum: [hourly, daily, monthly, negotiable] } }
 *       - { in: query, name: workArrangement, schema: { type: string, enum: [onsite, remote, hybrid] } }
 *       - { in: query, name: days, schema: { type: string, example: "6,7" }, description: "Có ca vào các thứ (1 = Thứ Hai … 7 = Chủ Nhật)" }
 *       - { in: query, name: sort, schema: { type: string, enum: [newest, deadline, salary] } }
 *       - { in: query, name: page, schema: { type: integer } }
 *     responses:
 *       200: { description: "{ items, total, page, pageSize }" }
 *
 * /jobs/{slugId}:
 *   get:
 *     tags: [Jobs]
 *     summary: Chi tiết tin ("phuc-vu-quan-ca-phe-12" hoặc "12")
 *     parameters: [{ in: path, name: slugId, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: Thành công }
 *       404: { description: JOB_NOT_FOUND }
 */
export const publicJobRoutes = Router();
publicJobRoutes.get('/meta', jobController.meta);
publicJobRoutes.get('/', jobController.listPublic);
publicJobRoutes.get('/:slugId', jobController.getPublic);

/**
 * @openapi
 * /employers/me/jobs:
 *   get:
 *     tags: [Employer - Jobs]
 *     summary: Tin của tôi + số lượng theo trạng thái
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: status, schema: { type: string, enum: [draft, pending_review, open, paused, rejected, hidden, closed] } }
 *     responses:
 *       200: { description: "{ items, counts, canPublish }" }
 *   post:
 *     tags: [Employer - Jobs]
 *     summary: Tạo tin (lưu nháp hoặc gửi đăng)
 *     description: |
 *       Gửi đăng chỉ dành cho đơn vị đã xác minh (403 EMPLOYER_NOT_VERIFIED).
 *       Nội dung được kiểm tra tự động: sạch → đăng ngay; có dấu hiệu (thu phí, đặt cọc, đa cấp,
 *       liên hệ ngoài nền tảng, lương bất thường, ca đêm…) → chờ admin kiểm duyệt.
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/JobInput' } } } }
 *     responses:
 *       201: { description: Đã tạo }
 *       400: { $ref: '#/components/responses/ValidationError' }
 *       403: { description: EMPLOYER_NOT_VERIFIED }
 *       409: { description: "PROFILE_REQUIRED | TOO_MANY_ACTIVE_JOBS" }
 *
 * /employers/me/jobs/check:
 *   post:
 *     tags: [Employer - Jobs]
 *     summary: Kiểm tra tin trước khi gửi (không lưu) → lỗi + dấu hiệu cần kiểm duyệt
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/JobInput' } } } }
 *     responses:
 *       200: { description: "{ errors, flags, riskLevel, canPublish, willAutoPublish }" }
 *
 * /employers/me/jobs/{id}:
 *   get:
 *     tags: [Employer - Jobs]
 *     summary: Chi tiết tin của tôi
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Thành công }
 *   put:
 *     tags: [Employer - Jobs]
 *     summary: Sửa tin
 *     description: Tin đang hiển thị phải đủ thông tin; nội dung mới có dấu hiệu → chuyển chờ duyệt. Tin đã đóng / bị ẩn không sửa được.
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/JobInput' } } } }
 *     responses:
 *       200: { description: Đã lưu }
 *       409: { description: JOB_NOT_EDITABLE }
 *   delete:
 *     tags: [Employer - Jobs]
 *     summary: Xoá tin nháp / bị từ chối
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       204: { $ref: '#/components/responses/NoContent' }
 *
 * /employers/me/jobs/{id}/{action}:
 *   post:
 *     tags: [Employer - Jobs]
 *     summary: "submit — gửi đăng · pause — tạm dừng · resume — mở lại · close — đóng tin · duplicate — nhân bản thành nháp"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: path, name: action, required: true, schema: { type: string, enum: [submit, pause, resume, close, duplicate] } }
 *     responses:
 *       200: { description: Thành công }
 *       409: { description: INVALID_STATUS }
 */
export const employerJobRoutes = Router();
employerJobRoutes.use(authenticate, authorize('employer'));
employerJobRoutes.get('/', jobController.listMine);
employerJobRoutes.post('/check', jobController.check);
employerJobRoutes.post('/', validate(jobBodyValidation), jobController.create);
employerJobRoutes.get('/:id', jobController.getMine);
employerJobRoutes.put('/:id', validate(jobBodyValidation), jobController.update);
employerJobRoutes.delete('/:id', jobController.remove);
employerJobRoutes.post('/:id/submit', jobController.submit);
employerJobRoutes.post('/:id/pause', jobController.pause);
employerJobRoutes.post('/:id/resume', jobController.resume);
employerJobRoutes.post('/:id/close', jobController.close);
employerJobRoutes.post('/:id/duplicate', jobController.duplicate);

/**
 * @openapi
 * /admin/jobs:
 *   get:
 *     tags: [Admin - Jobs]
 *     summary: Danh sách tin để kiểm duyệt
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: status, schema: { type: string, enum: [pending_review, open, paused, rejected, hidden, closed, all], default: pending_review } }
 *       - { in: query, name: q, schema: { type: string } }
 *       - { in: query, name: page, schema: { type: integer } }
 *     responses:
 *       200: { description: "{ items, total, page, pageSize }" }
 *
 * /admin/jobs/{id}:
 *   get:
 *     tags: [Admin - Jobs]
 *     summary: Chi tiết tin + dấu hiệu kiểm tra tự động
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Thành công }
 *
 * /admin/jobs/{id}/{action}:
 *   post:
 *     tags: [Admin - Jobs]
 *     summary: "approve — duyệt · reject { reason } — từ chối · hide { reason } — ẩn tin vi phạm · restore — khôi phục"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: path, name: action, required: true, schema: { type: string, enum: [approve, reject, hide, restore] } }
 *     responses:
 *       200: { description: Thành công }
 *       409: { description: INVALID_STATUS }
 */
export const adminJobRoutes = Router();
adminJobRoutes.use(authenticate, authorize('admin'));
adminJobRoutes.get('/', jobController.adminList);
adminJobRoutes.get('/:id', jobController.adminGet);
adminJobRoutes.post('/:id/approve', jobController.adminApprove);
adminJobRoutes.post('/:id/reject', validate(reasonValidation), jobController.adminReject);
adminJobRoutes.post('/:id/hide', validate(reasonValidation), jobController.adminHide);
adminJobRoutes.post('/:id/restore', jobController.adminRestore);
