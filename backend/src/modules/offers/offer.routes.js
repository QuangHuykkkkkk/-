import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as controller from './offer.controller.js';

/**
 * Đề nghị nhận việc NTD ↔ SV (Đợt 3 — Bước 3) — prefix /api/v1.
 * status: sent | accepted | declined | superseded | revoked | expired.
 * Nội dung bất biến sau khi gửi; sửa = gửi phiên bản mới (versionNo + 1), bản cũ superseded.
 *
 * @openapi
 * /employer/applications/{id}/offer-draft:
 *   get:
 *     tags: [Offers]
 *     summary: Điền sẵn form đề nghị (từ tin, hoặc từ đề nghị đang mở khi sửa)
 *     description: "mode: new | revise. job.salary* dùng cho cảnh báo mềm 'Mức lương thấp hơn tin đã đăng'. jobSchedules hiển thị WeekGrid view. limits.minStartDate = ngày mai."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: "{ mode, canSend, application, candidate, currentOffer, nextVersionNo, prefill, job, jobSchedules, limits, notes }" } }
 *
 * /employer/applications/{id}/offers/preview:
 *   post:
 *     tags: [Offers]
 *     summary: Xem trước đề nghị đúng giao diện SV (không lưu)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: "{ letter: { offer, employer, job, diffFromJob }, warnings }" }, 422: { description: "VALIDATION_ERROR { fields }" } }
 *
 * /employer/applications/{id}/offers:
 *   post:
 *     tags: [Offers]
 *     summary: Gửi đề nghị / gửi phiên bản mới (Idempotency-Key)
 *     description: "Từ reviewing (bỏ qua phỏng vấn), interviewing hoặc offered (không còn đề nghị mở / sửa đề nghị). replacesOfferId (tuỳ chọn) = id đề nghị đang mở khi sửa — lệch → 409 OFFER_CHANGED. salaryAmount nhận '25.000' hoặc 25000. startDate phải sau hôm nay. expiresInDays 1–14 (mặc định 7)."
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: header, name: Idempotency-Key, schema: { type: string } }
 *     requestBody: { content: { application/json: { example: { positionTitle: "Phục vụ ca tối", salaryAmount: 27000, salaryUnit: hour, salaryNote: "Trả cuối tuần qua chuyển khoản", workLocation: "12 Lê Lợi, Phường Sài Gòn, TP. Hồ Chí Minh", startDate: "2026-12-01", scheduleNote: "Tối T2, T4, T6 18:00–22:00", content: "Chúng tôi rất vui mời bạn…", conditionsNote: "Thử việc 2 tuần", expiresInDays: 7 } } } }
 *     responses:
 *       201: { description: "{ offer, warnings: [{ code: SALARY_BELOW_JOB | SALARY_UNIT_DIFFERENT, message }], application: { id, status: offered } }" }
 *       409: { description: "TRANSITION_NOT_ALLOWED { currentStatus } / OFFER_CHANGED { currentOfferId }" }
 *       422: { description: "VALIDATION_ERROR { fields }" }
 *   get:
 *     tags: [Offers]
 *     summary: Lịch sử phiên bản đề nghị của đơn (mới nhất trước, có changedFields so với bản trước)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: "[offer versions]" } }
 *
 * /employer/offers:
 *   get:
 *     tags: [Offers]
 *     summary: Tất cả đề nghị của NTD
 *     description: "expiringSoon = còn dưới 24 giờ (tô đỏ)."
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: tab, schema: { type: string, enum: [pending, accepted, declined, expired, revoked] } }
 *       - { in: query, name: page, schema: { type: integer } }
 *     responses: { 200: { description: "{ tab, counts, items, total, page, pageSize }" } }
 *
 * /employer/offers/{id}:
 *   get:
 *     tags: [Offers]
 *     summary: Xem lại một phiên bản đề nghị (nội dung bất biến)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: "{ offer, employer, job, candidate, diffFromJob, applicationId, latestOfferId, allowedActions: [revise, revoke] }" } }
 *
 * /employer/offers/{id}/revoke:
 *   post:
 *     tags: [Offers]
 *     summary: Thu hồi đề nghị (bắt buộc lý do, Idempotency-Key) — đơn giữ nguyên trạng thái
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { reason: "Vị trí tạm ngưng tuyển" } } } }
 *     responses: { 200: { description: "{ offer, application }" }, 409: { description: OFFER_NOT_OPEN } }
 *
 * /student/offers/{id}:
 *   get:
 *     tags: [Offers]
 *     summary: Đề nghị nhận việc (trang SV)
 *     description: "allowedActions ⊂ [accept, decline] chỉ khi status = sent và là phiên bản mới nhất. notice.kind: superseded (kèm latestOfferId) | revoked | expired | accepted | declined. countdown.serverNow để đếm ngược đúng giờ server. diffFromJob: trường khác tin đã đăng (badge 'Khác tin đăng' + jobValue cho tooltip)."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { offer: { id: 3, versionNo: 2, status: sent, positionTitle: "Phục vụ ca tối", salaryAmount: 24000, salaryUnit: hour, salaryNote: "", workLocation: "12 Lê Lợi", startDate: "2026-12-01", scheduleNote: "Tối T2, T4", content: "…", conditionsNote: "", sentAt: "2026-11-22T03:00:00.000Z", expiresAt: "2026-11-29T16:59:59.000Z" }, employer: { id: 2, name: "Chuỗi Cà Phê Mộc", logoUrl: null, verifiedAt: "2026-11-01T00:00:00.000Z" }, job: { id: 12, title: "Phục vụ ca tối" }, diffFromJob: [{ field: salaryAmount, jobValue: "25.000–30.000 đ/giờ", offerValue: "24.000 đ/giờ", direction: lower }], applicationId: 15, latestOfferId: 3, isLatest: true, allowedActions: [accept, decline], notice: null, countdown: { expiresAt: "2026-11-29T16:59:59.000Z", serverNow: "2026-11-22T05:00:00.000Z", expiringSoon: false } } }
 *
 * /student/offers/{id}/accept:
 *   post:
 *     tags: [Offers]
 *     summary: Chấp nhận đề nghị → đơn thành Đã tuyển (không hoàn tác)
 *     description: "acknowledged phải = true (checkbox 'Tôi đã đọc kỹ nội dung đề nghị phiên bản N'). versionNo phải khớp phiên bản đang xem. NTD vừa thu hồi / gửi bản mới → 409 OFFER_NOT_OPEN, frontend hiện 'Đề nghị vừa thay đổi' và tải lại."
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: header, name: Idempotency-Key, schema: { type: string } }
 *     requestBody: { content: { application/json: { example: { versionNo: 2, acknowledged: true } } } }
 *     responses:
 *       200: { content: { application/json: { example: { success: true, message: "Chúc mừng! Bạn đã được tuyển", data: { applicationId: 15, status: hired, offerId: 3 } } } } }
 *       409: { description: "OFFER_NOT_OPEN { currentStatus, latestOfferId }" }
 *       422: { description: ACKNOWLEDGEMENT_REQUIRED }
 *
 * /student/offers/{id}/decline:
 *   post:
 *     tags: [Offers]
 *     summary: Từ chối đề nghị (lý do tuỳ chọn) → đơn thành offer_declined
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { reasonCode: other_job, reason: "" } } } }
 *     responses: { 200: { description: "{ applicationId, status: offer_declined }" }, 409: { description: OFFER_NOT_OPEN } }
 */
const router = Router();
const employer = [authenticate, authorize('employer')];
const student = [authenticate, authorize('student')];

router.get('/employer/applications/:id/offer-draft', ...employer, controller.draft);
router.post('/employer/applications/:id/offers/preview', ...employer, controller.preview);
router.post('/employer/applications/:id/offers', ...employer, controller.create);
router.get('/employer/applications/:id/offers', ...employer, controller.versions);
router.get('/employer/offers', ...employer, controller.list);
router.get('/employer/offers/:id', ...employer, controller.employerDetail);
router.post('/employer/offers/:id/revoke', ...employer, controller.revoke);

router.get('/student/offers/:id', ...student, controller.studentDetail);
router.post('/student/offers/:id/accept', ...student, controller.accept);
router.post('/student/offers/:id/decline', ...student, controller.decline);

export default router;
