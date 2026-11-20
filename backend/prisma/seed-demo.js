/**
 * Dữ liệu demo Đợt 1 — chạy SAU `npm run prisma:seed`:  npm run seed:demo
 *
 * Tài khoản (mật khẩu chung Demo1234, đã xác thực email):
 *   admin@demo.vn     Admin
 *   ntd@demo.vn       NTD "Cà Phê Sáng" — CHƯA xác minh (thử wizard xác minh, không gửi duyệt tin được)
 *   ntd2@demo.vn …    các NTD đã xác minh (có tin đang tuyển)
 *   ntd-cho@demo.vn   NTD đang chờ duyệt xác minh (có giấy tờ mẫu)
 *   sv@demo.vn        Sinh viên
 *
 * Tin: ≥ 40 tin đang tuyển trên 3 tỉnh, 8 nhóm ngành; 1 tin hết hạn, 1 bị ẩn, 1 đã đóng;
 * tin chờ duyệt (mới + bản sửa), cần chỉnh sửa, bị từ chối, nháp.
 * Chạy lại khi đã có admin@demo.vn → bỏ qua.
 */
import 'dotenv/config';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_ROOT = path.resolve(__dirname, '../uploads');

const DAY = 86_400_000;
const ago = (days) => new Date(Date.now() - days * DAY);
const dateIn = (days) => {
  const vn = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const [y, m, d] = vn.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days));
};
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

/** NTD: [email, tên, loại, đã xác minh?, [tỉnh, quận, phường], địa chỉ] */
const EMPLOYERS = [
  ['ntd2@demo.vn', 'Chuỗi Cà Phê Mộc', 'COMPANY', true, ['79', '770', '27142'], '88 Võ Văn Tần'],
  ['ntd3@demo.vn', 'Trung tâm Giáo dục Ánh Dương', 'COMPANY', true, ['01', '005', '00160'], '12 Trần Thái Tông'],
  ['ntd4@demo.vn', 'Siêu thị Mini Xanh', 'COMPANY', true, ['79', '769', '26794'], '5 Đường số 9'],
  ['ntd5@demo.vn', 'Công ty CP Sự Kiện Vui', 'COMPANY', true, ['48', '492', '20227'], '21 Lê Duẩn'],
  ['ntd6@demo.vn', 'Nhà hàng Biển Xanh', 'STORE', true, ['48', '490', '20194'], '3 Nguyễn Lương Bằng'],
  ['ntd7@demo.vn', 'Trà Sữa Mây', 'STORE', false, ['01', '006', '00199'], '45 Láng Thượng'],
];

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);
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

const saveFile = async (ownerId, name, buffer, mimeType) => {
  const key = `private/demo/${randomBytes(12).toString('hex')}${mimeType === 'application/pdf' ? '.pdf' : '.png'}`;
  await mkdir(path.join(UPLOAD_ROOT, 'private/demo'), { recursive: true });
  await writeFile(path.join(UPLOAD_ROOT, key), buffer);
  return prisma.fileUpload.create({
    data: { ownerId, purpose: 'VERIFICATION_DOCUMENT', originalName: name, mimeType, sizeBytes: buffer.length, storageKey: key },
  });
};

