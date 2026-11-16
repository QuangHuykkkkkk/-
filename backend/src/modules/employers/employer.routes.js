import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import * as employerController from './employer.controller.js';

/**
 * Prefix: /api/v1/employer — nhà tuyển dụng đang đăng nhập (Đợt 1 — Bước 2).
 * (Tin tuyển dụng của NTD: /employer/jobs — xem modules/jobs/employerJob.routes.js)
 *
 * @openapi
 * /employer/profile:
 *   get:
 *     tags: [Employer]
 *     summary: Hồ sơ đơn vị (kèm verifiedInfo nếu đã xác minh)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { id: 1, slug: ca-phe-sang-1, version: 3, logo: null, displayName: "Cà Phê Sáng", employerType: household, industryId: 2, description: "", website: "", location: { provinceId: 1, districtId: 2, wardId: 3 }, addressLine: "12 Lê Lợi", contactEmail: "ntd@demo.vn", contactPhone: "0901234567", representativeName: "Trần Thu Hà", representativeTitle: "Chủ quán", verificationStatus: verified, verifiedAt: "2026-11-10T02:00:00.000Z", verifiedInfo: { legalName: "Hộ kinh doanh Cà Phê Sáng", taxCode: "8012345678", registeredAddress: "12 Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh" } } }
 *   put:
 *     tags: [Employer]
 *     summary: Lưu hồ sơ đơn vị (kèm version)
 *     description: "employerType: company | household | individual. logo: { id } của tệp purpose=logo hoặc null. Đổi địa chỉ → các tin bật 'Dùng địa chỉ đơn vị' được cập nhật theo."
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { version: 3, displayName: "Cà Phê Sáng", employerType: household, industryId: 2, location: { provinceId: 1, districtId: 2, wardId: 3 }, addressLine: "12 Lê Lợi", contactPhone: "0901234567" } } } }
 *     responses:
 *       200: { description: Hồ sơ sau khi lưu }
 *       409: { description: "VERSION_CONFLICT { currentVersion }" }
 *       422: { description: "VALIDATION_ERROR { fields }" }
 *
 * /employer/overview:
 *   get:
 *     tags: [Employer]
 *     summary: Số liệu trang Tổng quan NTD
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             example: { success: true, data: { verificationStatus: not_submitted, profileComplete: false, firstJobPosted: false, jobCounts: { open: 0, pending_review: 0, changes_requested: 0 } } }
 *
 * /employer/verification:
 *   get:
 *     tags: [Employer]
 *     summary: Trạng thái xác minh, lần gửi hiện tại, lịch sử, nháp, giấy tờ bắt buộc theo loại hình
 *     description: "status: not_submitted | pending | needs_more_info | verified | rejected"
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: "{ status, current, history, draft, requirements, config: { slaText }, verifiedAt, verifiedInfo }" }
 *
 * /employer/verification/draft:
 *   put:
 *     tags: [Employer]
 *     summary: Lưu nháp wizard xác minh (số CCCD chỉ giữ 4 số cuối)
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { step: 2, data: { employerType: company, legalName: "Công ty TNHH ABC" } } } } }
 *     responses:
 *       200: { description: "{ step, data, savedAt }" }
 *       409: { description: ALREADY_PENDING }
 *
 * /employer/verification/submit:
 *   post:
 *     tags: [Employer]
 *     summary: Gửi xác minh
 *     description: "data.documents: { <key>: { id } } — key theo loại hình (company: business_license, representative_id; household: household_certificate, representative_id; individual: id_front, id_back)."
 *     security: [{ bearerAuth: [] }]
 *     requestBody: { content: { application/json: { example: { data: { employerType: company, legalName: "Công ty TNHH ABC", taxCode: "0312345678", registeredLocation: { provinceId: 1, districtId: 2, wardId: 3 }, addressLine: "12 Lê Lợi", representativeName: "Nguyễn Văn A", representativeTitle: "Giám đốc", idNumber: "079123456789", documents: { business_license: { id: 10 }, representative_id: { id: 11 } } } } } } }
 *     responses:
 *       200: { description: "{ status: pending, current }" }
 *       409: { description: ALREADY_PENDING }
 *       422: { description: "VALIDATION_ERROR { fields, missingDocuments }" }
 */
const router = Router();
router.use(authenticate, authorize('employer'));

router.get('/profile', employerController.getProfile);
router.put('/profile', employerController.updateProfile);
router.get('/overview', employerController.getOverview);
router.get('/verification', employerController.getVerification);
router.put('/verification/draft', employerController.saveDraft);
router.post('/verification/submit', employerController.submitVerification);

export default router;
