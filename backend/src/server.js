import 'dotenv/config';
import app from './app.js';
import { verifySmtp } from './services/emailService.js';
import { startScheduler } from './services/scheduler.js';

const PORT = process.env.PORT || 5000;

// Express 5 gọi callback kể cả khi lỗi (ví dụ cổng đang bị dùng) → kiểm tra tham số error
const server = app.listen(PORT, (error) => {
  if (error) return;
  console.log('Server đang chạy tại http://localhost:' + PORT);

  // Tác vụ định kỳ Đợt 3: hết hạn đề nghị, nhắc lịch phỏng vấn, email gộp theo ngày (SCHEDULER_ENABLED=false để tắt)
  startScheduler();

  // Kiểm tra cấu hình gửi email ngay khi khởi động (không chặn server)
  verifySmtp()
    .then(({ configured }) =>
      console.log(
        configured
          ? `✅ SMTP sẵn sàng (${process.env.SMTP_USER})`
          : 'ℹ Chưa cấu hình SMTP: mã OTP / liên kết đặt lại mật khẩu sẽ in ra console',
      ),
    )
    .catch((error) => console.error(`❌ SMTP chưa dùng được: ${error.message}`));
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`❌ Cổng ${PORT} đang được dùng bởi chương trình khác. Hãy tắt nó hoặc đổi PORT trong .env`);
    process.exit(1);
  }
  throw error;
});
