/**
 * Kiểm thử API xác thực theo đặc tả B3 — chạy với CSDL thật (MySQL trong .env).
 *   npm run test:auth
 * Tự tạo tài khoản tạm *@authtest.local và xoá sau khi chạy xong.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import app from '../src/app.js';
import { hashToken } from '../src/utils/crypto.js';

// Không gửi email thật khi kiểm thử: emailService chuyển sang chế độ in ra console
process.env.SMTP_HOST = '';

const prisma = new PrismaClient();
const DOMAIN = '@authtest.local';
const PASSWORD = 'Abc12345';
let server;
let base;

const email = (name) => `${name}-${Date.now()}${DOMAIN}`;

/** Gọi API, trả { status, body, cookie } — cookie là chuỗi refreshToken=... nếu có Set-Cookie */
const api = async (method, path, { body, token, cookie } = {}) => {
  const res = await fetch(`${base}/api/v1/auth${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(cookie && { Cookie: cookie }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/refreshToken=([^;]*)/);
  return {
    status: res.status,
    body: text ? JSON.parse(text) : null,
    cookie: match && match[1] ? `refreshToken=${match[1]}` : null,
    rawSetCookie: setCookie,
  };
};

/** Đặt mã OTP đã biết cho người dùng (mã thật được gửi qua email) */
const setOtp = async (userEmail, otp, extra = {}) => {
  const user = await prisma.user.findUnique({ where: { email: userEmail } });
  await prisma.userToken.update({
    where: { userId_purpose: { userId: user.id, purpose: 'EMAIL_VERIFICATION' } },
    data: { tokenHash: hashToken(otp), ...extra },
  });
};

const registerAndVerify = async (name) => {
  const userEmail = email(name);
  await api('POST', '/register', { body: { email: userEmail, password: PASSWORD, role: 'student' } });
  await setOtp(userEmail, '123456');
  const res = await api('POST', '/verify-email', { body: { email: userEmail, otp: '123456' } });
  return { userEmail, ...res };
};

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://localhost:${server.address().port}`;
});

after(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await prisma.$disconnect();
  server.close();
});

test('register: dữ liệu sai → 400 VALIDATION_ERROR', async () => {
  const res = await api('POST', '/register', { body: { email: 'abc', password: '123', role: 'admin' } });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'VALIDATION_ERROR');
  assert.ok(res.body.errors.email && res.body.errors.password && res.body.errors.role);
});

test('register → 201 { userId }; trùng email → 409 EMAIL_TAKEN; đăng nhập khi chưa xác thực → 403 EMAIL_UNVERIFIED', async () => {
  const userEmail = email('reg');
  const res = await api('POST', '/register', { body: { email: userEmail, password: PASSWORD, role: 'employer' } });
  assert.equal(res.status, 201);
  assert.equal(typeof res.body.data.userId, 'number');

  const dup = await api('POST', '/register', { body: { email: userEmail.toUpperCase(), password: PASSWORD, role: 'student' } });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.code, 'EMAIL_TAKEN');

  const login = await api('POST', '/login', { body: { email: userEmail, password: PASSWORD } });
  assert.equal(login.status, 403);
  assert.equal(login.body.code, 'EMAIL_UNVERIFIED');
});

test('resend-otp: ngay sau khi gửi → 429 { retryAfterSeconds }; email lạ → 204', async () => {
  const userEmail = email('resend');
  await api('POST', '/register', { body: { email: userEmail, password: PASSWORD, role: 'student' } });
  const res = await api('POST', '/resend-otp', { body: { email: userEmail } });
  assert.equal(res.status, 429);
  assert.ok(res.body.retryAfterSeconds > 0 && res.body.retryAfterSeconds <= 60);

  await setOtp(userEmail, '111111', { lastSentAt: new Date(Date.now() - 61_000) });
  assert.equal((await api('POST', '/resend-otp', { body: { email: userEmail } })).status, 204);
  assert.equal((await api('POST', '/resend-otp', { body: { email: `nobody${DOMAIN}` } })).status, 204);
});

