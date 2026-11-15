/**
 * Kiểm thử đăng tin tuyển dụng — chạy với CSDL thật (MySQL trong .env), cần đã chạy seed.
 *   npm run test:jobs
 * Tự tạo tài khoản tạm *@jobtest.local và xoá sau khi chạy xong.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import app from '../src/app.js';
import { signAccessToken } from '../src/utils/jwt.js';

process.env.SMTP_HOST = '';

const prisma = new PrismaClient();
const DOMAIN = '@jobtest.local';
let server;
let base;
let verified;
let unverified;
let admin;
let meta;

const call = async (method, url, { token, json } = {}) => {
  const res = await fetch(`${base}/api/v1${url}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(json && { 'Content-Type': 'application/json' }) },
    body: json ? JSON.stringify(json) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};

const createUser = async (roleCode, name, profile) => {
  const role = await prisma.role.findUnique({ where: { code: roleCode } });
  const user = await prisma.user.create({
    data: {
      email: `${name}-${Date.now()}${DOMAIN}`,
      passwordHash: 'x',
      roleId: role.id,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
      ...(profile && { employerProfile: { create: profile } }),
    },
    include: { employerProfile: true },
  });
  return { ...user, token: signAccessToken({ sub: user.id, role: roleCode.toLowerCase() }) };
};

const inDays = (days) => new Date(Date.now() + 7 * 3600 * 1000 + days * 86400000).toISOString().slice(0, 10);

/** Tin hợp lệ, nội dung sạch */
const goodJob = (overrides = {}) => ({
  title: 'Phục vụ quán cà phê ca tối',
  industryId: meta.industries[0].id,
  vacancies: 3,
  workArrangement: 'onsite',
  locationId: meta.provinces.find((p) => p.name === 'TP. Hồ Chí Minh').id,
  address: '12 Lê Lợi, Phường Bến Thành',
  salaryType: 'hourly',
  salaryMin: 25000,
  salaryMax: 30000,
  isScheduleFlexible: false,
  schedules: [
    { dayOfWeek: 1, start: '18:00', end: '22:00' },
    { dayOfWeek: 6, start: '08:00', end: '12:00' },
  ],
  description:
    'Phục vụ khách tại quán, ghi món, dọn bàn, hỗ trợ pha chế khi đông khách. Được đào tạo từ đầu, môi trường thân thiện, phù hợp sinh viên.',
  requirements: 'Sinh viên năm 1–4, nhanh nhẹn, giao tiếp tốt.',
  benefits: 'Thưởng lễ Tết, được ăn tại quán, lương trả mỗi tuần.',
  skills: [{ skillId: meta.skills[0].id, isRequired: true }],
  deadline: inDays(20),
  submit: true,
  ...overrides,
});

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://localhost:${server.address().port}`;
  const profile = (name, status) => ({
    companyName: name,
    employerType: 'STORE',
    contactName: 'Chủ quán',
    contactPhone: '0912345678',
    address: '12 Lê Lợi',
    verificationStatus: status,
    ...(status === 'VERIFIED' && { verifiedAt: new Date() }),
  });
  verified = await createUser('EMPLOYER', 'verified', profile('Cà Phê Sáng Test', 'VERIFIED'));
  unverified = await createUser('EMPLOYER', 'unverified', profile('Quán Chưa Xác Minh', 'UNVERIFIED'));
  admin = await createUser('ADMIN', 'admin');
  meta = (await call('GET', '/jobs/meta')).body.data;
});

after(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await prisma.$disconnect();
  server.closeAllConnections();
  server.close();
});

test('danh mục: 34 tỉnh/thành, ngành nghề, kỹ năng, lương tối thiểu', async () => {
  assert.equal(meta.provinces.length, 34);
  assert.ok(meta.industries.length > 0 && meta.skills.length > 0);
  assert.equal(meta.limits.minWage.HOURLY, 17800);
});

test('chưa xác minh: lưu nháp được, gửi đăng bị chặn 403', async () => {
  const draft = await call('POST', '/employers/me/jobs', { token: unverified.token, json: { title: 'Bán hàng' } });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  assert.equal(draft.body.data.status, 'draft');

  const submit = await call('POST', '/employers/me/jobs', { token: unverified.token, json: goodJob() });
  assert.equal(submit.status, 403);
  assert.equal(submit.body.code, 'EMPLOYER_NOT_VERIFIED');

  const submitDraft = await call('POST', `/employers/me/jobs/${draft.body.data.id}/submit`, { token: unverified.token });
  assert.equal(submitDraft.status, 403);
});

