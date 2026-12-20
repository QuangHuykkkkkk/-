/**
 * Dữ liệu khởi tạo — MỘT lệnh duy nhất:  npm run prisma:seed   (hoặc npx prisma db seed)
 *
 *  1. Danh mục: ngành nghề (2 cấp), kỹ năng, loại hình công việc, lý do báo cáo, khu vực 2 cấp (34 tỉnh/thành → 3.321 phường/xã)
 *  2. Dữ liệu mẫu Đợt 1: tài khoản Admin / NTD / sinh viên, ≥ 40 tin đang tuyển + đủ các trạng thái kiểm duyệt, 1 yêu cầu xác minh chờ duyệt
 *  3. Dữ liệu mẫu Đợt 2: hồ sơ đầy đủ cho sv@example.com, 9 đơn ứng tuyển đủ 8 trạng thái, CV, việc đã lưu; sv-moi@example.com hồ sơ trống
 *
 * Tài khoản mẫu (mật khẩu chung Matkhau123, đã xác thực email):
 *   admin@example.com     Admin
 *   ntd@example.com       NTD "Cà Phê Sáng" — CHƯA xác minh (thử wizard xác minh, không gửi duyệt tin được)
 *   ntd2@example.com …    các NTD đã xác minh (có tin đang tuyển)
 *   ntd-cho@example.com   NTD đang chờ duyệt xác minh (có giấy tờ mẫu)
 *   sv@example.com        Sinh viên có hồ sơ và đơn ứng tuyển
 *   sv-moi@example.com    Sinh viên mới, hồ sơ trống
 *
 * Chạy lại nhiều lần không bị trùng: danh mục upsert theo mã / tên (không ghi đè chỉnh sửa của Admin),
 * phần dữ liệu mẫu bỏ qua nếu đã có. Chỉ nạp danh mục (vd. môi trường thật):  npm run prisma:seed -- --catalog-only
 * Tệp mẫu (giấy tờ, CV) lưu vào kho tệp đang dùng: Cloudinary nếu có CLOUDINARY_URL, ngược lại thư mục uploads/.
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import prisma from '../src/config/prisma.js';
import { getCatalogLookup } from '../src/services/catalogLookup.js';
import { computeMatch } from '../src/services/schedule.js';
import { saveFile as storeFile } from '../src/services/storage.js';
import { dateOnlyToDb, isoDatePlus, todayIso } from '../src/utils/date.js';
import { findJobForApply } from '../src/modules/applications/application.repository.js';
import { buildJobSnapshot } from '../src/modules/applications/application.service.js';
import { findFullProfile } from '../src/modules/students/student.repository.js';
import { buildProfileSnapshot, matchInput } from '../src/modules/students/student.service.js';

// ============================== Dữ liệu danh mục ==============================
// Mã khu vực theo mã đơn vị hành chính mới (từ 01/07/2025), cấu trúc 2 cấp tỉnh → phường/xã.

/** [tên ngành cha, thứ tự, [ngành con]] */
const INDUSTRIES = [
  ['Dịch vụ ăn uống', 1, ['Phục vụ', 'Pha chế', 'Phụ bếp', 'Thu ngân']],
  ['Bán lẻ', 2, ['Bán hàng', 'Kho - kiểm hàng']],
  ['Giáo dục', 3, ['Gia sư', 'Trợ giảng']],
  ['Văn phòng', 4, ['Nhập liệu', 'Hành chính']],
  ['Marketing - Truyền thông', 5, ['Phát tờ rơi', 'Cộng tác viên nội dung', 'Chăm sóc fanpage']],
  ['Sự kiện', 6, ['PG/PB', 'Hỗ trợ sự kiện']],
  ['Giao hàng', 7, []],
  ['Chăm sóc khách hàng', 8, ['Tổng đài viên', 'Lễ tân']],
];

const SKILLS = [
  'Giao tiếp', 'Tiếng Anh giao tiếp', 'Tiếng Trung', 'Tin học văn phòng', 'Excel', 'Word', 'Pha chế cà phê',
  'Pha chế trà sữa', 'Bán hàng', 'Chăm sóc khách hàng', 'Thu ngân', 'Nấu ăn cơ bản', 'Lái xe máy', 'Thiết kế Canva',
  'Photoshop', 'Viết nội dung', 'Chụp ảnh', 'Quay dựng video', 'Quản lý fanpage', 'Dạy kèm Toán', 'Dạy kèm Tiếng Anh',
  'Làm việc nhóm', 'Chịu được áp lực', 'Đúng giờ', 'Nhập liệu nhanh', 'Kiểm kho', 'Tổ chức sự kiện',
  'Dẫn chương trình (MC)', 'Thuyết trình',
];

const JOB_TYPES = [
  ['theo_gio', 'Theo giờ'],
  ['theo_ca', 'Theo ca'],
  ['cuoi_tuan', 'Cuối tuần'],
  ['thoi_vu', 'Thời vụ'],
  ['tu_xa', 'Làm từ xa'],
];

const REPORT_REASONS = [
  ['deposit_request', 'Yêu cầu đặt cọc hoặc chuyển tiền bất thường', 3],
  ['id_retention', 'Có dấu hiệu giữ giấy tờ cá nhân trái quy định', 3],
  ['other_scam', 'Dấu hiệu lừa đảo khác', 3],
  ['fake_company', 'Thông tin doanh nghiệp không chính xác', 2],
  ['job_mismatch', 'Công việc thực tế khác đáng kể so với mô tả', 2],
  ['inappropriate', 'Nội dung không phù hợp', 1],
  ['spam', 'Tin tuyển dụng spam hoặc trùng lặp', 1],
];

/**
 * Toạ độ trung tâm một số tỉnh/thành: [mã, tên, vĩ độ, kinh độ].
 * Danh sách khu vực đầy đủ (tỉnh → phường/xã, theo đơn vị hành chính từ 01/07/2025) nằm ở prisma/data/vn-locations.json.
 */
