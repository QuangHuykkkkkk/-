import express from 'express';
import cors from 'cors';

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Kiểm tra server đang hoạt động
app.get('/api/v1/health', (req, res) => {
  res.json({ success: true, message: 'Server đang hoạt động', data: null });
});

export default app;
