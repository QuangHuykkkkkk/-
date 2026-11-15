import { Router } from 'express';
import * as companyController from './company.controller.js';

/**
 * Prefix: /api/v1/companies — công khai, chỉ doanh nghiệp ĐÃ XÁC MINH.
 * Tin đang tuyển của một doanh nghiệp: GET /jobs?employerId=:id
 *
 * @openapi
 * /companies:
 *   get:
 *     tags: [Companies]
 *     summary: Danh sách doanh nghiệp đã xác minh
 *     parameters:
 *       - { in: query, name: q, schema: { type: string } }
 *       - { in: query, name: industryId, schema: { type: integer } }
 *       - { in: query, name: locationId, schema: { type: integer } }
 *       - { in: query, name: hiring, schema: { type: string, enum: ['1'] }, description: Chỉ đơn vị đang tuyển }
 *       - { in: query, name: page, schema: { type: integer } }
 *     responses:
 *       200: { description: "{ items: [{ id, name, type, industry, province, verifiedAt, openJobs }], total, page, pageSize }" }
 *
 * /companies/{id}:
 *   get:
 *     tags: [Companies]
 *     summary: Trang doanh nghiệp (giới thiệu, số liệu uy tín)
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string }, description: "12 hoặc ten-cong-ty-12" }
 *     responses:
 *       200: { description: "{ id, name, description, website, address, stats: { postedJobs, hired }, openJobs }" }
 *       404: { description: COMPANY_NOT_FOUND }
 */
const router = Router();

router.get('/', companyController.list);
router.get('/:id', companyController.get);

export default router;
