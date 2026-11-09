import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './config/swagger.js';
import { errorHandler, notFound } from './middlewares/error.middleware.js';
import authRoutes from './modules/auth/auth.routes.js';

const app = express();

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

app.use('/api/v1/auth', authRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