async function main() {
  const roles = Object.fromEntries((await prisma.role.findMany()).map((r) => [r.code, r.id]));
  if (!roles.EMPLOYER) throw new Error('Chưa có vai trò — chạy `npm run prisma:seed` trước');
  // Kiểm tra danh mục TRƯỚC khi tạo bất cứ thứ gì (tránh để lại dữ liệu demo dở dang)
  if (!(await prisma.industry.count()) || !(await prisma.location.count()) || !(await prisma.skill.count())) {
    throw new Error('Chưa có danh mục (ngành, kỹ năng, khu vực) — chạy `npm run prisma:seed` trước');
  }

  if (await prisma.user.findUnique({ where: { email: 'admin@demo.vn' } })) {
    const demoJobs = await prisma.jobPost.count({ where: { employerProfile: { user: { email: { endsWith: '@demo.vn' } } } } });
    if (demoJobs) {
      console.log('ℹ Đã có dữ liệu demo (admin@demo.vn) — bỏ qua.');
      return;
    }
    // Lần chạy trước lỗi giữa chừng: có tài khoản demo nhưng chưa có tin → xoá tài khoản demo rồi tạo lại
    const partial = await prisma.user.findMany({ where: { email: { endsWith: '@demo.vn' } }, select: { id: true } });
    const ids = partial.map((u) => u.id);
    await prisma.employerVerificationRequest.deleteMany({ where: { employerProfile: { userId: { in: ids } } } });
    await prisma.employerProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.fileUpload.deleteMany({ where: { ownerId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    console.log(`ℹ Đã xoá ${ids.length} tài khoản demo dở dang từ lần chạy lỗi trước — tạo lại.`);
  }
  const industries = Object.fromEntries((await prisma.industry.findMany()).map((x) => [x.name, x]));
  const skills = Object.fromEntries((await prisma.skill.findMany()).map((x) => [x.name, x.id]));
  const jobTypes = Object.fromEntries((await prisma.jobType.findMany()).map((x) => [x.code, x.id]));
  const locations = Object.fromEntries((await prisma.location.findMany()).map((x) => [x.code, x.id]));
  const loc = ([p, d, w]) => ({ provinceId: locations[p], districtId: locations[d], locationId: locations[w] });

  const passwordHash = await bcrypt.hash('Demo1234', 10);
  const createUser = (email, role, extra = {}) =>
    prisma.user.create({
      data: { email, passwordHash, roleId: roles[role], status: 'ACTIVE', emailVerifiedAt: new Date(), ...extra },
    });

  const admin = await createUser('admin@demo.vn', 'ADMIN', { fullName: 'Quản trị viên Demo' });
  await createUser('sv@demo.vn', 'STUDENT', { fullName: 'Nguyễn Minh Anh', studentProfile: { create: {} } });

  // NTD chính (chưa xác minh)
  const ntdUser = await createUser('ntd@demo.vn', 'EMPLOYER');
  const mainLoc = loc(['79', '760', '26734']);
  const mainProfile = await prisma.employerProfile.create({
    data: {
      userId: ntdUser.id,
      companyName: 'Cà Phê Sáng',
      employerType: 'STORE',
      industryId: industries['Dịch vụ ăn uống'].id,
      description: 'Quán cà phê nhỏ gần trường, không gian thân thiện cho sinh viên.',
      contactName: 'Trần Thu Hà',
      representativeTitle: 'Chủ quán',
      contactPhone: '0901234567',
      contactEmail: 'ntd@demo.vn',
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
        createdAt: ago(60 + index * 5),
        ...(verified && {
          verificationStatus: 'VERIFIED',
          verifiedAt: ago(20 + index),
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
  const pendingUser = await createUser('ntd-cho@demo.vn', 'EMPLOYER');
  const pendingLoc = loc(['01', '001', '00001']);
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
  const certificate = await saveFile(pendingUser.id, 'giay-chung-nhan-hkd.pdf', tinyPdf('GIAY CHUNG NHAN HO KINH DOANH'), 'application/pdf');
  const idCard = await saveFile(pendingUser.id, 'cccd.png', PNG_1PX, 'image/png');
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
      submittedAt: ago(3),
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
        jobTypeId: unit === 'HOUR' ? jobTypes.theo_gio : schedule === 'weekend' ? jobTypes.cuoi_tuan : jobTypes.theo_ca,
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
        publishedAt: status === 'DRAFT' || status === 'PENDING' ? null : ago(publishedDaysAgo),
        createdAt: ago(publishedDaysAgo + 1),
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
      data: { jobPostId, action, actorId: actor === 'admin' ? admin.id : null, actorName: actor === 'admin' ? 'Quản trị viên Demo' : actor, reason, createdAt: at },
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
    await log(job.id, 'submit', owner.profile.companyName, null, ago((i % 15) + 1));
    await log(job.id, 'approve', 'admin', null, ago(i % 15));
  }

  const [a, b, c] = verifiedOwners;
  // Hết hạn, bị ẩn, đã đóng
  await createJob({ owner: a, template: TEMPLATES[0], status: 'PUBLISHED', deadlineIn: -2, publishedDaysAgo: 30, extra: { title: 'Phục vụ dịp Tết (đã hết hạn)' } });
  const hidden = await createJob({ owner: b, template: TEMPLATES[15], status: 'HIDDEN', publishedDaysAgo: 10, extra: { title: 'PG sự kiện ra mắt sản phẩm (bị ẩn)' } });
  await log(hidden.id, 'hide', 'admin', 'Nhiều sinh viên báo cáo bị yêu cầu nộp phí', ago(4));
  await createJob({
    owner: c,
    template: TEMPLATES[12],
    status: 'CLOSED',
    publishedDaysAgo: 40,
    extra: { title: 'Phát tờ rơi tuần lễ khai trương (đã đóng)', closedReason: 'Đã tuyển đủ', closedAt: ago(10) },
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
  await prisma.jobPostRevision.create({ data: { jobPostId: risky.id, kind: 'NEW', data: riskyContent, submittedAt: ago(2) } });
  await log(risky.id, 'submit', 'Trà Sữa Mây', null, ago(2));

  const live = await prisma.jobPost.findFirst({ where: { employerProfileId: a.profile.id, status: 'PUBLISHED' }, include: { schedules: true } });
  await prisma.jobPostRevision.create({
    data: {
      jobPostId: live.id,
      kind: 'EDIT',
      submittedAt: ago(1),
      data: {
        title: `${live.title} (tăng lương)`,
        industryId: live.industryId,
        jobTypeId: live.jobTypeId,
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
        location: { provinceId: live.provinceId, districtId: live.districtId, wardId: live.locationId },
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
  await log(live.id, 'submit_revision', a.profile.companyName, null, ago(1));

  // Tin của NTD chính (chưa xác minh): nháp, cần chỉnh sửa, bị từ chối
  const main = { profile: mainProfile, loc: mainLoc, address: '12 Lê Lợi' };
  await createJob({ owner: main, template: TEMPLATES[2], status: 'DRAFT', extra: { title: 'Nhân viên pha chế ca sáng' } });
  const changes = await createJob({ owner: main, template: TEMPLATES[5], status: 'CHANGES_REQUESTED', extra: { title: 'Thu ngân ca tối' } });
  await log(changes.id, 'request_changes', 'admin', 'Lương không rõ ràng — vui lòng ghi khoảng lương cụ thể.', ago(2));
  const rejected = await createJob({ owner: main, template: TEMPLATES[6], status: 'REJECTED', extra: { title: 'Nhân viên bán hàng online', description: 'Bán hàng qua mạng xã hội. Cần đặt cọc 300.000 đ tiền hàng mẫu.' } });
  await log(rejected.id, 'reject', 'admin', 'Yêu cầu đặt cọc/phí', ago(5));

  console.log(`✔ Demo: ${EMPLOYERS.length + 2} NTD, ${created} tin (44 đang tuyển), 1 yêu cầu xác minh chờ duyệt`);
  console.log('  Tài khoản (mật khẩu Demo1234): admin@demo.vn · ntd@demo.vn · ntd2@demo.vn · ntd-cho@demo.vn · sv@demo.vn');
}

main()
  .catch((error) => {
    console.error('❌ Seed demo thất bại:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
