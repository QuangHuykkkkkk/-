import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import validate from '../../middlewares/validate.middleware.js';
import * as verificationController from './verification.controller.js';

/**
 * Prefix: /api/v1/admin/verifications — chỉ admin.
 *
 * @openapi
 * /admin/verifications:
 *   get:
 *     tags: [Admin - Verification]
 *     summary: Danh sách hồ sơ xác minh nhà tuyển dụng
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: status, schema: { type: string, enum: [pending, approved, rejected, all], default: pending } }
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: pageSize, schema: { type: integer, default: 10, maximum: 50 } }
 *     responses:
 *       200: { description: "{ items, total, page, pageSize }" }
 *
 * /admin/verifications/{id}:
 *   get:
 *     tags: [Admin - Verification]
 *     summary: Chi tiết hồ sơ + kết quả kiểm tra tự động + danh sách giấy tờ
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Thành công }
 *       404: { description: Không tìm thấy }
 *
 * /admin/verifications/{id}/documents/{documentId}/file:
 *   get:
 *     tags: [Admin - Verification]
 *     summary: Xem ảnh giấy tờ (đã giải mã, không lưu đệm)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: path, name: documentId, required: true, schema: { type: integer } }
 *     responses:
 *       200: { description: Ảnh }
 *       410: { description: Ảnh khuôn mặt đã bị xoá sau khi duyệt }
 *
 * /admin/verifications/{id}/approve:
 *   post:
 *     tags: [Admin - Verification]
 *     summary: Duyệt — đơn vị chuyển sang "Đã xác minh", ảnh khuôn mặt bị xoá
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Đã duyệt }
 *       409: { description: ALREADY_REVIEWED }
 *
 * /admin/verifications/{id}/reject:
 *   post:
 *     tags: [Admin - Verification]
 *     summary: Từ chối kèm lý do — nhà tuyển dụng nhận thông báo và gửi lại được
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [reason]
 *             properties:
 *               reason: { type: string, example: Ảnh CCCD bị che một phần }
 *     responses:
 *       200: { description: Đã từ chối }
 *       409: { description: ALREADY_REVIEWED }
 */
const router = Router();

router.use(authenticate, authorize('admin'));

const rejectValidation = ({ reason }) => {
  const text = typeof reason === 'string' ? reason.trim() : '';
  if (text.length < 5) return { reason: 'Vui lòng nhập lý do từ chối (ít nhất 5 ký tự)' };
  if (text.length > 500) return { reason: 'Lý do tối đa 500 ký tự' };
  return {};
};

router.get('/', verificationController.list);
router.get('/:id', verificationController.detail);
router.get('/:id/documents/:documentId/file', verificationController.documentFile);
router.post('/:id/approve', verificationController.approve);
router.post('/:id/reject', validate(rejectValidation), verificationController.reject);

export default router;
