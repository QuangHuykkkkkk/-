/**
 * Kiểm thử chức năng quản trị — chạy với CSDL thật (MySQL trong .env), cần đã chạy seed.
 *   npm run test:admin
 * Tự tạo dữ liệu tạm *@admintest.local và xoá sau khi chạy xong.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import app from '../src/app.js';
import { signAccessToken } from '../src/utils/jwt.js';

process.env.SMTP_HOST = '';

const prisma = new PrismaClient();
const DOMAIN = '@admintest.local';
let server;
let base;
let admin;
let employer;
let students;
let meta;
let jobId;

const call = async (method, url, { token, json } = {}) => {
  const res = await fetch(`${base}/api/v1${url}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(json && { 'Content-Type': 'application/json' }) },
    body: json ? JSON.stringify(json) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};

const createUser = async (roleCode, name, extra = {}) => {
  const role = await prisma.role.findUnique({ where: { code: roleCode } });
  const user = await prisma.user.create({
    data: {
      email: `${name}-${Date.now()}${DOMAIN}`,
      passwordHash: 'x',
      roleId: role.id,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
      ...extra,
    },
    include: { employerProfile: true },
  });
  return { ...user, token: signAccessToken({ sub: user.id, role: roleCode.toLowerCase() }) };
};

const inDays = (days) => new Date(Date.now() + 7 * 3600 * 1000 + days * 86400000).toISOString().slice(0, 10);

const postJob = async (title) => {
  const res = await call('POST', '/employers/me/jobs', {
    token: employer.token,
    json: {
      submit: true,
      title,
      industryId: meta.industries[0].id,
      locationId: meta.provinces[0].id,
      address: '12 Lê Lợi, Phường Bến Thành',
      salaryType: 'hourly',
      salaryMin: 25000,
      isScheduleFlexible: true,
      description: 'Hỗ trợ bán hàng tại cửa hàng, sắp xếp hàng hoá, tư vấn khách hàng. Được hướng dẫn từ đầu, phù hợp sinh viên.',
      deadline: inDays(10),
    },
  });
  assert.equal(res.body.data.status, 'open', JSON.stringify(res.body));
  return res.body.data.id;
};

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://localhost:${server.address().port}`;
  admin = await createUser('ADMIN', 'admin', { fullName: 'Admin Test' });
  employer = await createUser('EMPLOYER', 'ntd', {
    employerProfile: {
      create: {
        companyName: 'Cửa Hàng Test Admin',
        employerType: 'STORE',
        contactName: 'Chủ',
        contactPhone: '0912345678',
        address: '12 Lê Lợi',
        verificationStatus: 'VERIFIED',
        verifiedAt: new Date(),
      },
    },
  });
  students = [];
  for (const n of [1, 2, 3]) students.push(await createUser('STUDENT', `sv${n}`, { studentProfile: { create: {} } }));
  meta = (await call('GET', '/jobs/meta')).body.data;
  jobId = await postJob('Nhân viên bán hàng cửa hàng test');
});

after(async () => {
  await prisma.adminAuditLog.deleteMany({ where: { OR: [{ actor: { email: { endsWith: DOMAIN } } }, { summary: { contains: 'admintest' } }, { summary: { contains: 'Test Admin' } }, { summary: { contains: 'test-category' } }] } });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await prisma.industry.deleteMany({ where: { name: { startsWith: 'test-category' } } });
  await prisma.$disconnect();
  server.closeAllConnections();
  server.close();
});

test('quyền: chỉ admin gọi được API quản trị', async () => {
  for (const url of ['/admin/dashboard/overview', '/admin/users', '/admin/reports', '/admin/categories/skills', '/admin/audit-logs']) {
    assert.equal((await call('GET', url, { token: employer.token })).status, 403, url);
    assert.equal((await call('GET', url)).status, 401, url);
  }
});

test('dashboard: tổng quan, việc cần xử lý, chuỗi theo ngày, phân bổ', async () => {
  const overview = await call('GET', '/admin/dashboard/overview', { token: admin.token });
  assert.equal(overview.status, 200);
  assert.ok(overview.body.data.users.total >= 5);
  assert.ok(overview.body.data.jobs.published >= 1);
  const pending = await call('GET', '/admin/dashboard/pending', { token: admin.token });
  assert.deepEqual(Object.keys(pending.body.data).sort(), ['jobs', 'reports', 'verifications']);
  const series = await call('GET', '/admin/dashboard/timeseries?days=7', { token: admin.token });
  assert.equal(series.body.data.series.length, 7);
  assert.ok(series.body.data.series.at(-1).users >= 5, 'người dùng tạo hôm nay nằm ở ngày cuối');
  const breakdown = await call('GET', '/admin/dashboard/breakdown', { token: admin.token });
  assert.ok(breakdown.body.data.openJobsByIndustry.length >= 1);
});

test('người dùng: tìm kiếm, tạo admin, đổi vai trò, không tự khoá / tự đổi vai trò', async () => {
  const list = await call('GET', `/admin/users?q=${encodeURIComponent('Cửa Hàng Test Admin')}`, { token: admin.token });
  assert.ok(list.body.data.items.some((u) => u.id === employer.id));
  const students2 = await call('GET', '/admin/users?role=student&q=admintest', { token: admin.token });
  assert.equal(students2.body.data.items.length, 3);

  const weak = await call('POST', '/admin/users', { token: admin.token, json: { email: `x${DOMAIN}`, password: 'abc', fullName: 'X' } });
  assert.equal(weak.status, 400);
  const created = await call('POST', '/admin/users', {
    token: admin.token,
    json: { email: `admin2-${Date.now()}${DOMAIN}`, password: 'MatKhau12345', fullName: 'Admin Hai' },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.role, 'admin');
  assert.equal(created.body.data.status, 'active');

  const role = await call('POST', `/admin/users/${created.body.data.id}/role`, { token: admin.token, json: { role: 'student' } });
  assert.equal(role.body.data.role, 'student');
  const profile = await prisma.studentProfile.findUnique({ where: { userId: created.body.data.id } });
  assert.ok(profile, 'tạo hồ sơ sinh viên khi chuyển sang sinh viên');

  assert.equal((await call('POST', `/admin/users/${admin.id}/lock`, { token: admin.token, json: { reason: 'Thử tự khoá' } })).status, 409);
  assert.equal((await call('POST', `/admin/users/${admin.id}/role`, { token: admin.token, json: { role: 'student' } })).status, 409);

  const detail = await call('GET', `/admin/users/${employer.id}`, { token: admin.token });
  assert.equal(detail.body.data.employer.companyName, 'Cửa Hàng Test Admin');
  assert.equal(detail.body.data.employer.jobs.published, 1);
});

test('báo cáo: không trùng, không tự báo cáo; 3 người báo cáo → tin tự tạm gỡ', async () => {
  const body = { targetType: 'job', targetId: jobId, reason: 'scam', description: 'Yêu cầu chuyển khoản phí đồng phục trước khi đi làm.' };
  const first = await call('POST', '/reports', { token: students[0].token, json: body });
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.equal((await call('POST', '/reports', { token: students[0].token, json: body })).status, 409, 'không báo cáo trùng');
  assert.equal((await call('POST', '/reports', { token: employer.token, json: body })).status, 409, 'không tự báo cáo tin của mình');
  assert.equal((await call('POST', '/reports', { token: students[1].token, json: { ...body, description: 'ngắn' } })).status, 400);

  await call('POST', '/reports', { token: students[1].token, json: body });
  assert.equal((await prisma.jobPost.findUnique({ where: { id: jobId } })).status, 'PUBLISHED');
  await call('POST', '/reports', { token: students[2].token, json: body });
  const job = await prisma.jobPost.findUnique({ where: { id: jobId } });
  assert.equal(job.status, 'PENDING', 'tin tự tạm gỡ khi đủ 3 người báo cáo');
  assert.ok(job.moderationFlags.some((f) => f.key === 'user_reports'));

  const mine = await call('GET', '/reports/mine', { token: students[0].token });
  assert.equal(mine.body.data[0].status, 'pending');
});

test('xử lý báo cáo: nhận xử lý → xác nhận vi phạm (ẩn tin + khoá NTD, chặn ngay) / không vi phạm', async () => {
  const list = await call('GET', '/admin/reports?status=pending&targetType=job', { token: admin.token });
  const ours = list.body.data.items.filter((r) => r.job?.id === jobId);
  assert.equal(ours.length, 3);

  const detail = await call('GET', `/admin/reports/${ours[0].id}`, { token: admin.token });
  assert.equal(detail.body.data.related.length, 2);

  assert.equal((await call('POST', `/admin/reports/${ours[0].id}/review`, { token: admin.token })).body.data.status, 'reviewing');

  // Nhà tuyển dụng vẫn đang dùng được trước khi bị khoá
  assert.equal((await call('GET', '/employers/me/jobs', { token: employer.token })).status, 200);
  const resolved = await call('POST', `/admin/reports/${ours[0].id}/resolve`, {
    token: admin.token,
    json: { note: 'Xác nhận thu phí của ứng viên', hideJob: true, lockEmployer: true },
  });
  assert.equal(resolved.status, 200, JSON.stringify(resolved.body));
  assert.deepEqual(resolved.body.data.actions.sort(), ['hide_job', 'lock_employer']);
  assert.equal((await prisma.jobPost.findUnique({ where: { id: jobId } })).status, 'HIDDEN');
  const blocked = await call('GET', '/employers/me/jobs', { token: employer.token });
  assert.equal(blocked.status, 403, 'token cũ của NTD bị chặn ngay sau khi khoá');
  assert.equal(blocked.body.code, 'ACCOUNT_LOCKED');

  const dismissed = await call('POST', `/admin/reports/${ours[1].id}/dismiss`, { token: admin.token, json: { note: 'Trùng báo cáo đã xử lý' } });
  assert.equal(dismissed.body.data.status, 'dismissed');
  assert.equal((await call('POST', `/admin/reports/${ours[1].id}/dismiss`, { token: admin.token, json: { note: 'Lần nữa' } })).status, 409);

  const notice = await prisma.notification.findFirst({ where: { userId: students[0].id, type: 'REPORT_UPDATED' } });
  assert.ok(notice, 'người báo cáo nhận thông báo kết quả');

  // Mở khoá
  const unlocked = await call('POST', `/admin/users/${employer.id}/unlock`, { token: admin.token });
  assert.equal(unlocked.body.data.status, 'active');
  assert.equal((await call('GET', '/employers/me/jobs', { token: employer.token })).status, 200);
});

test('khoá NTD → tin không còn hiện công khai', async () => {
  const id = await postJob('Phụ kho cuối tuần test');
  assert.equal((await call('GET', `/jobs/${id}`)).status, 200);
  const locked = await call('POST', `/admin/users/${employer.id}/lock`, { token: admin.token, json: { reason: 'Kiểm thử khoá' } });
  assert.equal(locked.body.data.status, 'locked');
  assert.equal((await call('GET', `/jobs/${id}`)).status, 404);
  await call('POST', `/admin/users/${employer.id}/unlock`, { token: admin.token });
  assert.equal((await call('GET', `/jobs/${id}`)).status, 200);
});

test('danh mục: thêm, trùng tên, sửa, ngừng dùng, không xoá được khi đang dùng', async () => {
  const name = `test-category ${Date.now()}`;
  const created = await call('POST', '/admin/categories/industries', { token: admin.token, json: { name, description: 'Thử' } });
  assert.equal(created.status, 201);
  const id = created.body.data.id;
  assert.equal((await call('POST', '/admin/categories/industries', { token: admin.token, json: { name } })).status, 409);

  const renamed = await call('PUT', `/admin/categories/industries/${id}`, { token: admin.token, json: { name: `${name} mới`, isActive: false } });
  assert.equal(renamed.body.data.isActive, false);
  assert.ok(!(await call('GET', '/jobs/meta')).body.data.industries.some((i) => i.id === id), 'ngành ngừng dùng không hiện khi đăng tin');

  const used = meta.industries[0].id;
  assert.equal((await call('DELETE', `/admin/categories/industries/${used}`, { token: admin.token })).status, 409);
  assert.equal((await call('DELETE', `/admin/categories/industries/${id}`, { token: admin.token })).status, 204);

  const skills = await call('GET', '/admin/categories/skills', { token: admin.token });
  assert.ok(skills.body.data.length >= 30);
  const provinces = await call('GET', '/admin/categories/locations', { token: admin.token });
  assert.equal(provinces.body.data.length, 34);
});

test('nhật ký: ghi lại mọi thao tác admin, lọc theo nhóm', async () => {
  const all = await call('GET', `/admin/audit-logs?actorId=${admin.id}&pageSize=100`, { token: admin.token });
  const actions = all.body.data.items.map((l) => l.action);
  for (const action of ['user.create_admin', 'user.change_role', 'user.lock', 'user.unlock', 'report.review', 'report.resolve', 'report.dismiss', 'category.create', 'category.update', 'category.delete']) {
    assert.ok(actions.includes(action), action);
  }
  const users = await call('GET', `/admin/audit-logs?action=user&actorId=${admin.id}`, { token: admin.token });
  assert.ok(users.body.data.items.every((l) => l.action.startsWith('user.')));
  const auto = await prisma.adminAuditLog.findFirst({ where: { action: 'job.auto_escalate', targetId: jobId } });
  assert.ok(auto, 'ghi nhật ký khi hệ thống tự tạm gỡ tin');
  await prisma.adminAuditLog.deleteMany({ where: { targetType: 'job', targetId: jobId } });
});
