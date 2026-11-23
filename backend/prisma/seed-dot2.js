/**
 * Dữ liệu demo Đợt 2 — chạy SAU `npm run seed:demo`:  npm run seed:dot2
 *
 * sv@demo.vn (mật khẩu Demo1234): hồ sơ đầy đủ, 2 CV đang dùng + 1 CV đã lưu trữ, lịch rảnh, khu vực / ngành mong muốn,
 * đơn ứng tuyển ở đủ 8 trạng thái, trong đó:
 *   - 1 đơn bỏ qua phỏng vấn (Xem xét → Đề nghị → Đã tuyển)
 *   - 1 đơn có tin đã đóng
 *   - 1 đơn có tin đã được sửa sau khi nộp
 *   - đơn cần phản hồi (mời phỏng vấn chờ xác nhận, đề nghị chờ trả lời) và đơn có cập nhật chưa xem
 * Việc đã lưu: còn nhận hồ sơ, sắp hết hạn, đã đóng, hết hạn, bị ẩn.
 * sv-moi@demo.vn: sinh viên mới, hồ sơ trống (thử banner "Điền nhanh trong 2 phút" / Hồ sơ nhanh).
 * Chạy lại khi sv@demo.vn đã có đơn → bỏ qua.
 */
import 'dotenv/config';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import prisma from '../src/config/prisma.js';
import { UPLOAD_ROOT } from '../src/config/uploads.js';
import { getCatalogLookup } from '../src/services/catalogLookup.js';
import { computeMatch } from '../src/services/schedule.js';
import { dateOnlyToDb, isoDatePlus, todayIso } from '../src/utils/date.js';
import { findJobForApply } from '../src/modules/applications/application.repository.js';
import { buildJobSnapshot } from '../src/modules/applications/application.service.js';
import { findFullProfile } from '../src/modules/students/student.repository.js';
import { buildProfileSnapshot, matchInput } from '../src/modules/students/student.service.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ago = (ms) => new Date(Date.now() - ms);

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

const saveCvFile = async (ownerId, name, text) => {
  const buffer = tinyPdf(text);
  const key = `private/demo/${randomBytes(12).toString('hex')}.pdf`;
  await mkdir(path.join(UPLOAD_ROOT, 'private/demo'), { recursive: true });
  await writeFile(path.join(UPLOAD_ROOT, key), buffer);
  return prisma.fileUpload.create({
    data: { ownerId, purpose: 'CV', originalName: name, mimeType: 'application/pdf', sizeBytes: buffer.length, storageKey: key },
  });
};

const openJobsWhere = () => ({
  status: 'PUBLISHED',
  applicationDeadline: { gte: dateOnlyToDb(todayIso()) },
  employerProfile: { user: { status: 'ACTIVE' } },
});