test('verify-email: sai → 400 OTP_INVALID {attemptsLeft}; đúng → 200 { accessToken, user } + cookie', async () => {
  const userEmail = email('verify');
  await api('POST', '/register', { body: { email: userEmail, password: PASSWORD, role: 'student' } });
  await setOtp(userEmail, '123456');

  const wrong = await api('POST', '/verify-email', { body: { email: userEmail, otp: '000001' } });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.body.code, 'OTP_INVALID');
  assert.equal(wrong.body.attemptsLeft, 4);

  const ok = await api('POST', '/verify-email', { body: { email: userEmail, otp: '123456' } });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.data.accessToken);
  assert.deepEqual(Object.keys(ok.body.data.user).sort(), [
    'displayName', 'email', 'emailVerifiedAt', 'employerProfileId', 'id', 'lockReason', 'role', 'status', 'unreadNotifications',
  ]);
  assert.equal(ok.body.data.user.role, 'student');
  assert.equal(ok.body.data.user.status, 'active');
  assert.ok(ok.cookie, 'phải đặt cookie refreshToken');
  assert.match(ok.rawSetCookie, /HttpOnly/i);
  assert.match(ok.rawSetCookie, /Path=\/api\/v1\/auth/);

  const again = await api('POST', '/verify-email', { body: { email: userEmail, otp: '123456' } });
  assert.equal(again.status, 409);
});

test('verify-email: hết hạn → 410 OTP_EXPIRED; sai 5 lần → 429 TOO_MANY_ATTEMPTS', async () => {
  const expiredEmail = email('expired');
  await api('POST', '/register', { body: { email: expiredEmail, password: PASSWORD, role: 'student' } });
  await setOtp(expiredEmail, '123456', { expiresAt: new Date(Date.now() - 1000) });
  const expired = await api('POST', '/verify-email', { body: { email: expiredEmail, otp: '123456' } });
  assert.equal(expired.status, 410);
  assert.equal(expired.body.code, 'OTP_EXPIRED');

  const lockEmail = email('lock');
  await api('POST', '/register', { body: { email: lockEmail, password: PASSWORD, role: 'student' } });
  await setOtp(lockEmail, '123456');
  let last;
  for (let i = 0; i < 5; i += 1) {
    last = await api('POST', '/verify-email', { body: { email: lockEmail, otp: '999999' } });
  }
  assert.equal(last.status, 429);
  assert.equal(last.body.code, 'TOO_MANY_ATTEMPTS');
  assert.ok(last.body.retryAfterSeconds > 0);
  // Đang bị khoá thì mã đúng cũng bị từ chối
  const blocked = await api('POST', '/verify-email', { body: { email: lockEmail, otp: '123456' } });
  assert.equal(blocked.status, 429);
});

