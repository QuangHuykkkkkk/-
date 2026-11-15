import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
import { uploadImages } from '../../middlewares/upload.middleware.js';
import validate from '../../middlewares/validate.middleware.js';
import * as employerController from './employer.controller.js';
import { checkImageValidation, faceCheckValidation, profileValidation, submitValidation } from './employer.validation.js';

/**
 * Prefix: /api/v1/employers — chỉ nhà tuyển dụng đã đăng nhập.
 *
 * @openapi
 * /employers/me/profile:
 *   get:
 *     tags: [Employer]
 *     summary: Hồ sơ đơn vị của tôi (null nếu chưa tạo)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Thành công }
 *   put:
 *     tags: [Employer]
 *     summary: Tạo / cập nhật hồ sơ đơn vị
 *     description: |
 *       Đang chờ duyệt → không sửa được tên, loại hình, mã số thuế (409 VERIFICATION_PENDING).
 *       Đã xác minh mà sửa các trường đó → mất xác minh (`verificationReset: true`).
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [companyName, employerType, contactName, contactPhone, address]
 *             properties:
 *               companyName: { type: string, example: Công ty TNHH Cà Phê Sáng }
 *               employerType: { type: string, enum: [company, store], description: "Chỉ đơn vị có giấy phép kinh doanh" }
 *               taxCode: { type: string, example: "0101248141", description: "Bắt buộc. 10 số, 10 số-3 số, hoặc 12 số (hộ KD = số CCCD chủ hộ)" }
 *               contactName: { type: string, example: Nguyễn Văn A }
 *               contactPhone: { type: string, example: "0912345678" }
 *               contactEmail: { type: string, example: tuyendung@caphesang.vn }
 *               website: { type: string, example: https://caphesang.vn }
 *               address: { type: string, example: 12 Lê Lợi, Quận 1, TP.HCM }
 *               companySize: { type: string, example: 10-50 }
 *               description: { type: string }
 *     responses:
 *       200: { description: Đã lưu }
 *       400: { $ref: '#/components/responses/ValidationError' }
 *       409: { description: "TAX_CODE_TAKEN | VERIFICATION_PENDING" }
 *
 * /employers/me/verification:
 *   get:
 *     tags: [Employer]
 *     summary: Trạng thái xác minh + lần gửi gần nhất
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Thành công }
 *   post:
 *     tags: [Employer]
 *     summary: Gửi hồ sơ xác minh (multipart/form-data)
 *     description: |
 *       Hệ thống tự kiểm tra: chất lượng ảnh, mã số thuế (định dạng + tra cứu + đối chiếu tên),
 *       mã số thuế trên giấy phép (OCR), QR trên CCCD, quét khuôn mặt đúng động tác, khuôn mặt khớp CCCD.
 *       Lỗi chặn → 422 VERIFICATION_CHECK_FAILED kèm `issues`. Đạt → chờ admin duyệt.
 *       Bắt buộc CẢ giấy phép kinh doanh (businessLicense) VÀ CCCD hai mặt (idFront, idBack) + đã xác thực khuôn mặt (face-check). workplacePhoto tuỳ chọn.
 *       `selfies` và `idFront` phải đúng là các ảnh đã gửi ở face-check. Các trường CCCD: dob, gender (Nam|Nữ), hometown, residence, issuedAt, issuedBy, expiresAt.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [representativeName, idNumber, consent, livenessToken, idFront, idBack, selfies]
 *             properties:
 *               representativeName: { type: string }
 *               idNumber: { type: string, example: "001099012345" }
 *               dob: { type: string, format: date }
 *               consent: { type: string, enum: ["true"] }
 *               livenessToken: { type: string }
 *               note: { type: string }
 *               businessLicense: { type: string, format: binary }
 *               idFront: { type: string, format: binary }
 *               idBack: { type: string, format: binary }
 *               workplacePhoto: { type: string, format: binary }
 *               selfies: { type: array, items: { type: string, format: binary } }
 *     responses:
 *       201: { description: Đã gửi, chờ duyệt }
 *       409: { description: "PROFILE_REQUIRED | VERIFICATION_PENDING | ALREADY_VERIFIED" }
 *       422:
 *         description: Không đạt kiểm tra tự động
 *         content:
 *           application/json:
 *             example: { success: false, code: VERIFICATION_CHECK_FAILED, message: "Khuôn mặt không khớp với ảnh trên CCCD", issues: [{ key: face_match, message: "Khuôn mặt không khớp với ảnh trên CCCD" }] }
 *
 * /employers/me/verification/liveness:
 *   post:
 *     tags: [Employer]
 *     summary: Bắt đầu phiên quét khuôn mặt
 *     description: Trả thứ tự động tác ngẫu nhiên (front/left/right), hết hạn sau 3 phút, dùng một lần. Tối đa 15 phiên/ngày.
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201:
 *         description: Thành công
 *         content:
 *           application/json:
 *             example: { success: true, message: Bắt đầu phiên quét khuôn mặt, data: { token: "a1b2…", steps: [left, front, right], expiresAt: "2026-11-10T09:03:00.000Z" } }
 *       429: { description: Quá số lần cho phép }
 *
 * /employers/me/verification/face-check:
 *   post:
 *     tags: [Employer]
 *     summary: Xác thực khuôn mặt ngay sau khi quét (người thật + khớp ảnh CCCD)
 *     description: |
 *       Gửi CCCD mặt trước + 3 ảnh quét đúng thứ tự `steps` của phiên.
 *       Đạt → `{ status: match|review, similarity }`, phiên được giữ 15 phút để gửi hồ sơ (phải gửi đúng các ảnh này).
 *       Không đạt → 422 FACE_CHECK_FAILED, phiên bị huỷ, phải quét lại.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [livenessToken, idFront, selfies]
 *             properties:
 *               livenessToken: { type: string }
 *               idFront: { type: string, format: binary }
 *               selfies: { type: array, items: { type: string, format: binary } }
 *     responses:
 *       200: { description: "{ status, similarity, expiresAt }" }
 *       422: { description: FACE_CHECK_FAILED }
 *
 * /employers/me/verification/check-image:
 *   post:
 *     tags: [Employer]
 *     summary: Kiểm tra nhanh một ảnh (không lưu)
 *     description: Chất lượng ảnh; giấy phép → đọc mã số thuế; CCCD mặt trước → có ảnh chân dung + đọc QR.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [kind, file]
 *             properties:
 *               kind: { type: string, enum: [businessLicense, idFront, idBack, workplacePhoto] }
 *               file: { type: string, format: binary }
 *     responses:
 *       200: { description: "{ ok, issues, warnings, metrics, extracted }" }
 */
const router = Router();

router.use(authenticate, authorize('employer'));

router.get('/me/profile', employerController.getProfile);
router.put('/me/profile', validate(profileValidation), employerController.updateProfile);

router.get('/me/verification', employerController.getVerification);
router.post('/me/verification/liveness', employerController.startLiveness);
router.post(
  '/me/verification/check-image',
  uploadImages([{ name: 'file', maxCount: 1 }]),
  validate(checkImageValidation),
  employerController.checkImage,
);
router.post(
  '/me/verification/face-check',
  uploadImages([
    { name: 'idFront', maxCount: 1 },
    { name: 'selfies', maxCount: 3 },
  ]),
  validate(faceCheckValidation),
  employerController.faceCheck,
);
router.post(
  '/me/verification',
  uploadImages([
    { name: 'businessLicense', maxCount: 1 },
    { name: 'idFront', maxCount: 1 },
    { name: 'idBack', maxCount: 1 },
    { name: 'workplacePhoto', maxCount: 1 },
    { name: 'selfies', maxCount: 3 },
  ]),
  validate(submitValidation),
  employerController.submitVerification,
);

export default router;
