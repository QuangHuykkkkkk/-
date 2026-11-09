import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import validate from '../../middlewares/validate.middleware.js';
import * as authController from './auth.controller.js';
import {
  emailOnlyValidation,
  loginValidation,
  registerValidation,
  resetPasswordValidation,
  verifyEmailValidation,
} from './auth.validation.js';

/**
 * Prefix: /api/v1/auth — khớp đặc tả API mục B3 (prompt UI Đợt 0).
 * Tài liệu Swagger bên dưới hiển thị tại /api-docs.
 *
 * @openapi
 * /auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Đăng ký tài khoản (sinh viên / nhà tuyển dụng)
 *     description: Tạo tài khoản trạng thái `unverified` và gửi mã OTP 6 số tới email.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password, role]
 *             properties:
 *               email: { type: string, example: ban@gmail.com }
 *               password: { type: string, example: MatKhau123, description: "≥ 8 ký tự, có cả chữ và số" }
 *               role: { type: string, enum: [student, employer] }
 *     responses:
 *       201:
 *         description: Đăng ký thành công
 *         content:
 *           application/json:
 *             example: { success: true, message: "Đăng ký thành công. Vui lòng kiểm tra email để lấy mã xác thực.", data: { userId: 12 } }
 *       400: { $ref: '#/components/responses/ValidationError' }
 *       409:
 *         description: Email đã được đăng ký
 *         content:
 *           application/json:
 *             example: { success: false, code: EMAIL_TAKEN, message: "Email này đã được đăng ký" }
 *
 * /auth/verify-email:
 *   post:
 *     tags: [Auth]
 *     summary: Xác thực email bằng mã OTP (đăng nhập luôn khi thành công)
 *     description: Thành công → trả access token và đặt cookie `refreshToken`. Sai 5 lần → khoá nhập 15 phút.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, otp]
 *             properties:
 *               email: { type: string, example: ban@gmail.com }
 *               otp: { type: string, example: "482913" }
 *     responses:
 *       200:
 *         description: Xác thực thành công
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/AuthResult' }
 *       400:
 *         description: Mã sai (OTP_INVALID) hoặc dữ liệu sai định dạng (VALIDATION_ERROR)
 *         content:
 *           application/json:
 *             example: { success: false, code: OTP_INVALID, message: "Mã không đúng, còn 3 lần thử.", attemptsLeft: 3 }
 *       409:
 *         description: Email đã được xác thực trước đó
 *         content:
 *           application/json:
 *             example: { success: false, code: ALREADY_VERIFIED, message: "Email đã được xác thực. Vui lòng đăng nhập." }
 *       410:
 *         description: Mã đã hết hạn
 *         content:
 *           application/json:
 *             example: { success: false, code: OTP_EXPIRED, message: "Mã đã hết hạn. Vui lòng gửi lại mã mới." }
 *       429:
 *         description: Nhập sai quá số lần cho phép
 *         content:
 *           application/json:
 *             example: { success: false, code: TOO_MANY_ATTEMPTS, message: "Bạn đã nhập sai quá nhiều lần.", retryAfterSeconds: 900 }
 *
 * /auth/resend-otp:
 *   post:
 *     tags: [Auth]
 *     summary: Gửi lại mã OTP
 *     description: Luôn trả 204 với email không tồn tại hoặc đã xác thực (không tiết lộ thông tin). Hai lần gửi cách nhau tối thiểu 60 giây.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, example: ban@gmail.com }
 *     responses:
 *       204: { $ref: '#/components/responses/NoContent' }
 *       400: { $ref: '#/components/responses/ValidationError' }
 *       429:
 *         description: Gửi lại quá sớm (RESEND_TOO_SOON) hoặc đang bị khoá nhập (TOO_MANY_ATTEMPTS)
 *         content:
 *           application/json:
 *             example: { success: false, code: RESEND_TOO_SOON, message: "Vui lòng chờ trước khi gửi lại mã.", retryAfterSeconds: 42 }
 *
 * /auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Đăng nhập
 *     description: Thành công → trả access token và đặt cookie `refreshToken` (`remember=true` → cookie lưu 30 ngày; không → cookie phiên).
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, example: ban@gmail.com }
 *               password: { type: string, example: MatKhau123 }
 *               remember: { type: boolean, default: false }
 *     responses:
 *       200:
 *         description: Đăng nhập thành công
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/AuthResult' }
 *       400: { $ref: '#/components/responses/ValidationError' }
 *       401:
 *         description: Sai email hoặc mật khẩu (thông báo chung, không chỉ rõ sai ô nào)
 *         content:
 *           application/json:
 *             example: { success: false, code: INVALID_CREDENTIALS, message: "Email hoặc mật khẩu không đúng" }
 *       403:
 *         description: Tài khoản bị khoá (ACCOUNT_LOCKED) hoặc chưa xác thực email (EMAIL_UNVERIFIED)
 *         content:
 *           application/json:
 *             examples:
 *               locked:
 *                 value: { success: false, code: ACCOUNT_LOCKED, message: "Tài khoản đã bị khoá", lockReason: "Vi phạm điều khoản sử dụng" }
 *               unverified:
 *                 value: { success: false, code: EMAIL_UNVERIFIED, message: "Email chưa được xác thực" }
 *
 * /auth/refresh:
 *   post:
 *     tags: [Auth]
 *     summary: Cấp access token mới từ cookie refreshToken
 *     description: Refresh token được xoay vòng — token cũ bị thu hồi, cookie mới được đặt lại.
 *     security: [{ refreshCookie: [] }]
 *     responses:
 *       200:
 *         description: Thành công
 *         content:
 *           application/json:
 *             example: { success: true, message: "Làm mới phiên đăng nhập thành công", data: { accessToken: "eyJhbGciOiJIUzI1NiIs…" } }
 *       401:
 *         description: Không có / sai / hết hạn / đã thu hồi refresh token
 *         content:
 *           application/json:
 *             example: { success: false, code: REFRESH_INVALID, message: "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại" }
 *       403:
 *         description: Tài khoản đã bị khoá
 *         content:
 *           application/json:
 *             example: { success: false, code: ACCOUNT_LOCKED, message: "Tài khoản đã bị khoá", lockReason: "Vi phạm điều khoản sử dụng" }
 *
 * /auth/logout:
 *   post:
 *     tags: [Auth]
 *     summary: Đăng xuất (thu hồi refresh token, xoá cookie)
 *     security: [{ refreshCookie: [] }]
 *     responses:
 *       204: { $ref: '#/components/responses/NoContent' }
 *
 * /auth/me:
 *   get:
 *     tags: [Auth]
 *     summary: Thông tin tài khoản đang đăng nhập
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: Lấy thông tin thành công }
 *                 data:
 *                   type: object
 *                   properties:
 *                     user: { $ref: '#/components/schemas/User' }
 *       401:
 *         description: Thiếu hoặc sai access token
 *         content:
 *           application/json:
 *             example: { success: false, code: UNAUTHORIZED, message: "Phiên đăng nhập đã hết hạn" }
 *
 * /auth/forgot-password:
 *   post:
 *     tags: [Auth]
 *     summary: Gửi email đặt lại mật khẩu
 *     description: Luôn trả 204 — không tiết lộ email có tồn tại hay không. Liên kết có hiệu lực 30 phút.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, example: ban@gmail.com }
 *     responses:
 *       204: { $ref: '#/components/responses/NoContent' }
 *       400: { $ref: '#/components/responses/ValidationError' }
 *
 * /auth/reset-password:
 *   post:
 *     tags: [Auth]
 *     summary: Đặt mật khẩu mới bằng token trong email
 *     description: Thành công → đăng xuất khỏi mọi thiết bị (thu hồi toàn bộ refresh token).
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, password]
 *             properties:
 *               token: { type: string, description: Giá trị ?token= trong liên kết email }
 *               password: { type: string, example: MatKhauMoi123 }
 *     responses:
 *       204: { $ref: '#/components/responses/NoContent' }
 *       400: { $ref: '#/components/responses/ValidationError' }
 *       410:
 *         description: Token hết hạn, đã dùng hoặc không tồn tại
 *         content:
 *           application/json:
 *             example: { success: false, code: TOKEN_EXPIRED, message: "Liên kết đặt lại mật khẩu đã hết hạn hoặc đã được sử dụng" }
 */
const router = Router();

router.post('/register', validate(registerValidation), authController.register);
router.post('/verify-email', validate(verifyEmailValidation), authController.verifyEmail);
router.post('/resend-otp', validate(emailOnlyValidation), authController.resendOtp);
router.post('/login', validate(loginValidation), authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.me);
router.post('/forgot-password', validate(emailOnlyValidation), authController.forgotPassword);
router.post('/reset-password', validate(resetPasswordValidation), authController.resetPassword);

export default router;