test('login / me / refresh (xoay vòng) / logout', async () => {
  const { userEmail } = await registerAndVerify('session');

  const wrong = await api('POST', '/login', { body: { email: userEmail, password: 'Sai12345' } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.code, 'INVALID_CREDENTIALS');
  const unknown = await api('POST', '/login', { body: { email: `nobody${DOMAIN}`, password: PASSWORD } });
  assert.equal(unknown.body.code, 'INVALID_CREDENTIALS');

  const login = await api('POST', '/login', { body: { email: userEmail, password: PASSWORD, remember: true } });
  assert.equal(login.status, 200);
  assert.match(login.rawSetCookie, /Max-Age=/, 'remember=true → cookie lưu lâu dài');
  const session = await api('POST', '/login', { body: { email: userEmail, password: PASSWORD, remember: false } });
  assert.doesNotMatch(session.rawSetCookie, /Max-Age=/, 'remember=false → cookie phiên');

  const me = await api('GET', '/me', { token: login.body.data.accessToken });
  assert.equal(me.status, 200);
  assert.equal(me.body.data.user.email, userEmail);
  assert.equal((await api('GET', '/me')).status, 401);
  assert.equal((await api('GET', '/me', { token: 'sai' })).status, 401);

  const refreshed = await api('POST', '/refresh', { cookie: login.cookie });
  assert.equal(refreshed.status, 200);
  assert.ok(refreshed.body.data.accessToken);
  assert.ok(refreshed.cookie && refreshed.cookie !== login.cookie, 'refresh token phải được xoay vòng');
  const reused = await api('POST', '/refresh', { cookie: login.cookie });
  assert.equal(reused.status, 401, 'token cũ đã bị thu hồi');
  assert.equal(reused.body.code, 'REFRESH_INVALID');
  assert.equal((await api('POST', '/refresh')).status, 401);

  const logout = await api('POST', '/logout', { cookie: refreshed.cookie });
  assert.equal(logout.status, 204);
  assert.equal((await api('POST', '/refresh', { cookie: refreshed.cookie })).status, 401);
});

test('tài khoản bị khoá: login → 403 ACCOUNT_LOCKED {lockReason}; refresh → 403', async () => {
  const { userEmail, cookie } = await registerAndVerify('locked');
  await prisma.user.update({ where: { email: userEmail }, data: { status: 'LOCKED', lockedReason: 'Vi phạm điều khoản' } });

  const login = await api('POST', '/login', { body: { email: userEmail, password: PASSWORD } });
  assert.equal(login.status, 403);
  assert.equal(login.body.code, 'ACCOUNT_LOCKED');
  assert.equal(login.body.lockReason, 'Vi phạm điều khoản');

  const refresh = await api('POST', '/refresh', { cookie });
  assert.equal(refresh.status, 403);
  assert.equal(refresh.body.code, 'ACCOUNT_LOCKED');
});

test('forgot-password luôn 204; reset-password → 204, dùng lại → 410 TOKEN_EXPIRED', async () => {
  const { userEmail, cookie } = await registerAndVerify('reset');
  assert.equal((await api('POST', '/forgot-password', { body: { email: `nobody${DOMAIN}` } })).status, 204);
  assert.equal((await api('POST', '/forgot-password', { body: { email: userEmail } })).status, 204);

  // Gửi lại yêu cầu → token mới ghi đè token cũ (mỗi tài khoản 1 token đặt lại mật khẩu)
  assert.equal((await api('POST', '/forgot-password', { body: { email: userEmail } })).status, 204);
  const user = await prisma.user.findUnique({ where: { email: userEmail }, include: { tokens: { where: { purpose: 'PASSWORD_RESET' } } } });
  assert.equal(user.tokens.length, 1);
  await prisma.userToken.update({ where: { id: user.tokens[0].id }, data: { tokenHash: hashToken('known-token') } });

  const weak = await api('POST', '/reset-password', { body: { token: 'known-token', password: 'abcdefgh' } });
  assert.equal(weak.status, 400);
  const reset = await api('POST', '/reset-password', { body: { token: 'known-token', password: 'NewPass123' } });
  assert.equal(reset.status, 204);
  const reuse = await api('POST', '/reset-password', { body: { token: 'known-token', password: 'NewPass123' } });
  assert.equal(reuse.status, 410);
  assert.equal(reuse.body.code, 'TOKEN_EXPIRED');
  assert.equal((await api('POST', '/reset-password', { body: { token: 'khong-ton-tai', password: 'NewPass123' } })).status, 410);

  assert.equal((await api('POST', '/refresh', { cookie })).status, 401, 'đặt lại mật khẩu → đăng xuất mọi thiết bị');
  assert.equal((await api('POST', '/login', { body: { email: userEmail, password: 'NewPass123' } })).status, 200);
  assert.equal((await api('POST', '/login', { body: { email: userEmail, password: PASSWORD } })).status, 401);
});

test('employer: displayName = email khi chưa có tên; role = employer', async () => {
  const userEmail = email('emp');
  await api('POST', '/register', { body: { email: userEmail, password: PASSWORD, role: 'employer' } });
  await setOtp(userEmail, '123456');
  const res = await api('POST', '/verify-email', { body: { email: userEmail, otp: '123456' } });
  assert.equal(res.body.data.user.role, 'employer');
  assert.equal(res.body.data.user.displayName, userEmail.split('@')[0]);
});
