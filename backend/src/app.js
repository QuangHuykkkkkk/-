import express from 'express';
import cors from 'cors';
import authRoutes from './modules/auth/auth.routes.js';
import { notFound, errorHandler } from './middlewares/error.middleware.js';

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Kiểm tra server đang hoạt động
app.get('/api/v1/health', (req, res) => {
  res.json({ success: true, message: 'Server đang hoạt động', data: null });
});

app.use('/api/v1/auth', authRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
