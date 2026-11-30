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
        { name: 'Files', description: 'Tải tệp lên, link xem tài liệu riêng tư (Đợt 1)' },
        { name: 'Catalog', description: 'Danh mục: ngành, kỹ năng, khu vực, loại hình, giấy tờ, lý do báo cáo (Đợt 1 — Bước 1)' },
        { name: 'Employer', description: 'Hồ sơ đơn vị, tổng quan, xác minh NTD (Đợt 1 — Bước 2)' },
        { name: 'Admin - Verification', description: 'Admin duyệt xác minh NTD (Đợt 1 — Bước 2.4)' },
        { name: 'Employer - Jobs', description: 'Tạo / sửa / quản lý tin tuyển dụng (Đợt 1 — Bước 3)' },
        { name: 'Admin - Moderation', description: 'Admin kiểm duyệt tin (Đợt 1 — Bước 3.4)' },
        { name: 'Public', description: 'Tìm việc, chi tiết việc làm, trang NTD, trang chủ (Đợt 1 — Bước 4)' },
        { name: 'Student - Profile', description: 'Hồ sơ, CV, kinh nghiệm, khu vực / ngành mong muốn, quyền riêng tư, lịch rảnh (Đợt 2 — Bước 1)' },
        { name: 'Student - Applications', description: 'Ứng tuyển, đơn ứng tuyển, chi tiết đơn, rút hồ sơ (Đợt 2 — Bước 2, 3)' },
        { name: 'Student - Saved jobs', description: 'Việc đã lưu (Đợt 2 — Bước 4)' },
        { name: 'Employer - Applicants', description: 'Ứng viên theo tin, chi tiết ứng viên, xem xét / từ chối (Đợt 3 — Bước 1)' },
        { name: 'Interviews', description: 'Lịch phỏng vấn NTD ↔ SV, đổi giờ, kết quả (Đợt 3 — Bước 2)' },
        { name: 'Offers', description: 'Đề nghị nhận việc có phiên bản, chấp nhận → Đã tuyển (Đợt 3 — Bước 3)' },
        { name: 'Notifications', description: 'Trung tâm thông báo, cài đặt email, xem trước mẫu email (Đợt 3 — Bước 4)' },
        { name: 'Dashboard', description: 'Trang của tôi (SV), Tổng quan NTD — khối Cần xử lý (Đợt 3 — Bước 5)' },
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
              employerProfileId: { type: 'integer', nullable: true, description: 'NTD: id hồ sơ đơn vị; vai trò khác: null' },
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
