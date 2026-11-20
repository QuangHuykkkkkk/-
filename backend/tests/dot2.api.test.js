/**
 * Kiểm thử luồng Đợt 2 với CSDL thật (MySQL trong .env), bám theo tiêu chí nghiệm thu:
 * hồ sơ + CV + lịch rảnh → ứng tuyển (chống trùng) → đơn ứng tuyển / chi tiết / rút hồ sơ / nộp lại → việc đã lưu.
 *   npm run prisma:seed && npm run test:dot2
 * Tự tạo tài khoản tạm *@dot2test.local và xoá sau khi chạy xong.
 */
import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import app from '../src/app.js';
import { UPLOAD_ROOT } from '../src/config/uploads.js';
import { dateOnlyToDb, isoDatePlus } from '../src/utils/date.js';
import { signAccessToken } from '../src/utils/jwt.js';
import { normalizeText } from '../src/utils/text.js';

const prisma = new PrismaClient();
const DOMAIN = '@dot2test.local';
const STAMP = Date.now();
let server;
let base;
let studentToken;
let employerToken;
const ctx = {};

const call = async (method, url, { body, token, form, headers = {} } = {}) => {
  const res = await fetch(`${base}/api/v1${url}`, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  return { status: res.status, body: json, data: json?.data };
};

const tinyPdf = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF');
const tinyPng = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
const upload = (token, purpose, buffer, name, type) => {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type }), name);
  form.append('purpose', purpose);
  return call('POST', '/files', { token, form });
};

const makeUser = async (role, name, extra = {}) => {
  const roleRow = await prisma.role.findUnique({ where: { code: role } });
  const user = await prisma.user.create({
    data: { email: `${name}-${STAMP}${DOMAIN}`, passwordHash: 'x', roleId: roleRow.id, status: 'ACTIVE', emailVerifiedAt: new Date(), ...extra },
  });
  return { user, token: signAccessToken({ sub: user.id, role: role.toLowerCase() }) };
};

const makeJob = async (title, { status = 'PUBLISHED', deadlineIn = 10, schedules, skills = [] } = {}) =>
  prisma.jobPost.create({
    data: {
      employerProfileId: ctx.employerProfile.id,
      title,
      industryId: ctx.industry.id,
      description: 'Mô tả công việc',
      salaryMin: 25000,
      salaryMax: 30000,
      salaryUnit: 'HOUR',
      provinceId: ctx.district.parentId,
      districtId: ctx.district.id,
      useEmployerAddress: false,
      workAddress: '1 Lê Lợi',
      applicationDeadline: dateOnlyToDb(isoDatePlus(deadlineIn)),
      status,
      publishedAt: new Date(),
      searchText: normalizeText(title),
      schedules: { create: schedules ?? ['MONDAY', 'WEDNESDAY', 'FRIDAY'].map((dayOfWeek) => ({ dayOfWeek, startTime: '18:00', endTime: '22:00' })) },
      skills: { create: skills.map((skillId) => ({ skillId, isRequired: true })) },
    },
  });

before(async () => {
  ctx.district = await prisma.location.findFirst({ where: { level: 'DISTRICT', isActive: true } });
  ctx.industry = await prisma.industry.findFirst({ where: { parentId: { not: null }, isActive: true } });
  ctx.skills = await prisma.skill.findMany({ where: { isActive: true }, take: 25, orderBy: { id: 'asc' } });
  if (!ctx.district || !ctx.industry || ctx.skills.length < 21) throw new Error('Chưa có danh mục — chạy `npm run prisma:seed` trước');

  ({ token: studentToken, user: ctx.studentUser } = await makeUser('STUDENT', 'sv'));
  ({ token: employerToken, user: ctx.employerUser } = await makeUser('EMPLOYER', 'ntd', { fullName: 'NTD' }));
  ctx.employerProfile = await prisma.employerProfile.create({
    data: { userId: ctx.employerUser.id, companyName: `Quán Thử ${STAMP}`, verificationStatus: 'VERIFIED', verifiedAt: new Date() },
  });
  ctx.job = await makeJob('Phục vụ ca tối kiểm thử', { skills: [ctx.skills[0].id] });
  ctx.job2 = await makeJob('Pha chế cuối tuần kiểm thử');
  ctx.closedJob = await makeJob('Tin đã đóng kiểm thử', { status: 'CLOSED' });
  ctx.expiredJob = await makeJob('Tin hết hạn kiểm thử', { deadlineIn: -1 });

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      base = `http://127.0.0.1:${server.address().port}`;
      process.env.APP_URL = base;
      resolve();
    });
  });
});

