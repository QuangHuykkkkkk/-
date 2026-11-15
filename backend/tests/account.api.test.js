/**
 * Kiểm thử trang Tài khoản + trang doanh nghiệp công khai — chạy với CSDL thật (MySQL trong .env), cần đã chạy seed.
 *   npm run test:account
 * Tự tạo dữ liệu tạm *@accounttest.local và xoá sau khi chạy xong.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import app from '../src/app.js';

process.env.SMTP_HOST = '';

const prisma = new PrismaClient();
const DOMAIN = '@accounttest.local';
const PASSWORD = 'MatKhau12345';
let server;
let base;
let email;
let verifiedEmployerId;
let unverifiedEmployerId;

/** Gọi API; cookie = chuỗi "refreshToken=..." của một phiên */
const call = async (method, url, { token, json, cookie } = {}) => {
  const res = await fetch(`${base}/api/v1${url}`, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(json && { 'Content-Type': 'application/json' }),
      ...(cookie && { Cookie: cookie }),
    },
    body: json ? JSON.stringify(json) : undefined,
  });
  const text = await res.text();
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, body: text ? JSON.parse(text) : null, cookie: setCookie ? setCookie.split(';')[0] : null };
};

/** Đăng nhập thật → { token, cookie } (mỗi lần = một thiết bị / phiên) */
const login = async (password = PASSWORD) => {
  const res = await call('POST', '/auth/login', { json: { email, password } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return { token: res.body.data.accessToken, cookie: res.cookie };
};

const makeEmployer = async (name, status) => {
  const role = await prisma.role.findUnique({ where: { code: 'EMPLOYER' } });
  const user = await prisma.user.create({
    data: {
      email: `${name}-${Date.now()}${DOMAIN}`,
      passwordHash: 'x',
      roleId: role.id,
      status: 'ACTIVE',
      employerProfile: {
        create: {
          companyName: `Công Ty ${name} Accounttest`,
          employerType: 'COMPANY',
          description: 'Giới thiệu công ty',
          verificationStatus: status,
          verifiedAt: status === 'VERIFIED' ? new Date() : null,
        },
      },
    },
    include: { employerProfile: true },
  });
  return user.employerProfile.id;
};

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://localhost:${server.address().port}`;
  email = `ntd-${Date.now()}${DOMAIN}`;
  const role = await prisma.role.findUnique({ where: { code: 'EMPLOYER' } });
  await prisma.user.create({
    data: { email, passwordHash: await bcrypt.hash(PASSWORD, 10), roleId: role.id, status: 'ACTIVE', emailVerifiedAt: new Date() },
  });
  verifiedEmployerId = await makeEmployer('Verified', 'VERIFIED');
  unverifiedEmployerId = await makeEmployer('Pending', 'PENDING');
});

after(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await prisma.$disconnect();
  server.closeAllConnections();
  server.close();
});

test('tài khoản: cần đăng nhập, xem và cập nhật họ tên / số điện thoại', async () => {
  assert.equal((await call('GET', '/auth/account')).status, 401);
  const { token } = await login();
  const me = await call('GET', '/auth/account', { token });
  assert.equal(me.status, 200);
  assert.equal(me.body.data.email, email);
  assert.equal(me.body.data.role, 'employer');
  assert.ok(me.body.data.activeSessions >= 1);

  const bad = await call('PUT', '/auth/account', { token, json: { phone: '12345' } });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.errors?.phone ?? bad.body.error?.errors?.phone ?? JSON.stringify(bad.body).includes('phone'));

  const saved = await call('PUT', '/auth/account', { token, json: { fullName: 'Nguyễn Văn Test', phone: '+84 912 000 111' } });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.body.data.fullName, 'Nguyễn Văn Test');
  assert.equal(saved.body.data.phone, '0912000111', 'chuẩn hoá về dạng 0xxxxxxxxx');
});

test('tài khoản: số điện thoại không được trùng tài khoản khác', async () => {
  const role = await prisma.role.findUnique({ where: { code: 'STUDENT' } });
  await prisma.user.create({ data: { email: `other-${Date.now()}${DOMAIN}`, passwordHash: 'x', roleId: role.id, phone: '0987000222' } });
  const { token } = await login();
  const res = await call('PUT', '/auth/account', { token, json: { phone: '0987000222' } });
  assert.equal(res.status, 409);
});

