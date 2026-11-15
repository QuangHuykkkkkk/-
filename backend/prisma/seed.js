/**
 * Khởi tạo dữ liệu nền: chạy `npm run prisma:seed` (hoặc `npx prisma db seed`).
 * - 3 vai trò ADMIN / STUDENT / EMPLOYER — bắt buộc để chức năng đăng ký hoạt động.
 * - 34 tỉnh/thành (sau sắp xếp đơn vị hành chính từ 01/07/2025: 2 cấp tỉnh – xã).
 * - Ngành nghề và kỹ năng phổ biến cho việc làm bán thời gian của sinh viên.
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

/** 34 đơn vị hành chính cấp tỉnh theo Nghị quyết 202/2025/QH15 */
const PROVINCES = [
  'Hà Nội',
  'TP. Hồ Chí Minh',
  'Hải Phòng',
  'Đà Nẵng',
  'Cần Thơ',
  'Huế',
  'An Giang',
  'Bắc Ninh',
  'Cà Mau',
  'Cao Bằng',
  'Điện Biên',
  'Đắk Lắk',
  'Đồng Nai',
  'Đồng Tháp',
  'Gia Lai',
  'Hà Tĩnh',
  'Hưng Yên',
  'Khánh Hòa',
  'Lai Châu',
  'Lâm Đồng',
  'Lạng Sơn',
  'Lào Cai',
  'Nghệ An',
  'Ninh Bình',
  'Phú Thọ',
  'Quảng Ngãi',
  'Quảng Ninh',
  'Quảng Trị',
  'Sơn La',
  'Tây Ninh',
  'Thái Nguyên',
  'Thanh Hóa',
  'Tuyên Quang',
  'Vĩnh Long',
];

const INDUSTRIES = [
  ['Phục vụ nhà hàng / quán cà phê', 'Phục vụ, pha chế, thu ngân tại quán ăn, quán cà phê, trà sữa'],
  ['Bán hàng / bán lẻ', 'Nhân viên bán hàng, tư vấn tại cửa hàng, siêu thị, trung tâm thương mại'],
  ['Gia sư / trợ giảng', 'Dạy kèm, trợ giảng tại trung tâm'],
  ['Sự kiện / PG / PB', 'Hỗ trợ sự kiện, giới thiệu sản phẩm'],
  ['Giao hàng / tài xế', 'Giao hàng, shipper, phụ xe'],
  ['Kho vận / đóng gói', 'Kiểm hàng, đóng gói, sắp xếp kho'],
  ['Chăm sóc khách hàng / telesales', 'Trực tổng đài, tư vấn qua điện thoại, chăm sóc khách hàng'],
  ['Văn phòng / nhập liệu', 'Hành chính, nhập liệu, trợ lý văn phòng'],
  ['Marketing / nội dung', 'Viết bài, quản lý mạng xã hội, thiết kế cơ bản'],
  ['Công nghệ thông tin', 'Lập trình, kiểm thử, hỗ trợ kỹ thuật'],
  ['Thiết kế / đồ hoạ', 'Thiết kế đồ hoạ, chỉnh sửa ảnh, dựng video'],
  ['Du lịch / khách sạn', 'Lễ tân, buồng phòng, hướng dẫn viên'],
  ['Làm đẹp / spa', 'Lễ tân, phụ việc tại spa, salon'],
  ['Thể thao / giải trí', 'Nhân viên phòng gym, khu vui chơi, rạp chiếu phim'],
  ['Dịch thuật / ngoại ngữ', 'Biên dịch, phiên dịch, trợ giảng ngoại ngữ'],
  ['Khác', 'Các công việc khác'],
];

const SKILLS = [
  'Giao tiếp',
  'Làm việc nhóm',
  'Chăm sóc khách hàng',
  'Bán hàng',
  'Pha chế',
  'Thu ngân',
  'Tiếng Anh',
  'Tiếng Trung',
  'Tiếng Nhật',
  'Tiếng Hàn',
  'Tin học văn phòng',
  'Excel',
  'Nhập liệu',
  'Viết nội dung',
  'Quản lý mạng xã hội',
  'Canva',
  'Photoshop',
  'Dựng video',
  'Chụp ảnh',
  'Lập trình web',
  'Kiểm thử phần mềm',
  'Dạy kèm',
  'Thuyết trình',
  'Tổ chức sự kiện',
  'Lái xe máy',
  'Sắp xếp kho',
  'Telesales',
  'Kiên nhẫn',
  'Cẩn thận',
  'Chịu được áp lực',
];

const slugify = (text) =>
  text
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

async function main() {
  for (const role of ROLES) {
    await prisma.role.upsert({ where: { code: role.code }, update: role, create: role });
  }
  console.log(`✔ Vai trò: ${ROLES.map((r) => r.code).join(', ')}`);

  for (const name of PROVINCES) {
    const code = slugify(name);
    await prisma.location.upsert({
      where: { code },
      update: { name, level: 'PROVINCE' },
      create: { code, name, level: 'PROVINCE' },
    });
  }
  console.log(`✔ Tỉnh/thành: ${PROVINCES.length}`);

  for (const [name, description] of INDUSTRIES) {
    const slug = slugify(name);
    await prisma.industry.upsert({ where: { slug }, update: { name, description }, create: { name, slug, description } });
  }
  console.log(`✔ Ngành nghề: ${INDUSTRIES.length}`);

  for (const name of SKILLS) {
    const slug = slugify(name);
    await prisma.skill.upsert({ where: { slug }, update: { name }, create: { name, slug } });
  }
  console.log(`✔ Kỹ năng: ${SKILLS.length}`);
}

main()
  .catch((error) => {
    console.error('❌ Seed thất bại:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
