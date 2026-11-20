import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import { singleFile } from '../../middlewares/upload.middleware.js';
import * as catalogController from './catalog.controller.js';

/**
 * Danh mục (Đợt 1 — Bước 1).
 * :type = industries | skills | job-types | verification-document-types | report-reasons | locations
 *
 * @openapi
 * /admin/catalog/{type}:
 *   get:
 *     tags: [Catalog]
 *     summary: "[Admin] Danh sách danh mục (lọc, tìm không dấu, phân trang)"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: type, required: true, schema: { type: string, enum: [industries, skills, job-types, verification-document-types, report-reasons, locations] } }
 *       - { in: query, name: q, schema: { type: string } }
 *       - { in: query, name: status, schema: { type: string, enum: [all, active, inactive] } }
 *       - { in: query, name: parentId, description: "Khu vực: id cấp cha (bỏ trống = tỉnh/thành)", schema: { type: integer } }
 *       - { in: query, name: level, description: "Ngành nghề: 1 = chỉ ngành cấp 1", schema: { type: integer } }
 *       - { in: query, name: page, schema: { type: integer } }
 *       - { in: query, name: pageSize, schema: { type: integer, maximum: 500 } }
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { items: [{ id: 2, name: "Phục vụ", parentId: 1, parentName: "Dịch vụ ăn uống", sortOrder: 1, childCount: 0, jobCount: 12, isActive: true, version: 1 }], total: 1, page: 1, pageSize: 20 } }
 *   post:
 *     tags: [Catalog]
 *     summary: "[Admin] Thêm mục"
 *     description: "Trường tuỳ loại: name; code (job-types, verification-document-types, report-reasons, locations — không sửa được sau khi tạo); parentId, sortOrder (industries); severity 1–3 (report-reasons); parentId, lat, lng (locations)."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: type, required: true, schema: { type: string } }]
 *     requestBody: { content: { application/json: { example: { name: "Phục vụ", parentId: 1, sortOrder: 1 } } } }
 *     responses:
 *       201: { description: Mục vừa tạo }
 *       409: { description: "DUPLICATE_NAME (khác dấu/hoa thường) / DUPLICATE_CODE, kèm fields" }
 *       422: { description: "VALIDATION_ERROR kèm fields" }
 *
 * /admin/catalog/{type}/{id}:
 *   patch:
 *     tags: [Catalog]
 *     summary: "[Admin] Sửa mục / bật-tắt Đang dùng (kèm version)"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: type, required: true, schema: { type: string } }
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     requestBody: { content: { application/json: { example: { isActive: false, version: 3 } } } }
 *     responses:
 *       200: { description: Mục sau khi sửa }
 *       409: { description: "VERSION_CONFLICT { currentVersion } / DUPLICATE_NAME" }
 *
 * /admin/catalog/{type}/check-name:
 *   get:
 *     tags: [Catalog]
 *     summary: "[Admin] Kiểm tra trùng tên khi đang gõ"
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: type, required: true, schema: { type: string } }
 *       - { in: query, name: name, required: true, schema: { type: string } }
 *       - { in: query, name: excludeId, schema: { type: integer } }
 *       - { in: query, name: parentId, schema: { type: integer } }
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { duplicate: true, match: { id: 2, name: "Phục vụ" } } }
 *
 * /admin/catalog/locations/import:
 *   post:
 *     tags: [Catalog]
 *     summary: "[Admin] Nhập khu vực từ CSV (code,name,parent_code,level)"
 *     description: "dryRun=true chỉ kiểm tra. Mã cha có thể ở CSDL hoặc ở dòng phía trên."
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: dryRun, schema: { type: boolean } }]
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema: { type: object, properties: { file: { type: string, format: binary } } }
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { valid: 18, invalid: 2, errors: [{ line: 5, code: "760", message: "Mã 760 đã tồn tại" }], imported: true } }
 *
 * /catalog/schools:
 *   get:
 *     tags: [Catalog]
 *     summary: Gợi ý tên trường cho ô "Trường" trong hồ sơ sinh viên (tối đa 10, tìm không dấu) — Đợt 2
 *     parameters: [{ in: query, name: q, schema: { type: string, example: "bach khoa" } }]
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: [{ name: "Trường Đại học Bách khoa Hà Nội" }] } } } }
 *
 * /catalog/{type}:
 *   get:
 *     tags: [Catalog]
 *     summary: Danh mục công khai cho các form (chỉ mục đang dùng)
 *     parameters:
 *       - { in: path, name: type, required: true, schema: { type: string } }
 *       - { in: query, name: parentId, description: "Khu vực: id cấp cha (bỏ trống = tỉnh/thành)", schema: { type: integer } }
 *       - { in: query, name: q, description: "Tìm không dấu (kỹ năng: tối đa 20 kết quả)", schema: { type: string } }
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { items: [{ id: 1, name: "TP. Hồ Chí Minh", code: "79", parentId: null, level: province }] } }
 */
export const adminCatalogRouter = Router();
adminCatalogRouter.use(authenticate, authorize('admin'));
adminCatalogRouter.post('/locations/import', singleFile('file'), catalogController.importLocations);
adminCatalogRouter.get('/:type/check-name', catalogController.checkName);
adminCatalogRouter.get('/:type', catalogController.adminList);
adminCatalogRouter.post('/:type', catalogController.create);
adminCatalogRouter.patch('/:type/:id', catalogController.update);

export const publicCatalogRouter = Router();
publicCatalogRouter.get('/schools', catalogController.schools);
publicCatalogRouter.get('/:type', catalogController.publicList);