test('đổi mật khẩu: sai mật khẩu cũ bị từ chối; đổi xong giữ phiên hiện tại, đăng xuất thiết bị khác', async () => {
  const deviceA = await login();
  const deviceB = await login();

  const weak = await call('POST', '/auth/account/change-password', {
    token: deviceA.token,
    json: { currentPassword: PASSWORD, newPassword: 'abc' },
  });
  assert.equal(weak.status, 400);
  const same = await call('POST', '/auth/account/change-password', {
    token: deviceA.token,
    json: { currentPassword: PASSWORD, newPassword: PASSWORD },
  });
  assert.equal(same.status, 400);
  const wrong = await call('POST', '/auth/account/change-password', {
    token: deviceA.token,
    json: { currentPassword: 'SaiMatKhau999', newPassword: 'MatKhauMoi2026' },
  });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.body.code ?? wrong.body.error?.code, 'WRONG_PASSWORD', JSON.stringify(wrong.body));

  const changed = await call('POST', '/auth/account/change-password', {
    token: deviceA.token,
    cookie: deviceA.cookie,
    json: { currentPassword: PASSWORD, newPassword: 'MatKhauMoi2026', confirmPassword: 'MatKhauMoi2026' },
  });
  assert.equal(changed.status, 200, JSON.stringify(changed.body));

  assert.equal((await call('POST', '/auth/refresh', { cookie: deviceA.cookie })).status, 200, 'thiết bị đang dùng vẫn đăng nhập');
  assert.equal((await call('POST', '/auth/refresh', { cookie: deviceB.cookie })).status, 401, 'thiết bị khác bị đăng xuất');
  assert.equal((await call('POST', '/auth/login', { json: { email, password: PASSWORD } })).status, 401, 'mật khẩu cũ hết hiệu lực');
  await login('MatKhauMoi2026');

  const user = await prisma.user.findUnique({ where: { email } });
  const notice = await prisma.notification.findFirst({ where: { userId: user.id, title: { contains: 'Mật khẩu' } } });
  assert.ok(notice, 'có thông báo cảnh báo đổi mật khẩu');

  // đổi lại để các test sau dùng PASSWORD
  await prisma.user.update({ where: { email }, data: { passwordHash: await bcrypt.hash(PASSWORD, 10) } });
});

test('đăng xuất thiết bị khác', async () => {
  const deviceA = await login();
  const deviceB = await login();
  const res = await call('POST', '/auth/account/logout-others', { token: deviceA.token, cookie: deviceA.cookie });
  assert.equal(res.status, 200);
  assert.ok(res.body.data.revoked >= 1);
  assert.equal((await call('POST', '/auth/refresh', { cookie: deviceB.cookie })).status, 401);
  assert.equal((await call('POST', '/auth/refresh', { cookie: deviceA.cookie })).status, 200);
});

test('doanh nghiệp công khai: chỉ đơn vị đã xác minh, không lộ thông tin liên hệ', async () => {
  const list = await call('GET', `/companies?q=Accounttest`);
  assert.equal(list.status, 200);
  const ids = list.body.data.items.map((c) => c.id);
  assert.ok(ids.includes(verifiedEmployerId));
  assert.ok(!ids.includes(unverifiedEmployerId), 'đơn vị chưa xác minh không hiện');

  const detail = await call('GET', `/companies/cong-ty-verified-${verifiedEmployerId}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.description, 'Giới thiệu công ty');
  assert.deepEqual(Object.keys(detail.body.data.stats).sort(), ['hired', 'postedJobs']);
  assert.ok(!('contactPhone' in detail.body.data) && !('contactEmail' in detail.body.data));

  assert.equal((await call('GET', `/companies/${unverifiedEmployerId}`)).status, 404);
  assert.equal((await call('GET', '/companies/abc')).status, 404);

  const jobs = await call('GET', `/jobs?employerId=${verifiedEmployerId}`);
  assert.equal(jobs.status, 200);
  assert.equal(jobs.body.data.total, 0);
});