const LOCATIONS = [
  ['79', 'TP. Hồ Chí Minh', 10.7769, 106.7009],
  ['01', 'Hà Nội', 21.0285, 105.8542],
  ['48', 'Đà Nẵng', 16.0544, 108.2022],
  ['92', 'Cần Thơ', 10.0452, 105.7469],
  ['31', 'Hải Phòng', 20.8449, 106.6881],
];

// ============================== Tiện ích chung ==============================

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const daysAgo = (days) => new Date(Date.now() - days * DAY);
const msAgo = (ms) => new Date(Date.now() - ms);
/** Ngày (giờ Việt Nam) cách hôm nay `days` ngày, dạng cột DATE */
const dateIn = (days) => {
  const vn = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const [y, m, d] = vn.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days));
};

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

/**
 * Khu vực 2 cấp theo đơn vị hành chính mới (từ 01/07/2025): 34 tỉnh/thành → 3.321 phường/xã/đặc khu,
 * từ prisma/data/vn-locations.json ([[mã tỉnh, tên, [[mã phường/xã, tên]]]]).
 * Ghi theo lô từng cấp, bỏ qua mã đã có (không ghi đè chỉnh sửa của Admin).
 */
const seedLocations = async () => {
  const data = JSON.parse(readFileSync(new URL('./data/vn-locations.json', import.meta.url), 'utf8'));
  const coords = new Map(LOCATIONS.map(([code, , lat, lng]) => [code, { lat, lng }]));
  const insert = async (rows) => {
    for (let i = 0; i < rows.length; i += 1000) {
      await prisma.location.createMany({ data: rows.slice(i, i + 1000), skipDuplicates: true });
    }
  };

  await insert(data.map(([code, name]) => ({ code, name, level: 'PROVINCE', ...coords.get(code) })));
  const ids = new Map((await prisma.location.findMany({ where: { level: 'PROVINCE' }, select: { id: true, code: true } })).map((x) => [x.code, x.id]));
  await insert(data.flatMap(([pCode, , wards]) => wards.map(([code, name]) => ({ code, name, level: 'WARD', parentId: ids.get(pCode) }))));
  return prisma.location.count();
};

