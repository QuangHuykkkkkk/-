/**
 * Khởi tạo dữ liệu nền: chạy `npm run prisma:seed` (hoặc `npx prisma db seed`).
 * Tạo 3 vai trò ADMIN / STUDENT / EMPLOYER — bắt buộc để chức năng đăng ký hoạt động.
 * Chạy nhiều lần không bị trùng (upsert).
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const ROLES = [
  { code: 'ADMIN', name: 'Quản trị viên', description: 'Quản trị toàn hệ thống' },
  { code: 'STUDENT', name: 'Sinh viên', description: 'Sinh viên tìm việc làm bán thời gian' },
  { code: 'EMPLOYER', name: 'Nhà tuyển dụng', description: 'Doanh nghiệp, cửa hàng, hộ kinh doanh' },
];

async function main() {
  for (const role of ROLES) {
    await prisma.role.upsert({ where: { code: role.code }, update: role, create: role });
  }
  console.log(`✔ Vai trò: ${ROLES.map((r) => r.code).join(', ')}`);
}

main()
  .catch((error) => {
    console.error('❌ Seed thất bại:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