async function main() {
  const user = await prisma.user.findUnique({ where: { email: 'sv@demo.vn' }, include: { studentProfile: true } });
  if (!user) throw new Error('Chưa có sv@demo.vn — chạy `npm run seed:demo` trước');
  const profile = user.studentProfile ?? (await prisma.studentProfile.create({ data: { userId: user.id } }));
  if (await prisma.application.count({ where: { studentProfileId: profile.id } })) {
    console.log('ℹ sv@demo.vn đã có đơn ứng tuyển — bỏ qua.');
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
      onlineProfileUrl: 'https://www.linkedin.com/in/minh-anh-demo',
      contactSharePolicy: 'ON_INTERVIEW',
      availabilityUpdatedAt: ago(10 * DAY),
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
  const cvMain = await prisma.studentCv.create({ data: { studentProfileId: profile.id, fileId: cvFiles[0].id, title: 'CV phục vụ – pha chế', isDefault: true, createdAt: ago(20 * DAY) } });
  await prisma.studentCv.create({ data: { studentProfileId: profile.id, fileId: cvFiles[1].id, title: 'CV marketing', createdAt: ago(12 * DAY) } });
  const cvOld = await prisma.studentCv.create({ data: { studentProfileId: profile.id, fileId: cvFiles[2].id, title: 'CV cũ 2024', createdAt: ago(200 * DAY) } });

  // ---------------- Đơn ứng tuyển ----------------
  const lookup = await getCatalogLookup();
  const openJobs = await prisma.jobPost.findMany({ where: openJobsWhere(), orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }], take: 12, select: { id: true } });
  const closedJob = await prisma.jobPost.findFirst({ where: { status: 'CLOSED', publishedAt: { not: null } }, select: { id: true } });
  if (openJobs.length < 8 || !closedJob) throw new Error('Không đủ tin demo — chạy `npm run seed:demo` trước');

  // Đơn cũ nộp kèm CV đã lưu trữ (giữ nguyên bản cũ), các đơn khác dùng CV chính
  let full = await findFullProfile(profile.id);
  const createApplication = async ({ jobId, cv = cvMain, appliedDaysAgo, steps, extra = {}, seen = true, mutateJobSnapshot }) => {
    const job = await findJobForApply(jobId);
    const employerName = job.employerProfile.companyName;
    const appliedAt = ago(appliedDaysAgo * DAY);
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
  await prisma.interview.create({ data: { applicationId: offered.id, scheduledAt: ago(5 * DAY), mode: 'ONLINE', meetingUrl: 'https://meet.google.com/abc-defg-hij', status: 'COMPLETED', confirmedAt: ago(6 * DAY) } });
  await prisma.jobOffer.create({
    data: { applicationId: offered.id, startDate: dateOnlyToDb(isoDatePlus(7)), salaryType: 'HOURLY', offeredSalary: 28000, workSchedule: 'Tối T2, T4, T6 · 18:00–22:00', message: 'Chào mừng bạn gia nhập!', expiresAt: new Date(Date.now() + 3 * DAY) },
  });
  created.push(offered);
  // 5. Đã tuyển — bỏ qua phỏng vấn (Xem xét → Đề nghị → Đã tuyển)
  const hired = await createApplication({
    jobId: j5,
    appliedDaysAgo: 20,
    steps: [['SUBMITTED', 'student', 0], ['REVIEWING', 'employer', 6], ['OFFERED', 'employer', 30], ['HIRED', 'student', 50]],
  });
  await prisma.jobOffer.create({ data: { applicationId: hired.id, startDate: dateOnlyToDb(isoDatePlus(-10)), salaryType: 'HOURLY', offeredSalary: 27000, status: 'ACCEPTED', respondedAt: ago(18 * DAY) } });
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
    extra: { withdrawnAt: ago(28 * DAY), withdrawReason: 'Lịch học thay đổi' },
  }));
  // 8. Đã từ chối đề nghị
  const declined = await createApplication({
    jobId: j8,
    appliedDaysAgo: 25,
    steps: [['SUBMITTED', 'student', 0], ['REVIEWING', 'employer', 5], ['INTERVIEWING', 'employer', 24], ['OFFERED', 'employer', 96], ['OFFER_DECLINED', 'student', 120, 'Đã nhận việc khác']],
  });
  await prisma.jobOffer.create({ data: { applicationId: declined.id, salaryType: 'HOURLY', offeredSalary: 25000, status: 'DECLINED', responseNote: 'Đã nhận việc khác', respondedAt: ago(20 * DAY) } });
  created.push(declined);
  // 9. Tin đã đóng — đơn vẫn đang xem xét
  created.push(await createApplication({ jobId: closedJob.id, appliedDaysAgo: 40, steps: [['SUBMITTED', 'student', 0], ['REVIEWING', 'employer', 24]] }));

  // Lưu trữ CV cũ SAU khi đã nộp đơn 7 (đơn 7 vẫn giữ CV này)
  await prisma.studentCv.update({ where: { id: cvOld.id }, data: { archivedAt: ago(15 * DAY) } });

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
    data: savedIds.map((jobPostId, i) => ({ studentProfileId: profile.id, jobPostId, createdAt: ago(i * 7 * HOUR) })),
    skipDuplicates: true,
  });

  // ---------------- Sinh viên mới (hồ sơ trống) ----------------
  const studentRole = await prisma.role.findUnique({ where: { code: 'STUDENT' } });
  if (!(await prisma.user.findUnique({ where: { email: 'sv-moi@demo.vn' } }))) {
    await prisma.user.create({
      data: {
        email: 'sv-moi@demo.vn',
        passwordHash: await bcrypt.hash('Demo1234', 10),
        roleId: studentRole.id,
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        studentProfile: { create: {} },
      },
    });
  }

  full = await findFullProfile(profile.id);
  console.log(`✔ Demo Đợt 2: sv@demo.vn — ${created.length} đơn (đủ 8 trạng thái), ${full.cvs.length} CV, ${savedIds.length} việc đã lưu`);
  console.log('  Thêm sv-moi@demo.vn (hồ sơ trống) — mật khẩu Demo1234');
}

main()
  .catch((error) => {
    console.error('❌ Seed Đợt 2 thất bại:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
