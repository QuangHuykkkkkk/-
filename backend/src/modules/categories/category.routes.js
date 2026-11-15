import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import validate from '../../middlewares/validate.middleware.js';
import * as categoryController from './category.controller.js';
import { categoryValidation } from './category.validation.js';

/**
 * Prefix: /api/v1/admin/categories — chỉ admin.
 *
 * @openapi
 * /admin/categories/{type}:
 *   get:
 *     tags: [Admin - Categories]
 *     summary: Danh sách ngành nghề / kỹ năng / tỉnh thành kèm số nơi đang dùng
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: type, required: true, schema: { type: string, enum: [industries, skills, locations] } }
 *       - { in: query, name: q, schema: { type: string } }
 *     responses:
 *       200: { description: "[{ id, name, usage, ... }]" }
 *   post:
 *     tags: [Admin - Categories]
 *     summary: Thêm mới
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: type, required: true, schema: { type: string, enum: [industries, skills, locations] } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name: { type: string }
 *               description: { type: string, description: Chỉ ngành nghề }
 *               isActive: { type: boolean, description: Chỉ ngành nghề }
 *     responses:
 *       201: { description: Đã thêm }
 *       409: { description: DUPLICATE_NAME }
 *
 * /admin/categories/{type}/{id}:
 *   put:
 *     tags: [Admin - Categories]
 *     summary: Sửa tên / mô tả / ẩn hiện (ngành nghề)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: type, required: true, schema: { type: string, enum: [industries, skills, locations] } }
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     responses:
 *       200: { description: Đã lưu }
 *   delete:
 *     tags: [Admin - Categories]
 *     summary: Xoá (chỉ khi chưa được dùng)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: type, required: true, schema: { type: string, enum: [industries, skills, locations] } }
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     responses:
 *       204: { $ref: '#/components/responses/NoContent' }
 *       409: { description: IN_USE }
 */
const router = Router();
router.use(authenticate, authorize('admin'));

router.get('/:type', categoryController.list);
router.post('/:type', validate(categoryValidation), categoryController.create);
router.put('/:type/:id', validate(categoryValidation), categoryController.update);
router.delete('/:type/:id', categoryController.remove);

export default router;
