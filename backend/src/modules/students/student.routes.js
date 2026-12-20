import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as controller from './student.controller.js';

/**
 * Prefix: /api/v1/student — sinh viên đang đăng nhập (Đợt 2 — Bước 1, 4).
 * (Đơn ứng tuyển của sinh viên: /student/applications — xem modules/applications/application.routes.js)
 *
 * Mọi API sửa hồ sơ trả về toàn bộ hồ sơ như GET /student/profile (kèm completeness, version mới) để
 * frontend cập nhật thẻ "Mức hoàn thiện" ngay. API tạo mới có thêm `created`.
 *
 * @openapi
 * /student/profile:
 *   get:
 *     tags: [Student - Profile]
 *     summary: Hồ sơ sinh viên đầy đủ + mức hoàn thiện
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { profile: { id: 3, version: 4, fullName: "Nguyễn Minh Anh", dateOfBirth: "2005-03-14", phone: "0912345678", loginEmail: "sv@example.com", contactEmail: "sv@example.com", onlineProfileUrl: "", avatar: null, schoolName: "Trường Đại học Kinh tế TP. Hồ Chí Minh", major: "Marketing", bio: "", contactSharePolicy: on_interview }, skills: [{ skillId: 2, name: "Giao tiếp", level: 4 }], experiences: [], cvs: [{ id: 1, title: "CV phục vụ", fileId: 20, fileName: "cv.pdf", sizeBytes: 81234, isDefault: true, createdAt: "2026-11-10T02:00:00.000Z", archivedAt: null }], archivedCvs: [], preferredLocations: [{ id: 5, name: "Phường Xuân Hòa", provinceId: 1, provinceName: "TP. Hồ Chí Minh" }], preferredIndustries: [{ id: 2, name: "Phục vụ" }], availability: { slots: [{ dayOfWeek: 1, start: "18:00", end: "22:00" }], updatedAt: "2026-11-01T00:00:00.000Z", summary: { totalMinutes: 240, totalHours: 4, days: 1 }, isStale: false }, completeness: { pct: 70, missing: [{ key: bio, section: bio, label: "Viết vài dòng giới thiệu", benefit: "giúp nhà tuyển dụng hiểu bạn nhanh hơn" }] }, isNew: false, config: { maxSkills: 20, maxActiveCvs: 5, maxPreferredLocations: 5, maxPreferredIndustries: 5, bioMax: 1000 } } }
 *
 * /student/profile/basic:
 *   patch:
 *     tags: [Student - Profile]
 *     summary: Thông tin cơ bản (kèm version)
 *     description: "phone: 10 số bắt đầu bằng 0, không trùng tài khoản khác. contactEmail trống = email đăng nhập. avatarFileId: tệp purpose=avatar (POST /files) hoặc null."
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { fullName: "Nguyễn Minh Anh", dateOfBirth: "2005-03-14", phone: "0912345678", contactEmail: "", onlineProfileUrl: "https://linkedin.com/in/minhanh", avatarFileId: null, version: 4 } } } }
 *     responses:
 *       200: { description: Hồ sơ sau khi lưu }
 *       409: { description: "VERSION_CONFLICT { currentVersion }" }
 *       422: { description: "VALIDATION_ERROR { fields }" }
 *
 * /student/profile/education:
 *   patch:
 *     tags: [Student - Profile]
 *     summary: Học vấn (kèm version)
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { schoolName: "Trường Đại học Kinh tế TP. Hồ Chí Minh", major: "Marketing", version: 5 } } } }
 *     responses: { 200: { description: Hồ sơ sau khi lưu }, 409: { description: VERSION_CONFLICT } }
 *
 * /student/profile/bio:
 *   patch:
 *     tags: [Student - Profile]
 *     summary: Giới thiệu bản thân (tối đa 1.000 ký tự, kèm version)
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { bio: "Mình là sinh viên năm 2 ngành Marketing, có thể làm buổi tối.", version: 6 } } } }
 *     responses: { 200: { description: Hồ sơ sau khi lưu }, 409: { description: VERSION_CONFLICT } }
 *
 * /student/profile/skills:
 *   put:
 *     tags: [Student - Profile]
 *     summary: Thay danh sách kỹ năng (tối đa 20; level 1–5 hoặc null)
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { skills: [{ skillId: 2, level: 4 }, { skillId: 7, level: null }] } } } }
 *     responses: { 200: { description: Hồ sơ sau khi lưu }, 422: { description: "VALIDATION_ERROR { fields.skills, invalidSkillIds? }" } }
 *
 * /student/experiences:
 *   post:
 *     tags: [Student - Profile]
 *     summary: Thêm kinh nghiệm / hoạt động
 *     description: "Tháng dạng YYYY-MM. isCurrent = true → không cần endMonth."
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { role: "Phục vụ", organization: "Highlands Coffee", startMonth: "2025-06", endMonth: null, isCurrent: true, description: "Phục vụ ca tối" } } } }
 *     responses: { 201: { description: "Hồ sơ + created" }, 422: { description: "VALIDATION_ERROR / MAX_EXPERIENCES" } }
 *
 * /student/experiences/{id}:
 *   put:
 *     tags: [Student - Profile]
 *     summary: Sửa kinh nghiệm
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: Hồ sơ sau khi lưu }, 404: { description: NOT_FOUND } }
 *   delete:
 *     tags: [Student - Profile]
 *     summary: Xoá kinh nghiệm
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: Hồ sơ sau khi xoá } }
 *
 * /student/cvs:
 *   post:
 *     tags: [Student - Profile]
 *     summary: Thêm CV (tệp tải trước bằng POST /files, purpose = cv, chỉ PDF ≤ 10 MB)
 *     description: "Tối đa 5 CV đang dùng. CV đầu tiên tự thành mặc định. title trống → lấy tên tệp."
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { fileId: 20, title: "CV phục vụ" } } } }
 *     responses: { 201: { description: "Hồ sơ + created (CV vừa thêm)" }, 422: { description: "MAX_CVS { max } / VALIDATION_ERROR { fields.fileId }" } }
 *
 * /student/cvs/{id}:
 *   patch:
 *     tags: [Student - Profile]
 *     summary: Đổi tên / đặt làm mặc định (isDefault chỉ nhận true)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody: { content: { application/json: { example: { title: "CV pha chế", isDefault: true } } } }
 *     responses: { 200: { description: Hồ sơ sau khi lưu } }
 *
 * /student/cvs/{id}/archive:
 *   post:
 *     tags: [Student - Profile]
 *     summary: Lưu trữ CV (không có xoá — đơn đã gửi vẫn giữ CV này). Lưu trữ CV mặc định → CV mới nhất còn lại thành mặc định.
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: Hồ sơ sau khi lưu } }
 *
 * /student/cvs/{id}/restore:
 *   post:
 *     tags: [Student - Profile]
 *     summary: Khôi phục CV đã lưu trữ
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses: { 200: { description: Hồ sơ sau khi lưu }, 422: { description: MAX_CVS } }
 *
 * /student/preferences:
 *   put:
 *     tags: [Student - Profile]
 *     summary: Khu vực (id phường/xã) và ngành mong muốn — mỗi loại tối đa 5
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { locationIds: [5, 6], industryIds: [2, 3] } } } }
 *     responses: { 200: { description: Hồ sơ sau khi lưu } }
 *
 * /student/privacy:
 *   get:
 *     tags: [Student - Profile]
 *     summary: Cài đặt quyền riêng tư
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { contactSharePolicy: on_interview, isDiscoverable: true, changeNotice: "Các NTD đã nhận đơn của bạn trước đó có thể đã thấy liên hệ. Thay đổi áp dụng cho đơn mới và đơn chưa được NTD mở." } } } } }
 *   patch:
 *     tags: [Student - Profile]
 *     summary: Đổi cài đặt quyền riêng tư (gửi một hoặc cả hai trường)
 *     description: "contactSharePolicy áp dụng cho đơn mới và đơn NTD chưa mở. isDiscoverable=false → không hiện điểm phù hợp ở mọi nơi. Trả về hồ sơ đầy đủ kèm các trường quyền riêng tư."
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { contactSharePolicy: on_interview, isDiscoverable: false } } } }
 *     responses: { 200: { description: Hồ sơ + quyền riêng tư sau khi lưu }, 422: { description: VALIDATION_ERROR } }
 *
 * /student/profile-views:
 *   get:
 *     tags: [Student - Profile]
 *     summary: Ai xem hồ sơ của tôi (NTD mở hồ sơ hoặc CV)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: query, name: page, schema: { type: integer } }]
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { items: [{ id: 3, employer: { name: "Trà Sữa Mây", slug: tra-sua-may-4 }, job: { title: "Phục vụ ca tối" }, applicationId: 15, viewedAt: "2026-11-30T01:45:00.000Z", what: cv }], total: 1, page: 1, pageSize: 20 } } } } }
 *
 * /student/availability:
 *   get:
 *     tags: [Student - Profile]
 *     summary: Lịch rảnh trong tuần
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { slots: [{ dayOfWeek: 1, start: "18:00", end: "22:00" }], updatedAt: "2026-11-01T00:00:00.000Z", summary: { totalMinutes: 240, totalHours: 4, days: 1 }, isStale: false, completeness: { pct: 70, missing: [] } } }
 *   put:
 *     tags: [Student - Profile]
 *     summary: Lưu cả lịch rảnh một lần
 *     description: "dayOfWeek 1 = Thứ Hai … 7 = Chủ nhật; giờ HH:mm, kết thúc '23:59' = hết ngày. Ca qua đêm tách thành 2 khung. Khung chồng nhau → 422 OVERLAP."
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { slots: [{ dayOfWeek: 5, start: "22:00", end: "23:59" }, { dayOfWeek: 6, start: "00:00", end: "02:00" }] } } } }
 *     responses:
 *       200: { description: "{ slots, updatedAt, summary, isStale, completeness }" }
 *       422:
 *         description: Khung chồng nhau
 *         content: { application/json: { example: { success: false, code: OVERLAP, message: "Có khung giờ chồng nhau, vui lòng gộp lại", slots: [[{ dayOfWeek: 1, start: "18:00", end: "21:00" }, { dayOfWeek: 1, start: "20:00", end: "22:00" }]] } } }
 *
 * /student/overview:
 *   get:
 *     tags: [Student - Profile]
 *     summary: Số liệu menu khu sinh viên (badge Đơn ứng tuyển)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { content: { application/json: { example: { success: true, data: { unseenApplications: 2, needsActionApplications: 1, activeApplications: 4, savedJobs: 12, completenessPct: 70 } } } } }
 *
 * /student/saved-jobs/ids:
 *   get:
 *     tags: [Student - Saved jobs]
 *     summary: Id các tin đã lưu (cache trong SavedJobsContext)
 *     security: [{ bearerAuth: [] }]
 *     responses: { 200: { content: { application/json: { example: { success: true, data: [1024, 1031] } } } } }
 *
 * /student/saved-jobs:
 *   get:
 *     tags: [Student - Saved jobs]
 *     summary: Việc đã lưu
 *     description: "jobState: open | closed | expired | hidden | paused. Tin bị ẩn chỉ có id, title, employerName (hidden = true). expiringCount: tin còn nhận hồ sơ, hạn ≤ 3 ngày."
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: q, schema: { type: string } }
 *       - { in: query, name: filter, schema: { type: string, enum: [all, open, expiring, closed] } }
 *       - { in: query, name: sort, schema: { type: string, enum: [saved, deadline] } }
 *       - { in: query, name: page, schema: { type: integer } }
 *       - { in: query, name: pageSize, schema: { type: integer, default: 12 } }
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { items: [{ savedAt: "2026-11-16T02:00:00.000Z", jobState: open, daysLeft: 2, applied: false, applicationId: null, applicationStatus: null, job: { id: 1024, slug: phuc-vu-quan-ca-phe, title: "Phục vụ quán cà phê", saved: true, applied: false } }], total: 12, totalAll: 12, expiringCount: 3, closedCount: 2, page: 1, pageSize: 12, filter: all, sort: saved } }
 *
 * /student/saved-jobs/{jobId}:
 *   put:
 *     tags: [Student - Saved jobs]
 *     summary: Lưu tin (gọi lại không lỗi)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: jobId, required: true, schema: { type: integer } }]
 *     responses: { 204: { description: Đã lưu }, 404: { description: Tin không tồn tại / bị ẩn }, 422: { description: MAX_SAVED } }
 *   delete:
 *     tags: [Student - Saved jobs]
 *     summary: Bỏ lưu (gọi lại không lỗi — dùng cho "Hoàn tác" thì gọi PUT lại)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: jobId, required: true, schema: { type: integer } }]
 *     responses: { 204: { description: Đã bỏ lưu } }
 *
 * /student/saved-jobs/bulk-delete:
 *   post:
 *     tags: [Student - Saved jobs]
 *     summary: Bỏ lưu nhiều tin, hoặc { filter = closed } để bỏ lưu mọi tin đã đóng / hết hạn
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { jobIds: [1024, 1031] } } } }
 *     responses: { 200: { content: { application/json: { example: { success: true, data: { removed: 2, jobIds: [1024, 1031] } } } } } }
 */
