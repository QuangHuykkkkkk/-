import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './config/swagger.js';
import { errorHandler, notFound } from './middlewares/error.middleware.js';
import accountRoutes from './modules/account/account.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import companyRoutes from './modules/companies/company.routes.js';
import employerRoutes from './modules/employers/employer.routes.js';
import { adminJobRoutes, employerJobRoutes, publicJobRoutes } from './modules/jobs/job.routes.js';
import verificationRoutes from './modules/verifications/verification.routes.js';
import auditLogRoutes from './modules/auditLogs/auditLog.routes.js';
import categoryRoutes from './modules/categories/category.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import { adminReportRoutes, reportRoutes } from './modules/reports/report.routes.js';
import userRoutes from './modules/users/user.routes.js';
import { applyRoutes, employerApplicationRoutes, studentApplicationRoutes } from './modules/applications/application.routes.js';
import employerDashboardRoutes from './modules/employerDashboard/employerDashboard.routes.js';
import {
  applicationInterviewRoutes,
  employerInterviewRoutes,
  studentInterviewRoutes,
} from './modules/interviews/interview.routes.js';
import notificationRoutes from './modules/notifications/notification.routes.js';
import { applicationOfferRoutes, employerOfferRoutes, studentOfferRoutes } from './modules/offers/offer.routes.js';

const app = express();
// Không để lộ header "X-Powered-By: Express"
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

app.use('/api/v1/auth/account', accountRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/companies', companyRoutes);
app.use('/api/v1/jobs', publicJobRoutes);
app.use('/api/v1/jobs', applyRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/reports', reportRoutes);

// ----- Sinh viên -----
app.use('/api/v1/applications', studentApplicationRoutes);
app.use('/api/v1/interviews', studentInterviewRoutes);
app.use('/api/v1/offers', studentOfferRoutes);

// ----- Nhà tuyển dụng -----
app.use('/api/v1/employers/me/jobs', employerJobRoutes);
app.use('/api/v1/employers/me/dashboard', employerDashboardRoutes);
app.use('/api/v1/employers/me/applications/:applicationId/interviews', applicationInterviewRoutes);
app.use('/api/v1/employers/me/applications/:applicationId/offers', applicationOfferRoutes);
app.use('/api/v1/employers/me/applications', employerApplicationRoutes);
app.use('/api/v1/employers/me/interviews', employerInterviewRoutes);
app.use('/api/v1/employers/me/offers', employerOfferRoutes);
app.use('/api/v1/employers', employerRoutes);

// ----- Khu vực quản trị -----
app.use('/api/v1/admin/dashboard', dashboardRoutes);
app.use('/api/v1/admin/users', userRoutes);
app.use('/api/v1/admin/jobs', adminJobRoutes);
app.use('/api/v1/admin/reports', adminReportRoutes);
app.use('/api/v1/admin/categories', categoryRoutes);
app.use('/api/v1/admin/audit-logs', auditLogRoutes);
app.use('/api/v1/admin/verifications', verificationRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
