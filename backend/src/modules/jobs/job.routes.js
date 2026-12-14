import { Router } from 'express';
import { optionalAuthenticate } from '../../middlewares/auth.middleware.js';
import * as controller from './job.controller.js';

/**
 * API công khai (Đợt 1 — Bước 4) — không cần đăng nhập.
 * Chỉ trả tin Đang tuyển và còn hạn.
 * Gửi kèm token sinh viên (không bắt buộc): mỗi thẻ tin có thêm applied, saved; /jobs và /home có thêm
 * appliedJobIds, savedJobIds (Đợt 2).
 *
 * @openapi
 * /jobs:
 *   get:
 *     tags: [Public]
 *     summary: Tìm việc (lọc, sắp xếp, phân trang ở server; tìm không dấu)
 *     description: "Có token sinh viên: mỗi thẻ có applied, saved; data có appliedJobIds, savedJobIds."
 *     parameters:
 *       - { in: query, name: q, schema: { type: string } }
 *       - { in: query, name: province, description: id tỉnh, schema: { type: integer } }
 *       - { in: query, name: ward, description: id phường/xã, schema: { type: integer } }
 *       - { in: query, name: industries, description: "id ngành, ngăn cách dấu phẩy (ngành cha gồm cả ngành con)", schema: { type: string, example: "3,5" } }
 *       - { in: query, name: salaryUnit, schema: { type: string, enum: [hour, shift, day, week, month, task] } }
 *       - { in: query, name: salaryFrom, schema: { type: integer } }
 *       - { in: query, name: salaryTo, schema: { type: integer } }
 *       - { in: query, name: slots, description: "morning|afternoon|evening|weekend (hoặc sang|chieu|toi|cuoi-tuan), hoặc khung tự chọn d@HH:mm-HH:mm (d: 1 = Thứ Hai … 7 = CN)", schema: { type: string, example: "toi,cuoi-tuan,2@08:00-11:00" } }
 *       - { in: query, name: skills, description: "id kỹ năng, ngăn cách dấu phẩy", schema: { type: string } }
 *       - { in: query, name: verified, description: "1 = chỉ NTD đã xác minh", schema: { type: integer, enum: [0, 1] } }
 *       - { in: query, name: minDaysLeft, description: "Hạn nộp còn ít nhất N ngày", schema: { type: integer, example: 3 } }
 *       - { in: query, name: sort, schema: { type: string, enum: [newest, relevance] } }
 *       - { in: query, name: page, schema: { type: integer } }
 *       - { in: query, name: pageSize, schema: { type: integer, default: 12 } }
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { items: [{ id: 1024, slug: phuc-vu-quan-ca-phe, title: "Phục vụ quán cà phê", salaryMin: 25000, salaryMax: 30000, salaryUnit: hour, salaryNegotiable: false, ward: "Phường Xuân Hòa", province: "TP. Hồ Chí Minh", scheduleSummary: "Tối T2, T4, T7", employerName: "Cà Phê Sáng", employerSlug: ca-phe-sang-1, employerVerifiedAt: "2026-11-01T00:00:00.000Z", deadline: "2026-12-01", status: open }], total: 128, page: 1, pageSize: 12 } }
 *
 * /jobs/count-without:
 *   get:
 *     tags: [Public]
 *     summary: Số việc nếu bỏ một bộ lọc (gợi ý khi không có kết quả)
 *     parameters:
 *       - { in: query, name: filter, required: true, schema: { type: string, enum: [q, area, ward, industries, salary, slots, skills, verified, deadline] } }
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { filter: salary, total: 12 } } } } }
 *
 * /jobs/{id}:
 *   get:
 *     tags: [Public]
 *     summary: Chi tiết việc làm (id hoặc slug-id)
 *     parameters: [{ in: path, name: id, required: true, schema: { type: string, example: phuc-vu-quan-ca-phe-1024 } }]
 *     responses:
 *       200: { description: "{ job, employer }" }
 *       404: { description: Không tồn tại / chưa từng công khai }
 *       410:
 *         description: Tin không còn nhận hồ sơ
 *         content: { application/json: { example: { success: false, code: JOB_GONE, message: "Tin không còn nhận hồ sơ", reason: expired, title: "Phục vụ quán cà phê", id: 1024, slug: phuc-vu-quan-ca-phe } } }
 *
 * /jobs/{id}/similar:
 *   get:
 *     tags: [Public]
 *     summary: Việc làm tương tự (cùng ngành và khu vực) — dùng được cả khi tin đã hết hạn
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *       - { in: query, name: limit, schema: { type: integer, default: 4 } }
 *     responses: { 200: { description: "[jobCard]" } }
 *
 * /employers/{slug}:
 *   get:
 *     tags: [Public]
 *     summary: Trang nhà tuyển dụng (slug dạng ten-don-vi-12)
 *     parameters: [{ in: path, name: slug, required: true, schema: { type: string } }]
 *     responses:
 *       200: { description: "{ employer, verifiedInfo: { legalName, taxCode (đã che), registeredAddress, verifiedAt } | null }" }
 *       404: { description: NOT_FOUND }
 *
 * /employers/{slug}/jobs:
 *   get:
 *     tags: [Public]
 *     summary: Tin đang tuyển của nhà tuyển dụng
 *     parameters:
 *       - { in: path, name: slug, required: true, schema: { type: string } }
 *       - { in: query, name: page, schema: { type: integer } }
 *     responses: { 200: { description: "{ items, total, page, pageSize }" } }
 *
 * /home:
 *   get:
 *     tags: [Public]
 *     summary: Dữ liệu trang chủ
 *     responses:
 *       200: { description: "{ featured: [jobCard], latest: [jobCard], verifiedEmployers: [{ id, slug, name, logoUrl, verifiedAt, jobCount }], stats: { openJobs, verifiedEmployers } }" }
 */
const router = Router();

router.get('/jobs', optionalAuthenticate, controller.search);
router.get('/jobs/count-without', controller.countWithout);
router.get('/jobs/:id/similar', optionalAuthenticate, controller.similar);
router.get('/jobs/:id', controller.detail);
router.get('/employers/:slug/jobs', optionalAuthenticate, controller.employerJobs);
router.get('/employers/:slug', controller.employerPage);
router.get('/home', optionalAuthenticate, controller.home);

export default router;