test('kiểm tra dữ liệu: dưới lương tối thiểu, hạn nộp quá khứ, ca trùng giờ, thiếu mô tả → 400', async () => {
  const res = await call('POST', '/employers/me/jobs', {
    token: verified.token,
    json: goodJob({
      salaryMin: 10000,
      deadline: inDays(-1),
      description: 'ngắn',
      schedules: [
        { dayOfWeek: 1, start: '18:00', end: '22:00' },
        { dayOfWeek: 1, start: '20:00', end: '23:00' },
      ],
    }),
  });
  assert.equal(res.status, 400);
  for (const field of ['salaryMin', 'deadline', 'description', 'schedules']) assert.ok(res.body.errors[field], field);
  assert.match(res.body.errors.salaryMin, /lương tối thiểu/);

  const reversed = await call('POST', '/employers/me/jobs', {
    token: verified.token,
    json: goodJob({ schedules: [{ dayOfWeek: 2, start: '22:00', end: '18:00' }] }),
  });
  assert.match(reversed.body.errors.schedules, /kết thúc phải sau/);
});

test('tin sạch của đơn vị đã xác minh → đăng ngay, hiện trên trang tìm việc', async () => {
  const res = await call('POST', '/employers/me/jobs', { token: verified.token, json: goodJob() });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const job = res.body.data;
  assert.equal(job.status, 'open');
  assert.equal(job.autoApproved, true);
  assert.equal(job.scheduleSummary, 'T2 18:00–22:00 · T7 08:00–12:00');
  assert.equal(job.slug, 'phuc-vu-quan-ca-phe-ca-toi');

  const list = await call('GET', `/jobs?q=cà phê ca tối&days=6&locationId=${job.locationId}`);
  assert.ok(list.body.data.items.some((item) => item.id === job.id));
  const otherDay = await call('GET', '/jobs?q=cà phê ca tối&days=3');
  assert.ok(!otherDay.body.data.items.some((item) => item.id === job.id), 'lọc theo ngày làm');

  const detail = await call('GET', `/jobs/${job.slug}-${job.id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.employer.name, 'Cà Phê Sáng Test');
  assert.ok(detail.body.data.employer.verifiedAt);
  assert.equal(detail.body.data.moderationFlags, undefined, 'không lộ thông tin kiểm duyệt ra ngoài');
});

test('nội dung có dấu hiệu lừa đảo → chờ kiểm duyệt, không hiện công khai; admin duyệt → đăng', async () => {
  const check = await call('POST', '/employers/me/jobs/check', {
    token: verified.token,
    json: goodJob({ description: `${goodJob().description} Ứng viên vui lòng đặt cọc 200k tiền đồng phục. Liên hệ Zalo 0912 345 678.` }),
  });
  assert.equal(check.body.data.riskLevel, 'high');
  assert.ok(check.body.data.flags.some((f) => f.key === 'external_contact'));
  assert.equal(check.body.data.willAutoPublish, false);

  const res = await call('POST', '/employers/me/jobs', {
    token: verified.token,
    json: goodJob({ title: 'Nhân viên kho đặt cọc', description: `${goodJob().description} Cần đặt cọc 200k.` }),
  });
  assert.equal(res.body.data.status, 'pending_review');
  assert.equal(res.body.data.riskLevel, 'high');
  const id = res.body.data.id;

  assert.equal((await call('GET', `/jobs/${id}`)).status, 404, 'tin chờ duyệt không hiện công khai');

  const queue = await call('GET', '/admin/jobs?status=pending_review', { token: admin.token });
  assert.ok(queue.body.data.items.some((item) => item.id === id && item.flagCount > 0));
  const adminNotice = await prisma.notification.findFirst({ where: { userId: admin.id, link: `/admin/kiem-duyet-tin/${id}` } });
  assert.ok(adminNotice, 'admin nhận thông báo');

  const approve = await call('POST', `/admin/jobs/${id}/approve`, { token: admin.token });
  assert.equal(approve.body.data.status, 'open');
  assert.equal((await call('POST', `/admin/jobs/${id}/approve`, { token: admin.token })).status, 409);
  assert.equal((await call('GET', `/jobs/${id}`)).status, 200);
  const notice = await prisma.notification.findFirst({ where: { userId: verified.id, type: 'JOB_POST_REVIEWED' } });
  assert.ok(notice, 'nhà tuyển dụng nhận thông báo');
});

test('admin từ chối → sửa thành nháp → gửi lại; ẩn / khôi phục tin vi phạm', async () => {
  const created = await call('POST', '/employers/me/jobs', {
    token: verified.token,
    json: goodJob({ title: 'Cộng tác viên làm nhiệm vụ online', description: `${goodJob().description} Làm nhiệm vụ tăng tương tác.` }),
  });
  const id = created.body.data.id;
  assert.equal(created.body.data.status, 'pending_review');

  assert.equal((await call('POST', `/admin/jobs/${id}/reject`, { token: admin.token, json: { reason: 'x' } })).status, 400);
  const rejected = await call('POST', `/admin/jobs/${id}/reject`, { token: admin.token, json: { reason: 'Nội dung có dấu hiệu lừa đảo' } });
  assert.equal(rejected.body.data.status, 'rejected');

  const mine = await call('GET', `/employers/me/jobs/${id}`, { token: verified.token });
  assert.equal(mine.body.data.rejectionReason, 'Nội dung có dấu hiệu lừa đảo');

  const edited = await call('PUT', `/employers/me/jobs/${id}`, { token: verified.token, json: goodJob({ title: 'Phụ bếp nhà hàng buổi trưa', submit: false }) });
  assert.equal(edited.body.data.status, 'draft');
  const resubmit = await call('POST', `/employers/me/jobs/${id}/submit`, { token: verified.token });
  assert.equal(resubmit.body.data.status, 'open');

  const hidden = await call('POST', `/admin/jobs/${id}/hide`, { token: admin.token, json: { reason: 'Bị nhiều sinh viên báo cáo' } });
  assert.equal(hidden.body.data.status, 'hidden');
  assert.equal((await call('GET', `/jobs/${id}`)).status, 404);
  assert.equal((await call('PUT', `/employers/me/jobs/${id}`, { token: verified.token, json: goodJob() })).status, 409);
  const restored = await call('POST', `/admin/jobs/${id}/restore`, { token: admin.token });
  assert.equal(restored.body.data.status, 'open');
});

test('vòng đời: tạm dừng / mở lại / sửa có SĐT → chờ duyệt / đóng / nhân bản / xoá', async () => {
  const id = (await call('POST', '/employers/me/jobs', { token: verified.token, json: goodJob({ title: 'Thu ngân siêu thị cuối tuần' }) })).body.data.id;

  const paused = await call('POST', `/employers/me/jobs/${id}/pause`, { token: verified.token });
  assert.equal(paused.body.data.status, 'paused');
  const publicList = await call('GET', '/jobs?q=Thu ngân siêu thị cuối tuần');
  assert.ok(!publicList.body.data.items.some((item) => item.id === id), 'tin tạm dừng không có trong danh sách');
  assert.equal((await call('POST', `/employers/me/jobs/${id}/resume`, { token: verified.token })).body.data.status, 'open');

  const withPhone = await call('PUT', `/employers/me/jobs/${id}`, {
    token: verified.token,
    json: goodJob({ title: 'Thu ngân siêu thị cuối tuần', description: `${goodJob().description} Gọi ngay 0987654321.` }),
  });
  assert.equal(withPhone.body.data.status, 'pending_review');
  const clean = await call('PUT', `/employers/me/jobs/${id}`, { token: verified.token, json: goodJob({ title: 'Thu ngân siêu thị cuối tuần' }) });
  assert.equal(clean.body.data.status, 'open', 'sửa lại sạch → tự đăng lại');

  assert.equal((await call('DELETE', `/employers/me/jobs/${id}`, { token: verified.token })).status, 409, 'không xoá tin đã đăng');
  assert.equal((await call('POST', `/employers/me/jobs/${id}/close`, { token: verified.token })).body.data.status, 'closed');

  const copy = await call('POST', `/employers/me/jobs/${id}/duplicate`, { token: verified.token });
  assert.equal(copy.status, 201);
  assert.equal(copy.body.data.status, 'draft');
  assert.match(copy.body.data.title, /bản sao/);
  assert.equal(copy.body.data.schedules.length, 2);
  assert.equal(copy.body.data.deadlineDate, null);
  assert.equal((await call('DELETE', `/employers/me/jobs/${copy.body.data.id}`, { token: verified.token })).status, 204);
});

test('tự đóng tin hết hạn; tin của đơn vị mất xác minh không hiện công khai', async () => {
  const id = (await call('POST', '/employers/me/jobs', { token: verified.token, json: goodJob({ title: 'Gia sư Toán lớp 9 buổi tối' }) })).body.data.id;
  await prisma.jobPost.update({ where: { id }, data: { deadline: new Date(Date.now() - 1000) } });
  const list = await call('GET', '/employers/me/jobs?status=closed', { token: verified.token });
  assert.ok(list.body.data.items.some((item) => item.id === id));
  assert.ok(list.body.data.counts.closed >= 1);

  const live = (await call('POST', '/employers/me/jobs', { token: verified.token, json: goodJob({ title: 'Nhân viên sự kiện cuối tuần' }) })).body.data;
  assert.equal((await call('GET', `/jobs/${live.id}`)).status, 200);
  await prisma.employerProfile.update({ where: { id: verified.employerProfile.id }, data: { verificationStatus: 'UNVERIFIED' } });
  assert.equal((await call('GET', `/jobs/${live.id}`)).status, 404);
  await prisma.employerProfile.update({ where: { id: verified.employerProfile.id }, data: { verificationStatus: 'VERIFIED' } });
});

test('quyền: sinh viên/khách không dùng được API nhà tuyển dụng, NTD không sửa tin của người khác', async () => {
  const id = (await call('POST', '/employers/me/jobs', { token: verified.token, json: goodJob({ title: 'Trợ giảng tiếng Anh' }) })).body.data.id;
  assert.equal((await call('GET', `/employers/me/jobs/${id}`, { token: unverified.token })).status, 404);
  assert.equal((await call('GET', '/employers/me/jobs')).status, 401);
  assert.equal((await call('GET', '/admin/jobs', { token: verified.token })).status, 403);
});
