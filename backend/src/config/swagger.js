import path from 'node:path';
import { fileURLToPath } from 'node:url';
import swaggerJsdoc from 'swagger-jsdoc';

/**
 * Tài liệu API (OpenAPI 3) sinh từ các comment @openapi trong src/modules/** /*.routes.js.
 * Xem tại: http://localhost:<PORT>/api-docs  —  JSON: /api-docs.json
 *
 * Thêm tài liệu cho module mới: viết block @openapi ngay trên các route trong file *.routes.js.
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const toPosix = (p) => p.replace(/\\/g, '/');

const errorBody = (code, message, extra = {}) => ({
  type: 'object',
  properties: {
    success: { type: 'boolean', example: false },
    code: { type: 'string', example: code },
    message: { type: 'string', example: message },
    ...extra,
  },
});

export const swaggerSpec = swaggerJsdoc({
    definition: {
      openapi: '3.0.3',
      info: {
        title: 'Student Part-time Job Platform API',
        version: '1.0.0',
        description: [
          'REST API của nền tảng kết nối việc làm bán thời gian dành cho sinh viên.',
          '',
          '**Định dạng response**',
          '- Thành công: `{ success: true, message, data }` — các API trả `204` không có body.',
          '- Lỗi: `{ success: false, code, message, ...chi tiết }`; lỗi dữ liệu đầu vào có thêm `errors: { field: message }`.',
          '',
          '**Xác thực**',
          '- Bấm **Authorize** và dán `accessToken` (lấy từ `/auth/login` hoặc `/auth/verify-email`).',
          '- Refresh token nằm trong cookie httpOnly `refreshToken` (Path `/api/v1/auth`); khi thử `/auth/refresh`, `/auth/logout` ngay trên trang này, trình duyệt tự gửi cookie.',
        ].join('\n'),
      },
      // Đường dẫn tương đối: dùng được với mọi host/cổng đang chạy server
      servers: [{ url: '/api/v1', description: 'Server hiện tại' }],
      tags: [
        { name: 'Auth', description: 'Đăng ký, xác thực email, đăng nhập, phiên, quên mật khẩu' },
        { name: 'Account', description: 'Tài khoản của tôi: thông tin liên hệ, đổi mật khẩu, đăng xuất thiết bị khác' },
        { name: 'Companies', description: 'Trang doanh nghiệp công khai (đã xác minh)' },
        { name: 'Employer', description: 'Hồ sơ đơn vị và xác minh danh tính nhà tuyển dụng (eKYC)' },
        { name: 'Admin - Verification', description: 'Admin duyệt hồ sơ xác minh nhà tuyển dụng' },
        { name: 'Jobs', description: 'Tìm việc công khai, danh mục' },
        { name: 'Employer - Jobs', description: 'Nhà tuyển dụng đăng và quản lý tin' },
        { name: 'Admin - Jobs', description: 'Admin kiểm duyệt tin tuyển dụng' },
        { name: 'Reports', description: 'Người dùng báo cáo vi phạm' },
        { name: 'Notifications', description: 'Thông báo trong hệ thống' },
        { name: 'Applications', description: 'Sinh viên ứng tuyển, xem / rút đơn' },
        { name: 'Student - Interviews', description: 'Sinh viên xác nhận / xin đổi lịch phỏng vấn' },
        { name: 'Student - Offers', description: 'Sinh viên trả lời đề nghị nhận việc' },
        { name: 'Employer - Dashboard', description: 'Tổng quan, thống kê tuyển dụng' },
        { name: 'Employer - Candidates', description: 'Quản lý ứng viên' },
        { name: 'Employer - Interviews', description: 'Lịch phỏng vấn' },
        { name: 'Employer - Offers', description: 'Đề nghị nhận việc' },
        { name: 'Admin - Dashboard', description: 'Số liệu tổng quan, thống kê' },
        { name: 'Admin - Users', description: 'Quản lý người dùng: khoá / mở khoá, đổi vai trò, tạo admin' },
        { name: 'Admin - Reports', description: 'Xử lý báo cáo vi phạm' },
        { name: 'Admin - Categories', description: 'Danh mục ngành nghề, kỹ năng, tỉnh / thành' },
        { name: 'Admin - Audit log', description: 'Nhật ký thao tác của quản trị viên' },
      ],
      components: {
        securitySchemes: {
          bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
          refreshCookie: { type: 'apiKey', in: 'cookie', name: 'refreshToken' },
        },
        schemas: {
          User: {
            type: 'object',
            properties: {
              id: { type: 'integer', example: 1 },
              email: { type: 'string', example: 'ban@gmail.com' },
              role: { type: 'string', enum: ['student', 'employer', 'admin'] },
              status: { type: 'string', enum: ['unverified', 'active', 'locked'] },
              emailVerifiedAt: { type: 'string', format: 'date-time', nullable: true },
              lockReason: { type: 'string', nullable: true },
              displayName: { type: 'string', example: 'ban' },
              unreadNotifications: { type: 'integer', example: 0 },
            },
          },
          AuthResult: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string', example: 'Đăng nhập thành công' },
              data: {
                type: 'object',
                properties: {
                  accessToken: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIs…' },
                  user: { $ref: '#/components/schemas/User' },
                },
              },
            },
          },
          Error: errorBody('ERROR_CODE', 'Thông báo lỗi'),
          ValidationError: errorBody('VALIDATION_ERROR', 'Vui lòng nhập email', {
            errors: {
              type: 'object',
              additionalProperties: { type: 'string' },
              example: { email: 'Vui lòng nhập email', password: 'Mật khẩu cần ít nhất 8 ký tự' },
            },
          }),
        },
        responses: {
          ValidationError: {
            description: 'Dữ liệu không hợp lệ',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ValidationError' } } },
          },
          NoContent: { description: 'Thành công, không có nội dung' },
        },
      },
    },
    apis: [toPosix(path.join(__dirname, '../modules/**/*.routes.js'))],
  });
