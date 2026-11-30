import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './config/swagger.js';
import path from 'node:path';
import { PUBLIC_DIR, UPLOAD_ROOT } from './config/uploads.js';
import { requestContext } from './services/requestContext.js';
import { errorHandler, notFound } from './middlewares/error.middleware.js';
import { applyRouter, studentApplicationRouter } from './modules/applications/application.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import { adminCatalogRouter, publicCatalogRouter } from './modules/catalog/catalog.routes.js';
import employerRoutes from './modules/employers/employer.routes.js';
import fileRoutes from './modules/files/file.routes.js';
import employerJobRoutes from './modules/jobs/employerJob.routes.js';
import publicJobRoutes from './modules/jobs/job.routes.js';
import moderationRoutes from './modules/jobs/moderation.routes.js';
import studentRoutes from './modules/students/student.routes.js';
import verificationRoutes from './modules/verifications/verification.routes.js';
import employerApplicationRoutes from './modules/applications/employerApplication.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import interviewRoutes from './modules/interviews/interview.routes.js';
import notificationRoutes, { devEmailRouter } from './modules/notifications/notification.routes.js';
import offerRoutes from './modules/offers/offer.routes.js';
import auditRoutes from './modules/audit/audit.routes.js';
import reportRoutes from './modules/reports/report.routes.js';
import statsRoutes from './modules/stats/stats.routes.js';
import userRoutes from './modules/users/user.routes.js';

const app = express();
app.disable('x-powered-by');

// Cho phép frontend (CLIENT_URL, nhiều địa chỉ ngăn cách bằng dấu phẩy) gửi kèm cookie refresh token
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((url) => url.trim())
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
// IP, trình duyệt, người dùng của request (nhật ký hoạt động, phiên đăng nhập)
app.use(requestContext);

// Kiểm tra server đang hoạt động
app.get('/api/v1/health', (req, res) => {
  res.json({ success: true, message: 'Server đang hoạt động', data: null });
});

// Tài liệu API (Swagger UI). Tắt ở production trừ khi đặt SWAGGER_ENABLED=true
if (process.env.NODE_ENV !== 'production' || process.env.SWAGGER_ENABLED === 'true') {
  app.get('/api-docs.json', (req, res) => res.json(swaggerSpec));
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
      customSiteTitle: 'API Docs | Việc Làm SV',
      swaggerOptions: { persistAuthorization: true, withCredentials: true },
    }),
  );
}

// Logo công khai. Giấy tờ xác minh (uploads/private) KHÔNG phục vụ tĩnh — chỉ qua /api/v1/files/:id/content có chữ ký
app.use(
  '/uploads/public',
  express.static(path.join(UPLOAD_ROOT, PUBLIC_DIR), {
    index: false,
    fallthrough: false,
    setHeaders: (res) => {
      res.set('X-Content-Type-Options', 'nosniff');
      res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    },
  }),
);

app.use('/api/v1/auth', authRoutes);

// Đợt 3 — quy trình tuyển dụng: ứng viên, phỏng vấn, đề nghị, thông báo, tổng quan (đặt trước router /employer, /student)
app.use('/api/v1', employerApplicationRoutes);
app.use('/api/v1', interviewRoutes);
app.use('/api/v1', offerRoutes);
app.use('/api/v1', dashboardRoutes);
app.use('/api/v1', notificationRoutes);

// Đợt 4 + 5 — báo cáo vi phạm, người dùng, nhật ký, tổng quan Admin, thống kê, tài khoản của tôi
app.use('/api/v1', reportRoutes);
app.use('/api/v1', userRoutes);
app.use('/api/v1', statsRoutes);
app.use('/api/v1/admin/audit-logs', auditRoutes);

// Xem trước mẫu email (trang /kitchen-sink/email của frontend) — chỉ ngoài production
if (process.env.NODE_ENV !== 'production') app.use('/api/v1/dev', devEmailRouter);

// Đợt 1
app.use('/api/v1/files', fileRoutes);
app.use('/api/v1/catalog', publicCatalogRouter);
app.use('/api/v1/admin/catalog', adminCatalogRouter);
app.use('/api/v1/admin/verifications', verificationRoutes);
app.use('/api/v1/admin/moderation/jobs', moderationRoutes);
app.use('/api/v1/employer/jobs', employerJobRoutes);
app.use('/api/v1/employer', employerRoutes);

// Đợt 2 — sinh viên: hồ sơ, lịch rảnh, ứng tuyển, đơn ứng tuyển, việc đã lưu
app.use('/api/v1/student/applications', studentApplicationRouter);
app.use('/api/v1/student', studentRoutes);
app.use('/api/v1', applyRouter);

app.use('/api/v1', publicJobRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
