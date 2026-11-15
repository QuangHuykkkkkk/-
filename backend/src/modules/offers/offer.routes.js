import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import validate from '../../middlewares/validate.middleware.js';
import * as offerController from './offer.controller.js';
import { offerValidation, respondValidation, withdrawValidation } from './offer.validation.js';

/**
 * @openapi
 * /employers/me/offers:
 *   get:
 *     tags: [Employer - Offers]
 *     summary: Đề nghị nhận việc đã gửi + số lượng theo trạng thái
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: status, schema: { type: string, enum: [pending, accepted, declined, expired, withdrawn] } }]
 *     responses:
 *       200: { description: "{ items, counts }" }
 *
 * /employers/me/applications/{applicationId}/offers:
 *   post:
 *     tags: [Employer - Offers]
 *     summary: Gửi đề nghị nhận việc
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: applicationId, required: true, schema: { type: integer } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [startDate, salaryType, expiresAt]
 *             properties:
 *               startDate: { type: string, format: date }
 *               salaryType: { type: string, enum: [hourly, daily, monthly, negotiable] }
 *               offeredSalary: { type: integer, description: "≥ lương tối thiểu" }
 *               workSchedule: { type: string }
 *               message: { type: string }
 *               expiresAt: { type: string, format: date, description: "1–14 ngày tới" }
 *     responses:
 *       201: { description: Đã gửi }
 *       409: { description: "OFFER_EXISTS | INVALID_STATUS" }
 *
 * /employers/me/offers/{id}/withdraw:
 *   post:
 *     tags: [Employer - Offers]
 *     summary: Thu hồi đề nghị đang chờ { reason }
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Đã thu hồi }
 *
 * /offers/{id}/{action}:
 *   post:
 *     tags: [Student - Offers]
 *     summary: "Sinh viên trả lời đề nghị: accept (nhận việc) · decline (từ chối) — { note? }"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: path, name: action, required: true, schema: { type: string, enum: [accept, decline] } }
 *     responses:
 *       200: { description: Thành công }
 *       409: { description: INVALID_STATUS }
 */
export const employerOfferRoutes = Router();
employerOfferRoutes.use(authenticate, authorize('employer'));
employerOfferRoutes.get('/', offerController.listForEmployer);
employerOfferRoutes.post('/:id/withdraw', validate(withdrawValidation), offerController.withdraw);

/** Gắn dưới /employers/me/applications/:applicationId/offers */
export const applicationOfferRoutes = Router({ mergeParams: true });
applicationOfferRoutes.use(authenticate, authorize('employer'));
applicationOfferRoutes.post('/', validate(offerValidation), offerController.create);

export const studentOfferRoutes = Router();
studentOfferRoutes.use(authenticate, authorize('student'));
studentOfferRoutes.post('/:id/accept', validate(respondValidation), offerController.accept);
studentOfferRoutes.post('/:id/decline', validate(respondValidation), offerController.decline);
