import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { singleFile } from '../../middlewares/upload.middleware.js';
import * as fileController from './file.controller.js';

/**
 * Prefix: /api/v1/files
 *
 * @openapi
 * /files:
 *   post:
 *     tags: [Files]
 *     summary: Tải tệp lên (logo, ảnh đại diện công khai / giấy tờ xác minh, CV riêng tư)
 *     description: "Tối đa 10 MB, kiểm tra loại tệp theo nội dung. logo, avatar: JPG/PNG/WebP (công khai, có url). verification_document: PDF/JPG/PNG. cv: chỉ PDF. Tệp riêng tư có url = null — xem qua /files/{id}/view-url. avatar và cv chỉ sinh viên tải được (403)."
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [file, purpose]
 *             properties:
 *               file: { type: string, format: binary }
 *               purpose: { type: string, enum: [logo, verification_document, avatar, cv] }
 *     responses:
 *       201:
 *         content:
 *           application/json:
 *             example: { success: true, data: { id: 12, url: "http://localhost:5000/uploads/public/2026/11/ab.png", originalName: logo.png, mimeType: image/png, sizeBytes: 20480, purpose: logo } }
 *       422: { description: "VALIDATION_ERROR / FILE_TOO_LARGE / FILE_TYPE_NOT_ALLOWED kèm fields.file" }
 *
 * /files/{id}/view-url:
 *   get:
 *     tags: [Files]
 *     summary: Lấy link xem tài liệu (có hạn, ghi nhật ký) — chủ tệp, Admin, hoặc NTD xem CV của đơn ứng tuyển
 *     description: "NTD xem CV ứng viên: truyền applicationId của đơn ứng tuyển vào tin của mình (Đợt 3)."
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: query, name: applicationId, schema: { type: integer } }
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { url: "http://localhost:5000/api/v1/files/12/content?expires=…&sig=…", expiresAt: "2026-11-16T10:05:00.000Z", mimeType: application/pdf } }
 *       403: { description: Không phải chủ tệp / Admin }
 *
 * /files/{id}/content:
 *   get:
 *     tags: [Files]
 *     summary: Nội dung tệp qua link có chữ ký (dùng trong img / iframe)
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: query, name: expires, required: true, schema: { type: integer } }
 *       - { in: query, name: sig, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Nội dung tệp }
 *       403: { description: LINK_EXPIRED }
 */
const router = Router();

router.post('/', authenticate, singleFile('file'), fileController.upload);
router.get('/:id/view-url', authenticate, fileController.viewUrl);
router.get('/:id/content', fileController.content);

export default router;
