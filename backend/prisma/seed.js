/**
 * Khởi tạo dữ liệu nền: chạy `npm run prisma:seed` (hoặc `npx prisma db seed`).
 *  - 3 vai trò ADMIN / STUDENT / EMPLOYER — bắt buộc để chức năng đăng ký hoạt động.
 *  - Danh mục Đợt 1: ngành nghề, kỹ năng, loại hình, loại giấy tờ, lý do báo cáo, khu vực 3 cấp.
 * Chạy nhiều lần không bị trùng (upsert theo mã / tên); không ghi đè chỉnh sửa của Admin.
 * Dữ liệu demo (tài khoản, tin tuyển dụng): `npm run seed:demo`.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { DOCUMENT_TYPES, INDUSTRIES, JOB_TYPES, LOCATIONS, REPORT_REASONS, SKILLS } from './seed-data.js';

const prisma = new PrismaClient();

const ROLES = [
  { code: 'ADMIN', name: 'Quản trị viên', description: 'Quản trị toàn hệ thống' },
  { code: 'STUDENT', name: 'Sinh viên', description: 'Sinh viên tìm việc làm bán thời gian' },
  { code: 'EMPLOYER', name: 'Nhà tuyển dụng', description: 'Doanh nghiệp, cửa hàng, hộ kinh doanh' },
];

const toSlug = (text) =>
  text
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '-');

const seedLocations = async () => {
  const upsert = (code, data) => prisma.location.upsert({ where: { code }, update: {}, create: { code, ...data } });
  let count = 0;
  for (const [code, name, lat, lng, districts] of LOCATIONS) {
    const province = await upsert(code, { name, level: 'PROVINCE', lat, lng });
    count += 1;
    for (const [dCode, dName, wards] of districts) {
      const district = await upsert(dCode, { name: dName, level: 'DISTRICT', parentId: province.id });
      count += 1;
      for (const [wCode, wName] of wards) {
        await upsert(wCode, { name: wName, level: 'WARD', parentId: district.id });
        count += 1;
      }
    }
  }
  return count;
};

async function main() {
  for (const role of ROLES) {
    await prisma.role.upsert({ where: { code: role.code }, update: role, create: role });
  }
  console.log(`✔ Vai trò: ${ROLES.map((r) => r.code).join(', ')}`);

  let industries = 0;
  for (const [name, sortOrder, children] of INDUSTRIES) {
    const parent = await prisma.industry.upsert({ where: { name }, update: {}, create: { name, slug: toSlug(name), sortOrder } });
    industries += 1;
    for (const [index, child] of children.entries()) {
      await prisma.industry.upsert({
        where: { name: child },
        update: {},
        create: { name: child, slug: toSlug(child), parentId: parent.id, sortOrder: index + 1 },
      });
      industries += 1;
    }
  }

  for (const name of SKILLS) {
    await prisma.skill.upsert({ where: { name }, update: {}, create: { name, slug: toSlug(name) } });
  }
  for (const [code, name] of JOB_TYPES) {
    await prisma.jobType.upsert({ where: { code }, update: {}, create: { code, name } });
  }
  for (const [code, name] of DOCUMENT_TYPES) {
    await prisma.verificationDocumentType.upsert({ where: { code }, update: {}, create: { code, name } });
  }
  for (const [code, name, severity] of REPORT_REASONS) {
    await prisma.reportReasonType.upsert({ where: { code }, update: {}, create: { code, name, severity } });
  }
  const locations = await seedLocations();

  console.log(
    `✔ Danh mục: ${industries} ngành, ${SKILLS.length} kỹ năng, ${JOB_TYPES.length} loại hình, ` +
      `${DOCUMENT_TYPES.length} loại giấy tờ, ${REPORT_REASONS.length} lý do báo cáo, ${locations} khu vực`,
  );
}

main()
  .catch((error) => {
    console.error('❌ Seed thất bại:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