/** Ảnh PNG 1×1 hợp lệ (Cloudinary kiểm tra nội dung ảnh) */
const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const tinyPdf = (text) => {
  const content = `BT /F1 24 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => {
    pdf += `${String(o).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${pdf}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
};

/** Lưu tệp mẫu vào kho tệp đang dùng và tạo bản ghi files */
const createSampleFile = async (ownerId, purpose, name, buffer, mimeType) => {
  const key = await storeFile({ buffer, mimeType, visibility: 'private', folder: 'seed' });
  return prisma.fileUpload.create({
    data: { ownerId, purpose, originalName: name, mimeType, sizeBytes: buffer.length, storageKey: key },
  });
};
const saveVerificationFile = (ownerId, name, buffer, mimeType) => createSampleFile(ownerId, 'VERIFICATION_DOCUMENT', name, buffer, mimeType);
const saveCvFile = (ownerId, name, text) => createSampleFile(ownerId, 'CV', name, tinyPdf(text), 'application/pdf');

// ============================== 1. Danh mục ==============================

async function seedCatalog() {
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
  for (const [code, name, severity] of REPORT_REASONS) {
    await prisma.reportReasonType.upsert({ where: { code }, update: {}, create: { code, name, severity } });
  }
  const locations = await seedLocations();

  console.log(
    `✔ Danh mục: ${industries} ngành, ${SKILLS.length} kỹ năng, ${JOB_TYPES.length} loại hình, ` +
      `${REPORT_REASONS.length} lý do báo cáo, ${locations} khu vực`,
  );
}

// ============================== 2. Dữ liệu mẫu Đợt 1: tài khoản, NTD, tin tuyển dụng ==============================

const norm = (text) =>
  text
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const SCHEDULES = {
  evening: [1, 3, 5].map((d) => [d, '18:00', '22:00']),
  weekend: [6, 7].map((d) => [d, '08:00', '17:00']),
  morning: [1, 2, 3, 4, 5].map((d) => [d, '07:00', '11:00']),
  afternoon: [2, 4, 6].map((d) => [d, '13:00', '17:00']),
};

/** [tiêu đề, ngành con, lương từ, lương đến, đơn vị, lịch, kỹ năng] */
const TEMPLATES = [
  ['Nhân viên phục vụ ca tối', 'Phục vụ', 25000, 30000, 'HOUR', 'evening', ['Giao tiếp', 'Làm việc nhóm']],
  ['Phục vụ bàn cuối tuần', 'Phục vụ', 24000, 28000, 'HOUR', 'weekend', ['Giao tiếp']],
  ['Nhân viên pha chế cà phê', 'Pha chế', 26000, 32000, 'HOUR', 'morning', ['Pha chế cà phê']],
  ['Pha chế trà sữa ca chiều', 'Pha chế', 23000, 27000, 'HOUR', 'afternoon', ['Pha chế trà sữa']],
  ['Phụ bếp nhà hàng', 'Phụ bếp', 25000, null, 'HOUR', 'evening', ['Nấu ăn cơ bản']],
  ['Thu ngân siêu thị mini', 'Thu ngân', 25000, 28000, 'HOUR', 'evening', ['Thu ngân', 'Đúng giờ']],
  ['Nhân viên bán hàng thời trang', 'Bán hàng', 180000, 220000, 'DAY', 'weekend', ['Bán hàng', 'Giao tiếp']],
  ['Nhân viên kiểm kho', 'Kho - kiểm hàng', 27000, 30000, 'HOUR', 'morning', ['Kiểm kho']],
  ['Gia sư Toán lớp 9', 'Gia sư', 200000, 250000, 'SHIFT', 'evening', ['Dạy kèm Toán']],
  ['Gia sư Tiếng Anh tiểu học', 'Gia sư', 180000, 220000, 'SHIFT', 'afternoon', ['Dạy kèm Tiếng Anh']],
  ['Trợ giảng lớp tiếng Anh thiếu nhi', 'Trợ giảng', 4000000, 6000000, 'MONTH', 'evening', ['Tiếng Anh giao tiếp']],
  ['Cộng tác viên nhập liệu', 'Nhập liệu', 22000, 25000, 'HOUR', 'afternoon', ['Excel', 'Nhập liệu nhanh']],
  ['Phát tờ rơi khai trương', 'Phát tờ rơi', 150000, 180000, 'DAY', 'weekend', ['Giao tiếp']],
  ['Cộng tác viên viết bài', 'Cộng tác viên nội dung', 80000, 150000, 'TASK', 'afternoon', ['Viết nội dung']],
  ['Chăm sóc fanpage quán', 'Chăm sóc fanpage', 3000000, 4000000, 'MONTH', 'evening', ['Quản lý fanpage', 'Thiết kế Canva']],
  ['PG giới thiệu sản phẩm', 'PG/PB', 350000, 400000, 'DAY', 'weekend', ['Giao tiếp', 'Thuyết trình']],
  ['Hỗ trợ tổ chức sự kiện', 'Hỗ trợ sự kiện', 300000, null, 'DAY', 'weekend', ['Tổ chức sự kiện']],
  ['Giao hàng nội thành', 'Giao hàng', 30000, 35000, 'HOUR', 'afternoon', ['Lái xe máy', 'Đúng giờ']],
  ['Tổng đài viên ca tối', 'Tổng đài viên', 25000, 28000, 'HOUR', 'evening', ['Chăm sóc khách hàng']],
  ['Lễ tân khách sạn part-time', 'Lễ tân', 26000, 30000, 'HOUR', 'morning', ['Tiếng Anh giao tiếp', 'Giao tiếp']],
];

/** NTD: [email, tên, loại, đã xác minh?, [mã tỉnh, mã phường/xã], địa chỉ] */
const EMPLOYERS = [
  ['ntd2@example.com', 'Chuỗi Cà Phê Mộc', 'COMPANY', true, ['79', '27139'], '88 Võ Văn Tần'],
  ['ntd3@example.com', 'Trung tâm Giáo dục Ánh Dương', 'COMPANY', true, ['01', '00166'], '12 Trần Thái Tông'],
  ['ntd4@example.com', 'Siêu thị Mini Xanh', 'COMPANY', true, ['79', '26824'], '5 Đường số 9'],
  ['ntd5@example.com', 'Công ty CP Sự Kiện Vui', 'COMPANY', true, ['48', '20242'], '21 Lê Duẩn'],
  ['ntd6@example.com', 'Nhà hàng Biển Xanh', 'STORE', true, ['48', '20197'], '3 Nguyễn Lương Bằng'],
  ['ntd7@example.com', 'Trà Sữa Mây', 'STORE', false, ['01', '00199'], '45 Láng Thượng'],
];

async function seedSampleData() {
  // Kiểm tra danh mục TRƯỚC khi tạo bất cứ thứ gì (tránh để lại dữ liệu mẫu dở dang)
  if (!(await prisma.industry.count()) || !(await prisma.location.count()) || !(await prisma.skill.count())) {
    throw new Error('Chưa có danh mục (ngành, kỹ năng, khu vực) — phần danh mục chưa nạp xong');
  }

  if (await prisma.user.findUnique({ where: { email: 'admin@example.com' } })) {
    const sampleJobs = await prisma.jobPost.count({ where: { employerProfile: { user: { email: { endsWith: '@example.com' } } } } });
    if (sampleJobs) {
      console.log('ℹ Đã có dữ liệu mẫu (admin@example.com) — bỏ qua.');
      return;
    }
    // Lần chạy trước lỗi giữa chừng: có tài khoản mẫu nhưng chưa có tin → xoá tài khoản mẫu rồi tạo lại
    const partial = await prisma.user.findMany({ where: { email: { endsWith: '@example.com' } }, select: { id: true } });
    const ids = partial.map((u) => u.id);
    await prisma.employerVerificationRequest.deleteMany({ where: { employerProfile: { userId: { in: ids } } } });
    await prisma.employerProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.fileUpload.deleteMany({ where: { ownerId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    console.log(`ℹ Đã xoá ${ids.length} tài khoản mẫu dở dang từ lần chạy lỗi trước — tạo lại.`);
  }
  const industries = Object.fromEntries((await prisma.industry.findMany()).map((x) => [x.name, x]));
  const skills = Object.fromEntries((await prisma.skill.findMany()).map((x) => [x.name, x.id]));
  const jobTypes = Object.fromEntries((await prisma.jobType.findMany()).map((x) => [x.code, x.id]));
  const locations = Object.fromEntries((await prisma.location.findMany()).map((x) => [x.code, x.id]));
  const loc = ([p, w]) => ({ provinceId: locations[p], locationId: locations[w] });

  const passwordHash = await bcrypt.hash('Matkhau123', 10);
  const createUser = (email, role, extra = {}) =>
    prisma.user.create({
      data: { email, passwordHash, role, status: 'ACTIVE', emailVerifiedAt: new Date(), ...extra },
    });

  const admin = await createUser('admin@example.com', 'ADMIN', { fullName: 'Quản trị viên' });
  await createUser('sv@example.com', 'STUDENT', { fullName: 'Nguyễn Minh Anh', studentProfile: { create: {} } });

  // NTD chính (chưa xác minh)
  const ntdUser = await createUser('ntd@example.com', 'EMPLOYER');
  const mainLoc = loc(['79', '26740']);
  const mainProfile = await prisma.employerProfile.create({
    data: {
      userId: ntdUser.id,
      companyName: 'Cà Phê Sáng',
      employerType: 'STORE',
      industries: { create: { industryId: industries['Dịch vụ ăn uống'].id } },
      description: 'Quán cà phê nhỏ gần trường, không gian thân thiện cho sinh viên.',
      contactName: 'Trần Thu Hà',
      representativeTitle: 'Chủ quán',
      contactPhone: '0901234567',
      contactEmail: 'ntd@example.com',
      locationId: mainLoc.locationId,
      address: '12 Lê Lợi',
    },
  });

  // Các NTD khác
  const profiles = [];
  for (const [index, [email, name, type, verified, codes, address]] of EMPLOYERS.entries()) {
    const user = await createUser(email, 'EMPLOYER');
    const l = loc(codes);
    const taxCode = `03${String(10000000 + index * 1234567).slice(0, 8)}`;
    const profile = await prisma.employerProfile.create({
      data: {
        userId: user.id,
        companyName: name,
        employerType: type,
        description: `${name} tuyển sinh viên làm thêm, môi trường năng động, giờ giấc linh hoạt.`,
        website: verified ? `https://${norm(name).replace(/ /g, '')}.vn` : null,
        contactName: 'Người phụ trách tuyển dụng',
        contactPhone: `09${String(10000000 + index * 7654321).slice(0, 8)}`,
        contactEmail: email,
        locationId: l.locationId,
        address,
        createdAt: daysAgo(60 + index * 5),
        ...(verified && {
          verificationStatus: 'VERIFIED',
          verifiedAt: daysAgo(20 + index),
          legalName: type === 'STORE' ? `Hộ kinh doanh ${name}` : name,
          taxCode,
          registeredLocationId: l.locationId,
          registeredAddress: address,
        }),
      },
    });
    profiles.push({ profile, loc: l, address, verified });
  }

  // Một NTD đang chờ duyệt xác minh (có giấy tờ mẫu)
  const pendingUser = await createUser('ntd-cho@example.com', 'EMPLOYER');
  const pendingLoc = loc(['01', '00004']);
  const pendingProfile = await prisma.employerProfile.create({
    data: {
      userId: pendingUser.id,
      companyName: 'Quán Cơm Nhà Làm',
      employerType: 'STORE',
      contactName: 'Trần Văn Hậu',
      contactPhone: '0912000111',
      locationId: pendingLoc.locationId,
      address: '9 Phúc Xá',
      verificationStatus: 'PENDING',
    },
  });
  const certificate = await saveVerificationFile(pendingUser.id, 'giay-chung-nhan-hkd.pdf', tinyPdf('GIAY CHUNG NHAN HO KINH DOANH'), 'application/pdf');
  const idCard = await saveVerificationFile(pendingUser.id, 'cccd.png', PNG_1PX, 'image/png');
  await prisma.employerVerificationRequest.create({
    data: {
      employerProfileId: pendingProfile.id,
      attempt: 1,
      companyName: 'Hộ kinh doanh Cơm Nhà Làm',
      employerType: 'STORE',
      taxCode: '8098765432',
      representativeName: 'Trần Văn Hậu',
      representativeTitle: 'Chủ hộ',
      idNumberLast4: '1188',
      locationId: pendingLoc.locationId,
      address: '9 Phúc Xá',
      submittedAt: daysAgo(3),
      documents: {
        create: [
          { documentKey: 'household_certificate', fileId: certificate.id },
          { documentKey: 'representative_id', fileId: idCard.id },
        ],
      },
    },
  });

  // ---------------- Tin tuyển dụng ----------------
  let created = 0;
  const createJob = async ({ owner, template, status, deadlineIn = 25, publishedDaysAgo = 5, featured = false, extra = {} }) => {
    const [title, industryName, min, max, unit, schedule, skillNames] = template;
    const industry = industries[industryName];
    const job = await prisma.jobPost.create({
      data: {
        employerProfileId: owner.profile.id,
        industryId: industry.id,
        jobTypes: {
          create: [unit === 'HOUR' ? jobTypes.theo_gio : jobTypes.theo_ca, ...(schedule === 'weekend' ? [jobTypes.cuoi_tuan] : [])]
            .filter(Boolean)
            .map((jobTypeId) => ({ jobTypeId })),
        },
        title,
        description: `${title} tại ${owner.profile.companyName}.\n- Làm việc theo hướng dẫn của quản lý\n- Được đào tạo khi mới vào`,
        requirements: '- Sinh viên các trường\n- Trung thực, đúng giờ',
        benefits: '- Lương trả đúng hạn\n- Môi trường thân thiện',
        salaryUnit: unit,
        salaryMin: min,
        salaryMax: max,
        salaryNote: 'Trả lương qua chuyển khoản',
        headcount: 1 + (created % 4),
        useEmployerAddress: true,
        ...owner.loc,
        workAddress: owner.address,
        scheduleNote: 'Có thể đổi ca trong tuần',
        applicationDeadline: dateIn(deadlineIn),
        contactName: owner.profile.contactName,
        contactPhone: owner.profile.contactPhone,
        contactEmail: owner.profile.contactEmail,
        status,
        isFeatured: featured,
        searchText: norm(`${title} ${industry.name} ${owner.profile.companyName}`),
        publishedAt: status === 'DRAFT' || status === 'PENDING' ? null : daysAgo(publishedDaysAgo),
        createdAt: daysAgo(publishedDaysAgo + 1),
        skills: { create: skillNames.filter((n) => skills[n]).map((n, i) => ({ skillId: skills[n], isRequired: i === 0 })) },
        schedules: { create: SCHEDULES[schedule].map(([d, start, end]) => ({ dayOfWeek: DAYS[d - 1], startTime: start, endTime: end })) },
        ...extra,
      },
    });
    created += 1;
    return job;
  };
  const log = (jobPostId, action, actor, reason = null, at = new Date()) =>
    prisma.jobModerationLog.create({
      data: { jobPostId, action, actorId: actor === 'admin' ? admin.id : null, actorName: actor === 'admin' ? 'Quản trị viên' : actor, reason, createdAt: at },
    });

  // 44 tin đang tuyển trên 3 tỉnh (HCM, Hà Nội, Đà Nẵng), đủ 8 nhóm ngành — chỉ NTD đã xác minh
  const verifiedOwners = profiles.filter((p) => p.verified);
  for (let i = 0; i < 44; i += 1) {
    const owner = verifiedOwners[i % verifiedOwners.length];
    const job = await createJob({
      owner,
      template: TEMPLATES[i % TEMPLATES.length],
      status: 'PUBLISHED',
      deadlineIn: 2 + (i % 40),
      publishedDaysAgo: i % 15,
      featured: i % 9 === 0,
    });
    await log(job.id, 'submit', owner.profile.companyName, null, daysAgo((i % 15) + 1));
    await log(job.id, 'approve', 'admin', null, daysAgo(i % 15));
  }

  const [a, b, c] = verifiedOwners;
  // Hết hạn, bị ẩn, đã đóng
  await createJob({ owner: a, template: TEMPLATES[0], status: 'PUBLISHED', deadlineIn: -2, publishedDaysAgo: 30, extra: { title: 'Phục vụ dịp Tết (đã hết hạn)' } });
  const hidden = await createJob({ owner: b, template: TEMPLATES[15], status: 'HIDDEN', publishedDaysAgo: 10, extra: { title: 'PG sự kiện ra mắt sản phẩm (bị ẩn)' } });
  await log(hidden.id, 'hide', 'admin', 'Nhiều sinh viên báo cáo bị yêu cầu nộp phí', daysAgo(4));
  await createJob({
    owner: c,
    template: TEMPLATES[12],
    status: 'CLOSED',
    publishedDaysAgo: 40,
    extra: { title: 'Phát tờ rơi tuần lễ khai trương (đã đóng)', closedReason: 'Đã tuyển đủ', closedAt: daysAgo(10) },
  });

  // Hàng đợi kiểm duyệt: tin mới chờ duyệt (có từ khoá nhạy cảm) + bản sửa chờ duyệt
  const risky = await createJob({
    owner: profiles.find((p) => !p.verified),
    template: TEMPLATES[3],
    status: 'PENDING',
    extra: {
      title: 'Nhân viên pha chế trà sữa',
      salaryMin: 15000,
      salaryMax: 18000,
      description: 'Pha chế trà sữa theo công thức.\n- Nộp phí đồng phục và đặt cọc 500.000 đ khi nhận việc\n- Giữ CCCD trong thời gian thử việc',
    },
  });
  const riskyContent = { title: risky.title, industryId: risky.industryId, description: risky.description, salaryMin: 15000, salaryMax: 18000, salaryUnit: 'hour', useEmployerAddress: true, schedules: SCHEDULES.afternoon.map(([d, start, end]) => ({ dayOfWeek: d, start, end })), applicationDeadline: risky.applicationDeadline.toISOString().slice(0, 10), contactName: risky.contactName, contactPhone: risky.contactPhone, headcount: risky.headcount, skills: [] };
  await prisma.jobPostRevision.create({ data: { jobPostId: risky.id, kind: 'NEW', data: riskyContent, submittedAt: daysAgo(2) } });
  await log(risky.id, 'submit', 'Trà Sữa Mây', null, daysAgo(2));

  const live = await prisma.jobPost.findFirst({ where: { employerProfileId: a.profile.id, status: 'PUBLISHED' }, include: { schedules: true, jobTypes: true } });
  await prisma.jobPostRevision.create({
    data: {
      jobPostId: live.id,
      kind: 'EDIT',
      submittedAt: daysAgo(1),
      data: {
        title: `${live.title} (tăng lương)`,
        industryId: live.industryId,
        jobTypeIds: live.jobTypes.map((t) => t.jobTypeId),
        headcount: live.headcount,
        description: `${live.description}\n- Thưởng thêm cuối tháng`,
        requirements: live.requirements,
        benefits: live.benefits,
        skills: [],
        salaryNegotiable: false,
        salaryMin: Number(live.salaryMin) + 3000,
        salaryMax: live.salaryMax ? Number(live.salaryMax) + 3000 : null,
        salaryUnit: live.salaryUnit.toLowerCase(),
        salaryNote: live.salaryNote,
        useEmployerAddress: true,
        location: { provinceId: live.provinceId, wardId: live.locationId },
        workAddress: live.workAddress,
        schedules: live.schedules.map((s) => ({ dayOfWeek: DAYS.indexOf(s.dayOfWeek) + 1, start: s.startTime, end: s.endTime })),
        scheduleNote: live.scheduleNote,
        applicationDeadline: live.applicationDeadline.toISOString().slice(0, 10),
        contactName: live.contactName,
        contactPhone: live.contactPhone,
        contactEmail: live.contactEmail,
      },
    },
  });
  await log(live.id, 'submit_revision', a.profile.companyName, null, daysAgo(1));

  // Tin của NTD chính (chưa xác minh): nháp, cần chỉnh sửa, bị từ chối
  const main = { profile: mainProfile, loc: mainLoc, address: '12 Lê Lợi' };
  await createJob({ owner: main, template: TEMPLATES[2], status: 'DRAFT', extra: { title: 'Nhân viên pha chế ca sáng' } });
  const changes = await createJob({ owner: main, template: TEMPLATES[5], status: 'CHANGES_REQUESTED', extra: { title: 'Thu ngân ca tối' } });
  await log(changes.id, 'request_changes', 'admin', 'Lương không rõ ràng — vui lòng ghi khoảng lương cụ thể.', daysAgo(2));
  const rejected = await createJob({ owner: main, template: TEMPLATES[6], status: 'REJECTED', extra: { title: 'Nhân viên bán hàng online', description: 'Bán hàng qua mạng xã hội. Cần đặt cọc 300.000 đ tiền hàng mẫu.' } });
  await log(rejected.id, 'reject', 'admin', 'Yêu cầu đặt cọc/phí', daysAgo(5));

  console.log(`✔ Dữ liệu mẫu: ${EMPLOYERS.length + 2} NTD, ${created} tin (44 đang tuyển), 1 yêu cầu xác minh chờ duyệt`);
  console.log('  Tài khoản (mật khẩu Matkhau123): admin@example.com · ntd@example.com · ntd2@example.com · ntd-cho@example.com · sv@example.com');
}

// ============================== 3. Dữ liệu mẫu Đợt 2: hồ sơ sinh viên, đơn ứng tuyển ==============================

const openJobsWhere = () => ({
  status: 'PUBLISHED',
  applicationDeadline: { gte: dateOnlyToDb(todayIso()) },
  employerProfile: { user: { status: 'ACTIVE' } },
});

async function seedStudentSample() {
  const user = await prisma.user.findUnique({ where: { email: 'sv@example.com' }, include: { studentProfile: true } });
  if (!user) throw new Error('Chưa có sv@example.com — phần dữ liệu mẫu Đợt 1 chưa tạo');
  const profile = user.studentProfile ?? (await prisma.studentProfile.create({ data: { userId: user.id } }));
  if (await prisma.application.count({ where: { studentProfileId: profile.id } })) {
    console.log('ℹ sv@example.com đã có đơn ứng tuyển — bỏ qua.');
    return;
  }

  // ---------------- Hồ sơ ----------------
  const skills = Object.fromEntries((await prisma.skill.findMany()).map((x) => [x.name, x.id]));
  const industries = Object.fromEntries((await prisma.industry.findMany()).map((x) => [x.name, x.id]));
  const locations = Object.fromEntries((await prisma.location.findMany()).map((x) => [x.code, x.id]));

  const phoneTaken = await prisma.user.findFirst({ where: { phone: '0912345678', id: { not: user.id } } });
  await prisma.user.update({ where: { id: user.id }, data: { fullName: 'Nguyễn Minh Anh', phone: phoneTaken ? null : '0912345678' } });
  await prisma.studentProfile.update({
    where: { id: profile.id },
    data: {
      dateOfBirth: dateOnlyToDb('2005-03-14'),
      school: 'Trường Đại học Kinh tế TP. Hồ Chí Minh',
      major: 'Marketing',
      bio: 'Mình là sinh viên năm 2 ngành Marketing, có thể làm buổi tối các ngày trong tuần và cả ngày cuối tuần. Mình thích giao tiếp, đã từng phục vụ quán cà phê 6 tháng.',
      onlineProfileUrl: 'https://www.linkedin.com/in/minh-anh',
      contactSharePolicy: 'ON_INTERVIEW',
      availabilityUpdatedAt: msAgo(10 * DAY),
    },
  });

  const skillRows = [['Giao tiếp', 4], ['Làm việc nhóm', 4], ['Pha chế cà phê', 3], ['Excel', null], ['Thu ngân', 2]]
    .filter(([name]) => skills[name])
    .map(([name, level], i) => ({ studentProfileId: profile.id, skillId: skills[name], level, createdAt: new Date(Date.now() + i) }));
  await prisma.studentSkill.createMany({ data: skillRows, skipDuplicates: true });

  await prisma.studentExperience.createMany({
    data: [
      { studentProfileId: profile.id, role: 'Nhân viên phục vụ', organization: 'Quán cà phê Gió', startMonth: '2025-03', endMonth: '2025-09', description: 'Phục vụ ca tối, order và thu ngân khi quán đông.' },
      { studentProfileId: profile.id, role: 'Thành viên ban truyền thông', organization: 'CLB Marketing UEH', startMonth: '2024-10', isCurrent: true, description: 'Viết bài fanpage, hỗ trợ tổ chức sự kiện.' },
    ],
  });

  const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
  await prisma.studentAvailability.createMany({
    data: [
      [1, '18:00', '22:00'], [3, '18:00', '22:00'], [5, '18:00', '22:00'],
      [6, '08:00', '17:00'], [7, '08:00', '12:00'],
    ].map(([d, startTime, endTime]) => ({ studentProfileId: profile.id, dayOfWeek: DAYS[d - 1], startTime, endTime })),
  });

  // Khu vực: Phường Xuân Hòa, Phường Sài Gòn, Phường Thủ Đức (TP.HCM); ngành: Phục vụ, Pha chế, Bán hàng
  const wardIds = ['27139', '26740', '26824'].map((c) => locations[c]).filter(Boolean);
  await prisma.studentPreferredArea.createMany({ data: wardIds.map((locationId) => ({ studentProfileId: profile.id, locationId })), skipDuplicates: true });
  await prisma.studentPreferredIndustry.createMany({
    data: ['Phục vụ', 'Pha chế', 'Bán hàng'].filter((n) => industries[n]).map((n) => ({ studentProfileId: profile.id, industryId: industries[n] })),
    skipDuplicates: true,
  });

  const cvFiles = [
    await saveCvFile(user.id, 'CV-Nguyen-Minh-Anh-Phuc-vu.pdf', 'CV Phuc vu - Nguyen Minh Anh'),
    await saveCvFile(user.id, 'CV-Nguyen-Minh-Anh-Marketing.pdf', 'CV Marketing - Nguyen Minh Anh'),
    await saveCvFile(user.id, 'CV-cu-2024.pdf', 'CV cu 2024'),
  ];
  const cvMain = await prisma.studentCv.create({ data: { studentProfileId: profile.id, fileId: cvFiles[0].id, title: 'CV phục vụ – pha chế', isDefault: true, createdAt: msAgo(20 * DAY) } });
  await prisma.studentCv.create({ data: { studentProfileId: profile.id, fileId: cvFiles[1].id, title: 'CV marketing', createdAt: msAgo(12 * DAY) } });
  const cvOld = await prisma.studentCv.create({ data: { studentProfileId: profile.id, fileId: cvFiles[2].id, title: 'CV cũ 2024', createdAt: msAgo(200 * DAY) } });

  // ---------------- Đơn ứng tuyển ----------------
  const lookup = await getCatalogLookup();
  const openJobs = await prisma.jobPost.findMany({ where: openJobsWhere(), orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }], take: 12, select: { id: true } });
  const closedJob = await prisma.jobPost.findFirst({ where: { status: 'CLOSED', publishedAt: { not: null } }, select: { id: true } });
  if (openJobs.length < 8 || !closedJob) throw new Error('Không đủ tin mẫu đang tuyển — phần dữ liệu mẫu Đợt 1 chưa tạo đủ');

  // Đơn cũ nộp kèm CV đã lưu trữ (giữ nguyên bản cũ), các đơn khác dùng CV chính
  let full = await findFullProfile(profile.id);
  const createApplication = async ({ jobId, cv = cvMain, appliedDaysAgo, steps, extra = {}, seen = true, mutateJobSnapshot }) => {
    const job = await findJobForApply(jobId);
    const employerName = job.employerProfile.companyName;
    const appliedAt = msAgo(appliedDaysAgo * DAY);
    // steps: [[toStatus, actor ('student' | 'employer'), hoursAfterApply, note?], ...] — bắt đầu bằng SUBMITTED
    const timeline = steps.map(([toStatus, actor, hours, note], i) => ({
      fromStatus: i === 0 ? null : steps[i - 1][0],
      toStatus,
      actorRole: actor,
      actorName: actor === 'student' ? full.user.fullName : employerName,
      changedById: actor === 'student' ? user.id : job.employerProfile.userId,
      note: note ?? null,
      createdAt: new Date(appliedAt.getTime() + hours * HOUR),
    }));
    const last = timeline.at(-1);
    const jobSnapshot = buildJobSnapshot(job, lookup);
    if (mutateJobSnapshot) mutateJobSnapshot(jobSnapshot);
    const cvWithFile = full.cvs.find((c) => c.id === cv?.id) ?? null;
    const match = computeMatch(matchInput(full, lookup), {
      skills: job.skills.map((s) => ({ id: s.skillId, isRequired: s.isRequired })),
      schedules: job.schedules.map((s) => ({ dayOfWeek: DAYS.indexOf(s.dayOfWeek) + 1, start: s.startTime, end: s.endTime })),
      wardId: job.locationId,
      provinceId: job.provinceId,
      industryId: job.industryId,
    }, lookup.industries);
    const status = last.toStatus;
    return prisma.application.create({
      data: {
        jobPostId: job.id,
        studentProfileId: profile.id,
        activeSlot: ['REJECTED', 'WITHDRAWN', 'OFFER_DECLINED'].includes(status) ? null : 1,
        coverLetter: 'Chào anh/chị, em có thể đi làm buổi tối các ngày trong tuần và cuối tuần. Em đã có 6 tháng kinh nghiệm phục vụ quán cà phê.',
        cvId: cv?.id ?? null,
        profileSnapshot: { ...buildProfileSnapshot(full, cvWithFile), capturedAt: appliedAt.toISOString() },
        jobSnapshot: { ...jobSnapshot, capturedAt: appliedAt.toISOString() },
        contactSharePolicy: 'ON_INTERVIEW',
        matchScore: match?.total ?? null,
        ...(match && { matchDetail: match }),
        status,
        appliedAt,
        statusChangedAt: last.createdAt,
        // seen = false → có cập nhật chưa xem (chấm "Mới")
        studentSeenAt: seen ? new Date(last.createdAt.getTime() + HOUR) : appliedAt,
        histories: { create: timeline },
        ...extra,
      },
    });
  };

  const [j1, j2, j3, j4, j5, j6, j7, j8] = openJobs.map((j) => j.id);
  const created = [];

  // 1. Đã ứng tuyển — tin đã được sửa sau khi nộp (bản chụp có lương cũ thấp hơn)
  created.push(await createApplication({
    jobId: j1,
    appliedDaysAgo: 1,
    steps: [['SUBMITTED', 'student', 0]],
    mutateJobSnapshot: (s) => {
      s.salaryMin = s.salaryMin ? s.salaryMin - 2000 : 20000;
      s.description = `${s.description ?? ''}\n(Bản trước khi nhà tuyển dụng cập nhật)`.trim();
    },
  }));
  // 2. Đang xem xét — có cập nhật chưa xem
  created.push(await createApplication({ jobId: j2, appliedDaysAgo: 3, seen: false, steps: [['SUBMITTED', 'student', 0], ['REVIEWING', 'employer', 20]] }));
  // 3. Mời phỏng vấn — chờ xác nhận lịch (cần phản hồi), chưa xem
  const interviewing = await createApplication({
    jobId: j3,
    appliedDaysAgo: 5,
    seen: false,
    steps: [['SUBMITTED', 'student', 0], ['REVIEWING', 'employer', 10], ['INTERVIEWING', 'employer', 60]],
  });
  await prisma.interview.create({
    data: { applicationId: interviewing.id, scheduledAt: new Date(Date.now() + 2 * DAY), durationMinutes: 30, mode: 'OFFLINE', location: 'Tại cửa hàng — hỏi gặp chị Hà', status: 'SCHEDULED' },
  });
  created.push(interviewing);
  // 4. Đề nghị nhận việc — chờ trả lời (cần phản hồi)
  const offered = await createApplication({
    jobId: j4,
    appliedDaysAgo: 9,
    steps: [['SUBMITTED', 'student', 0], ['REVIEWING', 'employer', 12], ['INTERVIEWING', 'employer', 30], ['OFFERED', 'employer', 120]],
  });
  await prisma.interview.create({ data: { applicationId: offered.id, scheduledAt: msAgo(5 * DAY), mode: 'ONLINE', meetingUrl: 'https://meet.google.com/abc-defg-hij', status: 'COMPLETED', confirmedAt: msAgo(6 * DAY) } });
  await prisma.jobOffer.create({
    data: { applicationId: offered.id, startDate: dateOnlyToDb(isoDatePlus(7)), salaryUnit: 'HOUR', offeredSalary: 28000, workSchedule: 'Tối T2, T4, T6 · 18:00–22:00', message: 'Chào mừng bạn gia nhập!', expiresAt: new Date(Date.now() + 3 * DAY) },
  });
  created.push(offered);
  // 5. Đã tuyển — bỏ qua phỏng vấn (Xem xét → Đề nghị → Đã tuyển)
  const hired = await createApplication({
    jobId: j5,
    appliedDaysAgo: 20,
    steps: [['SUBMITTED', 'student', 0], ['REVIEWING', 'employer', 6], ['OFFERED', 'employer', 30], ['HIRED', 'student', 50]],
  });
  await prisma.jobOffer.create({ data: { applicationId: hired.id, startDate: dateOnlyToDb(isoDatePlus(-10)), salaryUnit: 'HOUR', offeredSalary: 27000, status: 'ACCEPTED', respondedAt: msAgo(18 * DAY) } });
  created.push(hired);
  // 6. Không phù hợp — NTD chia sẻ lý do
  created.push(await createApplication({
    jobId: j6,
    appliedDaysAgo: 14,
    seen: false,
    steps: [['SUBMITTED', 'student', 0], ['REVIEWING', 'employer', 24], ['REJECTED', 'employer', 72, 'Cần người làm được ca sáng các ngày trong tuần']],
    extra: { rejectionReason: 'Cần người làm được ca sáng các ngày trong tuần', rejectionReasonShared: true },
  }));
  // 7. Đã rút — nộp kèm CV đã lưu trữ sau đó; tin còn mở → "Ứng tuyển lại"
  created.push(await createApplication({
    jobId: j7,
    cv: cvOld,
    appliedDaysAgo: 30,
    steps: [['SUBMITTED', 'student', 0], ['WITHDRAWN', 'student', 48, 'Lịch học thay đổi']],
    extra: { withdrawnAt: msAgo(28 * DAY), withdrawReason: 'Lịch học thay đổi' },
  }));
  // 8. Đã từ chối đề nghị
  const declined = await createApplication({
    jobId: j8,
    appliedDaysAgo: 25,
    steps: [['SUBMITTED', 'student', 0], ['REVIEWING', 'employer', 5], ['INTERVIEWING', 'employer', 24], ['OFFERED', 'employer', 96], ['OFFER_DECLINED', 'student', 120, 'Đã nhận việc khác']],
  });
  await prisma.jobOffer.create({ data: { applicationId: declined.id, salaryUnit: 'HOUR', offeredSalary: 25000, status: 'DECLINED', responseNote: 'Đã nhận việc khác', respondedAt: msAgo(20 * DAY) } });
  created.push(declined);
  // 9. Tin đã đóng — đơn vẫn đang xem xét
  created.push(await createApplication({ jobId: closedJob.id, appliedDaysAgo: 40, steps: [['SUBMITTED', 'student', 0], ['REVIEWING', 'employer', 24]] }));

  // Lưu trữ CV cũ SAU khi đã nộp đơn 7 (đơn 7 vẫn giữ CV này)
  await prisma.studentCv.update({ where: { id: cvOld.id }, data: { archivedAt: msAgo(15 * DAY) } });

  // ---------------- Việc đã lưu ----------------
  const expiring = await prisma.jobPost.findMany({
    where: { ...openJobsWhere(), applicationDeadline: { gte: dateOnlyToDb(todayIso()), lte: dateOnlyToDb(isoDatePlus(3)) } },
    take: 2,
    select: { id: true },
  });
  const moreOpen = await prisma.jobPost.findMany({ where: { ...openJobsWhere(), id: { notIn: [...openJobs.map((j) => j.id), ...expiring.map((j) => j.id)] } }, take: 3, select: { id: true } });
  const gone = await prisma.jobPost.findMany({
    where: { publishedAt: { not: null }, OR: [{ status: { in: ['CLOSED', 'HIDDEN'] } }, { status: 'PUBLISHED', applicationDeadline: { lt: dateOnlyToDb(todayIso()) } }] },
    select: { id: true },
  });
  const savedIds = [...new Set([j1, j3, ...expiring.map((j) => j.id), ...moreOpen.map((j) => j.id), ...gone.map((j) => j.id)])];
  await prisma.savedJob.createMany({
    data: savedIds.map((jobPostId, i) => ({ studentProfileId: profile.id, jobPostId, createdAt: msAgo(i * 7 * HOUR) })),
    skipDuplicates: true,
  });

  // ---------------- Sinh viên mới (hồ sơ trống) ----------------
  if (!(await prisma.user.findUnique({ where: { email: 'sv-moi@example.com' } }))) {
    await prisma.user.create({
      data: {
        email: 'sv-moi@example.com',
        passwordHash: await bcrypt.hash('Matkhau123', 10),
        role: 'STUDENT',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        studentProfile: { create: {} },
      },
    });
  }

  full = await findFullProfile(profile.id);
  console.log(`✔ Dữ liệu mẫu Đợt 2: sv@example.com — ${created.length} đơn (đủ 8 trạng thái), ${full.cvs.length} CV, ${savedIds.length} việc đã lưu`);
  console.log('  Thêm sv-moi@example.com (hồ sơ trống) — mật khẩu Matkhau123');
}

// ==============================

async function main() {
  await seedCatalog();
  if (process.argv.includes('--catalog-only')) return;
  await seedSampleData();
  await seedStudentSample();
}

main()
  .catch((error) => {
    console.error('❌ Seed thất bại:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
