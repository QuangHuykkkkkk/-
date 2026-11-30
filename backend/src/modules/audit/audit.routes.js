import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import { sendCsv } from '../../utils/csv.js';
import { todayIso } from '../../utils/date.js';
import { ok } from '../../utils/http.js';
import * as service from './audit.service.js';

/**
 * Nhật ký hoạt động (Đợt 4 — Bước 2.4). Prefix /api/v1/admin/audit-logs. CHỈ ĐỌC: không có API sửa / xoá.
 *
 * @openapi
 * /admin/audit-logs:
 *   get:
 *     tags: [Admin - Audit]
 *     summary: Nhật ký hoạt động (phân trang con trỏ)
 *     description: "Mặc định 7 ngày gần nhất (trừ khi có entityId hoặc userId). cursor lấy từ nextCursor / prevCursor. IP được che, trình duyệt rút gọn."
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: from, schema: { type: string, format: date } }
 *       - { in: query, name: to, schema: { type: string, format: date } }
 *       - { in: query, name: actorId, schema: { type: integer } }
 *       - { in: query, name: actor, schema: { type: string, enum: [system] } }
 *       - { in: query, name: role, schema: { type: string, enum: [admin, employer, student, system] } }
 *       - { in: query, name: group, schema: { type: string, enum: [jobs, applications, interviews, offers, verifications, reports, accounts] } }
 *       - { in: query, name: entityType, schema: { type: string, enum: [job_post, application, interview, offer, verification, report, user] } }
 *       - { in: query, name: entityId, schema: { type: integer } }
 *       - { in: query, name: userId, description: Hoạt động của người này hoặc tác động lên tài khoản này, schema: { type: integer } }
 *       - { in: query, name: cursor, schema: { type: string } }
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { items: [{ id: 90, occurredAt: "2026-11-30T01:45:00.000Z", actor: { id: 1, name: "Quản trị viên", role: admin }, action: job_post.approved, actionLabel: "Duyệt tin", entity: { type: job_post, id: 12, label: "Phục vụ ca tối", url: /admin/kiem-duyet-tin/12 }, summary: "Trạng thái: Chờ duyệt → Đang tuyển", changes: [{ field: status, label: "Trạng thái", before: "Chờ duyệt", after: "Đang tuyển" }], metadata: {}, ip: "113.161.*.*", userAgent: "Chrome trên Windows" }], nextCursor: n41, prevCursor: null } } } } }
 *
 * /admin/audit-logs/export.csv:
 *   get:
 *     tags: [Admin - Audit]
 *     summary: Xuất CSV theo bộ lọc (tối đa 10.000 dòng)
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { description: text/csv }, 422: { description: "TOO_MANY_ROWS { total, max }" } }
 */
const router = Router();
router.use(authenticate, authorize('admin'));

router.get('/', async (req, res) => ok(res, await service.list(req.query)));
router.get('/export.csv', async (req, res) => sendCsv(res, `nhat-ky-${todayIso()}.csv`, await service.exportCsv(req.query)));

export default router;