const router = Router();
router.use(authenticate, authorize('student'));

router.get('/profile', controller.getProfile);
router.patch('/profile/basic', controller.updateBasic);
router.patch('/profile/education', controller.updateEducation);
router.patch('/profile/bio', controller.updateBio);
router.put('/profile/skills', controller.replaceSkills);

router.post('/experiences', controller.createExperience);
router.put('/experiences/:id', controller.updateExperience);
router.delete('/experiences/:id', controller.deleteExperience);

router.post('/cvs', controller.createCv);
router.patch('/cvs/:id', controller.updateCv);
router.post('/cvs/:id/archive', controller.archiveCv);
router.post('/cvs/:id/restore', controller.restoreCv);

router.put('/preferences', controller.updatePreferences);
router.get('/privacy', controller.getPrivacy);
router.patch('/privacy', controller.updatePrivacy);
router.get('/profile-views', controller.listProfileViews);

router.get('/availability', controller.getAvailability);
router.put('/availability', controller.replaceAvailability);

router.get('/overview', controller.overview);

router.get('/saved-jobs/ids', controller.savedJobIds);
router.get('/saved-jobs', controller.savedJobs);
router.post('/saved-jobs/bulk-delete', controller.bulkUnsave);
router.put('/saved-jobs/:jobId', controller.saveJob);
router.delete('/saved-jobs/:jobId', controller.unsaveJob);

export default router;