after(async () => {
  const users = await prisma.user.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  const files = await prisma.fileUpload.findMany({ where: { ownerId: { in: ids } } });
  await prisma.jobPost.deleteMany({ where: { employerProfile: { userId: { in: ids } } } });
  await prisma.studentCv.deleteMany({ where: { studentProfile: { userId: { in: ids } } } });
  await prisma.studentProfile.updateMany({ where: { userId: { in: ids } }, data: { avatarFileId: null } });
  await prisma.fileUpload.deleteMany({ where: { ownerId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await Promise.all(files.map((f) => unlink(path.join(UPLOAD_ROOT, f.storageKey)).catch(() => {})));
  await prisma.$disconnect();
  server?.close();
});

test('Hồ sơ mới: trống, mức hoàn thiện 0, chỉ sinh viên truy cập được', async () => {
  const forbidden = await call('GET', '/student/profile', { token: employerToken });
  assert.equal(forbidden.status, 403);

  const res = await call('GET', '/student/profile', { token: studentToken });
  assert.equal(res.status, 200);
  assert.equal(res.data.completeness.pct, 0);
  assert.equal(res.data.isNew, true);
  assert.equal(res.data.profile.contactEmail, ctx.studentUser.email, 'email liên hệ mặc định = email đăng nhập');
  assert.equal(res.data.profile.contactSharePolicy, 'on_interview');
  assert.ok(res.data.completeness.missing.some((m) => m.key === 'skills' && m.benefit));
  ctx.version = res.data.profile.version;
});

test('Thông tin cơ bản / học vấn: kiểm tra ô, version, mức hoàn thiện cập nhật ngay', async () => {
  const noVersion = await call('PATCH', '/student/profile/basic', { token: studentToken, body: { fullName: 'A' } });
  assert.equal(noVersion.status, 422);

  const bad = await call('PATCH', '/student/profile/basic', {
    token: studentToken,
    body: { fullName: '', phone: '12345', contactEmail: 'x@', onlineProfileUrl: 'linkedin', version: ctx.version },
  });
  assert.equal(bad.status, 422);
  assert.ok(bad.body.fields.fullName && bad.body.fields.phone && bad.body.fields.contactEmail && bad.body.fields.onlineProfileUrl);

  const phone = `09${String(STAMP).slice(-8)}`;
  const okRes = await call('PATCH', '/student/profile/basic', {
    token: studentToken,
    body: { fullName: 'Nguyễn Kiểm Thử', phone, dateOfBirth: '2005-03-14', contactEmail: '', version: ctx.version },
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.data.profile.fullName, 'Nguyễn Kiểm Thử');
  assert.equal(okRes.data.completeness.pct, 15);
  assert.ok(!okRes.data.completeness.missing.some((m) => m.key === 'basic'));

  const stale = await call('PATCH', '/student/profile/education', { token: studentToken, body: { schoolName: 'X', major: 'Y', version: ctx.version } });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.code, 'VERSION_CONFLICT');

  const edu = await call('PATCH', '/student/profile/education', {
    token: studentToken,
    body: { schoolName: 'Trường Đại học Bách khoa Hà Nội', major: 'CNTT', version: okRes.data.profile.version },
  });
  assert.equal(edu.status, 200);
  assert.equal(edu.data.completeness.pct, 30);
  ctx.version = edu.data.profile.version;

  const schools = await call('GET', '/catalog/schools?q=bach khoa');
  assert.ok(schools.data.length >= 1 && schools.data.every((s) => typeof s.name === 'string'));
});

test('Kỹ năng: tối đa 20, mức 1–5', async () => {
  const tooMany = await call('PUT', '/student/profile/skills', {
    token: studentToken,
    body: { skills: ctx.skills.slice(0, 21).map((s) => ({ skillId: s.id })) },
  });
  assert.equal(tooMany.status, 422);

  const badLevel = await call('PUT', '/student/profile/skills', { token: studentToken, body: { skills: [{ skillId: ctx.skills[0].id, level: 9 }] } });
  assert.equal(badLevel.status, 422);

  const res = await call('PUT', '/student/profile/skills', {
    token: studentToken,
    body: { skills: [{ skillId: ctx.skills[0].id, level: 4 }, { skillId: ctx.skills[1].id, level: null }] },
  });
  assert.equal(res.status, 200);
  assert.deepEqual(res.data.skills.map((s) => [s.skillId, s.level]), [[ctx.skills[0].id, 4], [ctx.skills[1].id, null]]);
});

test('Kinh nghiệm: thêm, sửa, xoá; kiểm tra tháng', async () => {
  const bad = await call('POST', '/student/experiences', { token: studentToken, body: { role: 'Phục vụ', organization: 'Quán A', startMonth: '2025-06', endMonth: '2025-01' } });
  assert.equal(bad.status, 422);
  assert.ok(bad.body.fields.endMonth);

  const created = await call('POST', '/student/experiences', {
    token: studentToken,
    body: { role: 'Phục vụ', organization: 'Quán A', startMonth: '2025-06', isCurrent: true },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.created.endMonth, null);

  const updated = await call('PUT', `/student/experiences/${created.data.created.id}`, {
    token: studentToken,
    body: { role: 'Tình nguyện viên', organization: 'CLB', startMonth: '2024-01', endMonth: '2024-05' },
  });
  assert.equal(updated.data.experiences[0].role, 'Tình nguyện viên');

  const temp = await call('POST', '/student/experiences', { token: studentToken, body: { role: 'Tạm', organization: 'X', startMonth: '2023-01', endMonth: '2023-02' } });
  const removed = await call('DELETE', `/student/experiences/${temp.data.created.id}`, { token: studentToken });
  assert.equal(removed.data.experiences.length, 1);
});

test('CV: chỉ PDF; có đúng một CV mặc định; lưu trữ / khôi phục; tối đa 5', async () => {
  const notPdf = await upload(studentToken, 'cv', tinyPng, 'cv.png', 'image/png');
  assert.equal(notPdf.status, 422);
  assert.equal(notPdf.body.code, 'FILE_TYPE_NOT_ALLOWED');

  const employerCv = await upload(employerToken, 'cv', tinyPdf, 'cv.pdf', 'application/pdf');
  assert.equal(employerCv.status, 403, 'chỉ sinh viên tải CV');

  const files = [];
  for (let i = 0; i < 6; i += 1) {
    const f = await upload(studentToken, 'cv', tinyPdf, `CV số ${i + 1}.pdf`, 'application/pdf');
    assert.equal(f.status, 201);
    assert.equal(f.data.url, null, 'CV là tệp riêng tư');
    files.push(f.data);
  }

  const first = await call('POST', '/student/cvs', { token: studentToken, body: { fileId: files[0].id } });
  assert.equal(first.status, 201);
  assert.equal(first.data.created.title, 'CV số 1');
  assert.equal(first.data.created.isDefault, true, 'CV đầu tiên tự thành mặc định');

  const dup = await call('POST', '/student/cvs', { token: studentToken, body: { fileId: files[0].id } });
  assert.equal(dup.status, 422);

  let last;
  for (let i = 1; i < 5; i += 1) last = await call('POST', '/student/cvs', { token: studentToken, body: { fileId: files[i].id, title: `CV ${i + 1}` } });
  assert.equal(last.data.cvs.filter((c) => c.isDefault).length, 1);

  const sixth = await call('POST', '/student/cvs', { token: studentToken, body: { fileId: files[5].id } });
  assert.equal(sixth.status, 422);
  assert.equal(sixth.body.code, 'MAX_CVS');

  const defaultId = last.data.cvs.find((c) => c.isDefault).id;
  const archived = await call('POST', `/student/cvs/${defaultId}/archive`, { token: studentToken });
  assert.equal(archived.data.cvs.length, 4);
  assert.equal(archived.data.archivedCvs.length, 1);
  assert.equal(archived.data.cvs.filter((c) => c.isDefault).length, 1, 'lưu trữ CV mặc định → CV khác thành mặc định');

  const target = archived.data.cvs.find((c) => !c.isDefault);
  const renamed = await call('PATCH', `/student/cvs/${target.id}`, { token: studentToken, body: { title: 'CV phục vụ', isDefault: true } });
  const now = renamed.data.cvs.find((c) => c.id === target.id);
  assert.equal(now.title, 'CV phục vụ');
  assert.equal(now.isDefault, true);
  assert.equal(renamed.data.cvs.filter((c) => c.isDefault).length, 1);
  ctx.cvId = target.id;

  const restored = await call('POST', `/student/cvs/${defaultId}/restore`, { token: studentToken });
  assert.equal(restored.data.cvs.length, 5);
  const full = await call('POST', `/student/cvs/${restored.data.cvs.find((c) => c.id !== ctx.cvId).id}/archive`, { token: studentToken });
  ctx.archivedCvId = full.data.archivedCvs[0].id;

  const view = await call('GET', `/files/${files[0].id}/view-url`, { token: studentToken });
  assert.equal(view.status, 200);
});

test('Ảnh đại diện: chỉ nhận tệp avatar của chính mình', async () => {
  const avatar = await upload(studentToken, 'avatar', tinyPng, 'a.png', 'image/png');
  assert.equal(avatar.status, 201);
  assert.ok(avatar.data.url, 'ảnh đại diện công khai');
  const profile = (await call('GET', '/student/profile', { token: studentToken })).data.profile;
  const res = await call('PATCH', '/student/profile/basic', {
    token: studentToken,
    body: { fullName: profile.fullName, phone: profile.phone, avatarFileId: avatar.data.id, version: profile.version },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.profile.avatar.id, avatar.data.id);
});

test('Khu vực (quận/huyện) và ngành mong muốn; quyền riêng tư', async () => {
  const province = await call('PUT', '/student/preferences', { token: studentToken, body: { locationIds: [ctx.district.parentId], industryIds: [] } });
  assert.equal(province.status, 422);

  const res = await call('PUT', '/student/preferences', { token: studentToken, body: { locationIds: [ctx.district.id], industryIds: [ctx.industry.id] } });
  assert.equal(res.status, 200);
  assert.equal(res.data.preferredLocations[0].id, ctx.district.id);

  const bad = await call('PATCH', '/student/privacy', { token: studentToken, body: { contactSharePolicy: 'always' } });
  assert.equal(bad.status, 422);
  const privacy = await call('PATCH', '/student/privacy', { token: studentToken, body: { contactSharePolicy: 'on_apply' } });
  assert.equal(privacy.data.profile.contactSharePolicy, 'on_apply');
});

test('Ứng tuyển khi chưa có lịch rảnh → PROFILE_INCOMPLETE', async () => {
  const preview = await call('GET', `/jobs/${ctx.job.id}/apply-preview`, { token: studentToken });
  assert.deepEqual(preview.data.missingRequired, ['availability']);
  assert.equal(preview.data.match, null, 'thiếu lịch rảnh → không hiện điểm');

  const res = await call('POST', '/applications', { token: studentToken, body: { jobId: ctx.job.id, cvId: null } });
  assert.equal(res.status, 422);
  assert.equal(res.body.code, 'PROFILE_INCOMPLETE');
  assert.deepEqual(res.body.missing, ['availability']);
});

test('Lịch rảnh: chặn chồng lấn, nhận ca qua đêm đã tách, tính tổng giờ', async () => {
  const overlap = await call('PUT', '/student/availability', {
    token: studentToken,
    body: { slots: [{ dayOfWeek: 1, start: '18:00', end: '21:00' }, { dayOfWeek: 1, start: '20:00', end: '22:00' }] },
  });
  assert.equal(overlap.status, 422);
  assert.equal(overlap.body.code, 'OVERLAP');
  assert.equal(overlap.body.slots.length, 1);

  const reversed = await call('PUT', '/student/availability', { token: studentToken, body: { slots: [{ dayOfWeek: 2, start: '22:00', end: '02:00' }] } });
  assert.equal(reversed.status, 422);

  const res = await call('PUT', '/student/availability', {
    token: studentToken,
    body: {
      slots: [
        { dayOfWeek: 1, start: '18:00', end: '22:00' },
        { dayOfWeek: 3, start: '18:00', end: '22:00' },
        { dayOfWeek: 5, start: '22:00', end: '23:59' },
        { dayOfWeek: 6, start: '00:00', end: '02:00' },
        { dayOfWeek: 1, start: '22:00', end: '23:00' },
      ],
    },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.summary.totalMinutes, 4 * 60 + 4 * 60 + 2 * 60 + 2 * 60 + 60);
  assert.equal(res.data.summary.days, 4);
  assert.ok(res.data.updatedAt);
  assert.equal(res.data.isStale, false);
});

test('Điều kiện ứng tuyển và xem trước: độ khớp lịch, điểm phù hợp', async () => {
  const elig = await call('GET', `/jobs/${ctx.job.id}/apply-eligibility`, { token: studentToken });
  assert.equal(elig.data.state, 'eligible');

  const anon = await call('GET', `/jobs/${ctx.job.id}/apply-eligibility`);
  assert.equal(anon.status, 401);

  assert.equal((await call('GET', `/jobs/${ctx.closedJob.id}/apply-eligibility`, { token: studentToken })).data.state, 'closed');
  assert.equal((await call('GET', `/jobs/${ctx.expiredJob.id}/apply-eligibility`, { token: studentToken })).data.state, 'expired');

  const preview = await call('GET', `/jobs/${ctx.job.id}/apply-preview`, { token: studentToken });
  assert.equal(preview.status, 200);
  assert.deepEqual(preview.data.missingRequired, []);
  assert.equal(preview.data.overlap.totalSlots, 3);
  assert.equal(preview.data.overlap.matchedSlots, 2, 'rảnh T2, T4 18–22; T6 chỉ rảnh từ 22:00');
  assert.ok(preview.data.match && preview.data.match.total > 0);
  assert.equal(preview.data.match.skill, 100);
  assert.equal(preview.data.defaultCvId, ctx.cvId);
  assert.equal(preview.data.contactSharePolicy, 'on_apply');
});

test('Gửi đơn: Idempotency-Key gửi lại không tạo đơn thứ hai; đơn còn hiệu lực → ALREADY_APPLIED', async () => {
  const archived = await call('POST', '/applications', { token: studentToken, body: { jobId: ctx.job.id, cvId: ctx.archivedCvId } });
  assert.equal(archived.status, 422, 'không gửi kèm CV đã lưu trữ');

  const key = crypto.randomUUID();
  const body = { jobId: ctx.job.id, cvId: ctx.cvId, coverMessage: 'Em có thể bắt đầu ngay.' };
  const [a, b] = await Promise.all([
    call('POST', '/applications', { token: studentToken, body, headers: { 'Idempotency-Key': key } }),
    call('POST', '/applications', { token: studentToken, body, headers: { 'Idempotency-Key': key } }),
  ]);
  const statuses = [a.status, b.status].sort();
  assert.ok(statuses.includes(201), `một request tạo đơn (${statuses})`);
  assert.equal(a.data.applicationId, b.data.applicationId, 'cùng khoá → cùng một đơn');
  ctx.applicationId = a.data.applicationId;

  const retry = await call('POST', '/applications', { token: studentToken, body, headers: { 'Idempotency-Key': key } });
  assert.equal(retry.status, 200);
  assert.equal(retry.data.replayed, true);
  assert.equal(retry.data.applicationId, ctx.applicationId);

  const again = await call('POST', '/applications', { token: studentToken, body, headers: { 'Idempotency-Key': crypto.randomUUID() } });
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'ALREADY_APPLIED');
  assert.equal(again.body.applicationId, ctx.applicationId);

  const count = await prisma.application.count({ where: { jobPostId: ctx.job.id } });
  assert.equal(count, 1);

  const elig = await call('GET', `/jobs/${ctx.job.id}/apply-eligibility`, { token: studentToken });
  assert.equal(elig.data.state, 'already_applied');
  assert.equal(elig.data.applicationStatus, 'applied');

  const notification = await prisma.notification.findFirst({ where: { userId: ctx.employerUser.id, type: 'NEW_APPLICATION' } });
  assert.ok(notification, 'NTD nhận thông báo đơn mới');
});

test('Tin đã đóng → 410 JOB_CLOSED', async () => {
  const res = await call('POST', '/applications', { token: studentToken, body: { jobId: ctx.closedJob.id, cvId: null } });
  assert.equal(res.status, 410);
  assert.equal(res.body.code, 'JOB_CLOSED');
  assert.equal(res.body.reason, 'closed');
});

test('Thẻ tin công khai có applied / saved khi sinh viên đăng nhập', async () => {
  const res = await call('GET', `/jobs?q=${encodeURIComponent('kiem thu')}`, { token: studentToken });
  assert.equal(res.status, 200);
  assert.ok(res.data.appliedJobIds.includes(ctx.job.id));
  const card = res.data.items.find((c) => c.id === ctx.job.id);
  assert.equal(card.applied, true);

  const anon = await call('GET', `/jobs?q=${encodeURIComponent('kiem thu')}`);
  assert.equal(anon.data.appliedJobIds, undefined);
});

test('Bản chụp: sửa hồ sơ / sửa tin sau khi nộp không đổi đơn đã gửi', async () => {
  const profile = (await call('GET', '/student/profile', { token: studentToken })).data.profile;
  await call('PATCH', '/student/profile/basic', {
    token: studentToken,
    body: { fullName: 'Tên Mới Sau Khi Nộp', phone: profile.phone, avatarFileId: profile.avatar?.id ?? null, version: profile.version },
  });
  await prisma.jobPost.update({ where: { id: ctx.job.id }, data: { salaryMin: 40000, salaryMax: 45000 } });

  const res = await call('GET', `/student/applications/${ctx.applicationId}`, { token: studentToken });
  assert.equal(res.status, 200);
  assert.equal(res.data.snapshot.fullName, 'Nguyễn Kiểm Thử');
  assert.equal(res.data.snapshot.cv.id, ctx.cvId);
  assert.equal(res.data.snapshot.availability.length, 5);
  assert.equal(res.data.jobRevision.salaryMin, 25000);
  assert.equal(res.data.job.hasNewerRevision, true);
  assert.deepEqual(res.data.job.changedFields, ['salary']);
  assert.equal(res.data.application.coverMessage, 'Em có thể bắt đầu ngay.');
  assert.equal(res.data.contactVisibleToEmployer, true, 'on_apply');
  assert.deepEqual(res.data.allowedActions, ['withdraw']);
  assert.equal(res.data.history.length, 1);
  assert.equal(res.data.history[0].actor, 'student');
});

test('Đơn cần phản hồi lên đầu; chấm "Mới" tắt sau khi mở; từ phỏng vấn trở đi không rút được', async () => {
  const other = await call('POST', '/applications', { token: studentToken, body: { jobId: ctx.job2.id, cvId: null } });
  assert.equal(other.status, 201);
  ctx.application2Id = other.data.applicationId;

  // NTD mời phỏng vấn đơn thứ nhất (Đợt 3 sẽ có API; ở đây ghi trực tiếp)
  await prisma.$transaction([
    prisma.application.update({ where: { id: ctx.applicationId }, data: { status: 'INTERVIEWING', statusChangedAt: new Date(), version: { increment: 1 } } }),
    prisma.applicationHistory.create({ data: { applicationId: ctx.applicationId, fromStatus: 'SUBMITTED', toStatus: 'INTERVIEWING', actorRole: 'employer', actorName: 'Quán Thử' } }),
    prisma.interview.create({ data: { applicationId: ctx.applicationId, scheduledAt: new Date(Date.now() + 2 * 86_400_000), mode: 'OFFLINE', location: '1 Lê Lợi' } }),
  ]);

  const list = await call('GET', '/student/applications?tab=active', { token: studentToken });
  assert.equal(list.data.counts.active, 2);
  assert.equal(list.data.items[0].id, ctx.applicationId, 'đơn cần phản hồi ở đầu');
  assert.equal(list.data.items[0].needsAction, true);
  assert.equal(list.data.items[0].needsActionReason, 'interview_confirm');
  assert.equal(list.data.items[0].hasUnseenUpdate, true);
  assert.equal(list.data.items[1].hasUnseenUpdate, false, 'đơn tự nộp không tính là cập nhật mới');
  assert.equal(list.data.unseenCount, 1);

  const overview = await call('GET', '/student/overview', { token: studentToken });
  assert.equal(overview.data.unseenApplications, 1);

  const searched = await call('GET', `/student/applications?tab=active&q=${encodeURIComponent('pha che')}`, { token: studentToken });
  assert.deepEqual(searched.data.items.map((i) => i.id), [ctx.application2Id]);

  const seen = await call('POST', `/student/applications/${ctx.applicationId}/seen`, { token: studentToken });
  assert.equal(seen.status, 204);
  const after = await call('GET', '/student/applications?tab=active', { token: studentToken });
  assert.equal(after.data.items.find((i) => i.id === ctx.applicationId).hasUnseenUpdate, false);

  const detail = await call('GET', `/student/applications/${ctx.applicationId}`, { token: studentToken });
  assert.deepEqual(detail.data.allowedActions, []);
  assert.equal(detail.data.interview.mode, 'offline');
  assert.equal(detail.data.progress.reachedIndex, 2);

  const withdraw = await call('POST', `/student/applications/${ctx.applicationId}/withdraw`, { token: studentToken, body: { version: detail.data.application.version } });
  assert.equal(withdraw.status, 409);
  assert.equal(withdraw.body.code, 'TRANSITION_NOT_ALLOWED');
  assert.equal(withdraw.body.currentStatus, 'interviewing');
});

test('Rút hồ sơ → Đã rút, timeline có mục mới, rồi ứng tuyển lại được', async () => {
  const detail = await call('GET', `/student/applications/${ctx.application2Id}`, { token: studentToken });
  const stale = await call('POST', `/student/applications/${ctx.application2Id}/withdraw`, { token: studentToken, body: { version: detail.data.application.version + 5 } });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.code, 'VERSION_CONFLICT');

  const badReason = await call('POST', `/student/applications/${ctx.application2Id}/withdraw`, { token: studentToken, body: { reason: 'abc', version: detail.data.application.version } });
  assert.equal(badReason.status, 422);

  const res = await call('POST', `/student/applications/${ctx.application2Id}/withdraw`, {
    token: studentToken,
    body: { reason: 'schedule_changed', note: 'Đổi lịch học', version: detail.data.application.version },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.application.status, 'withdrawn');
  assert.equal(res.data.application.withdrawReason, 'Lịch học thay đổi — Đổi lịch học');
  assert.equal(res.data.history[0].toStatus, 'withdrawn');
  assert.equal(res.data.progress.ended, true);
  assert.deepEqual(res.data.allowedActions, ['reapply']);

  const elig = await call('GET', `/jobs/${ctx.job2.id}/apply-eligibility`, { token: studentToken });
  assert.equal(elig.data.state, 'can_reapply');
  assert.ok(elig.data.lastWithdrawnAt);

  const closedTab = await call('GET', '/student/applications?tab=closed', { token: studentToken });
  assert.equal(closedTab.data.items[0].status, 'withdrawn');

  const reapply = await call('POST', '/applications', { token: studentToken, body: { jobId: ctx.job2.id, cvId: null }, headers: { 'Idempotency-Key': crypto.randomUUID() } });
  assert.equal(reapply.status, 201);
  assert.notEqual(reapply.data.applicationId, ctx.application2Id);

  const old = await call('GET', `/student/applications/${ctx.application2Id}`, { token: studentToken });
  assert.deepEqual(old.data.allowedActions, [], 'đã có đơn mới → đơn cũ không còn nút Ứng tuyển lại');
});

test('Tiến trình: bỏ qua phỏng vấn, đã tuyển hiện liên hệ NTD', async () => {
  await prisma.application.update({ where: { id: ctx.applicationId }, data: { status: 'HIRED', statusChangedAt: new Date() } });
  const hired = await call('GET', `/student/applications/${ctx.applicationId}`, { token: studentToken });
  assert.equal(hired.data.application.status, 'hired');
  assert.ok(hired.data.employer.contact);
  assert.equal(hired.data.progress.reachedIndex, 4);

  const skipped = (await prisma.application.findFirst({ where: { jobPostId: ctx.job2.id, activeSlot: 1 } })).id;
  await prisma.$transaction([
    prisma.application.update({ where: { id: skipped }, data: { status: 'OFFERED', statusChangedAt: new Date() } }),
    prisma.applicationHistory.create({ data: { applicationId: skipped, fromStatus: 'SUBMITTED', toStatus: 'REVIEWING', actorRole: 'employer' } }),
    prisma.applicationHistory.create({ data: { applicationId: skipped, fromStatus: 'REVIEWING', toStatus: 'OFFERED', actorRole: 'employer' } }),
    prisma.jobOffer.create({ data: { applicationId: skipped, offeredSalary: 30000, salaryType: 'HOURLY', expiresAt: new Date(Date.now() + 86_400_000) } }),
  ]);
  const offered = await call('GET', `/student/applications/${skipped}`, { token: studentToken });
  assert.equal(offered.data.progress.skippedInterview, true);
  assert.equal(offered.data.application.skippedInterview, true);
  assert.equal(offered.data.offer.salary, 30000);
  assert.equal(offered.data.needsActionReason, 'offer_response');
});

test('Việc đã lưu: lưu idempotent, lọc, sắp hết hạn, bỏ lưu tin đã đóng', async () => {
  for (const job of [ctx.job, ctx.job2, ctx.closedJob, ctx.job2]) {
    const res = await call('PUT', `/student/saved-jobs/${job.id}`, { token: studentToken });
    assert.equal(res.status, 204);
  }
  const hidden = await makeJob('Tin bị ẩn kiểm thử', { status: 'HIDDEN' });
  assert.equal((await call('PUT', `/student/saved-jobs/${hidden.id}`, { token: studentToken })).status, 404);

  const expiring = await makeJob('Sắp hết hạn kiểm thử', { deadlineIn: 2 });
  await call('PUT', `/student/saved-jobs/${expiring.id}`, { token: studentToken });

  const ids = await call('GET', '/student/saved-jobs/ids', { token: studentToken });
  assert.equal(ids.data.length, 4);

  const all = await call('GET', '/student/saved-jobs', { token: studentToken });
  assert.equal(all.data.totalAll, 4);
  assert.equal(all.data.expiringCount, 1);
  assert.equal(all.data.closedCount, 1);
  const appliedItem = all.data.items.find((i) => i.job.id === ctx.job.id);
  assert.equal(appliedItem.applied, true);
  assert.ok(appliedItem.applicationId);

  const exp = await call('GET', '/student/saved-jobs?filter=expiring', { token: studentToken });
  assert.deepEqual(exp.data.items.map((i) => i.job.id), [expiring.id]);

  const byDeadline = await call('GET', '/student/saved-jobs?sort=deadline', { token: studentToken });
  assert.equal(byDeadline.data.items[0].job.id, expiring.id);
  assert.equal(byDeadline.data.items.at(-1).jobState, 'closed');

  const search = await call('GET', `/student/saved-jobs?q=${encodeURIComponent('pha chế')}`, { token: studentToken });
  assert.deepEqual(search.data.items.map((i) => i.job.id), [ctx.job2.id]);

  const cards = await call('GET', `/jobs?q=${encodeURIComponent('kiem thu')}`, { token: studentToken });
  assert.ok(cards.data.savedJobIds.includes(ctx.job2.id));

  const bulk = await call('POST', '/student/saved-jobs/bulk-delete', { token: studentToken, body: { filter: 'closed' } });
  assert.deepEqual(bulk.data, { removed: 1, jobIds: [ctx.closedJob.id] });

  assert.equal((await call('DELETE', `/student/saved-jobs/${ctx.job2.id}`, { token: studentToken })).status, 204);
  assert.equal((await call('DELETE', `/student/saved-jobs/${ctx.job2.id}`, { token: studentToken })).status, 204, 'gọi lại không lỗi');
  assert.equal((await call('PUT', `/student/saved-jobs/${ctx.job2.id}`, { token: studentToken })).status, 204, 'Hoàn tác');

  const many = await call('POST', '/student/saved-jobs/bulk-delete', { token: studentToken, body: { jobIds: [ctx.job.id, ctx.job2.id] } });
  assert.equal(many.data.removed, 2);
});
