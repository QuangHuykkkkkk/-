/**
 * Kiểm thử Đợt 5 với CSDL thật (MySQL trong .env), bám theo tiêu chí nghiệm thu:
 * thống kê NTD / Admin (kỳ, so sánh, tỷ lệ tuyển theo đơn nộp trong kỳ, CSV), đổi mật khẩu, phiên đăng nhập,
 * liên hệ, quyền riêng tư (chia sẻ liên hệ, tắt tính điểm), ai xem hồ sơ, lý do từ chối chưa chia sẻ.
 *   npm run prisma:seed && npm run test:dot5
 * Tự tạo tài khoản tạm *@dot5test.local và xoá sau khi chạy xong.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import app from '../src/app.js';
import { isoDatePlus } from '../src/utils/date.js';
import { signAccessToken } from '../src/utils/jwt.js';
import { autoGroupBy, buildPeriod, countByPeriod, median, rate } from '../src/utils/period.js';
import { normalizeText } from '../src/utils/text.js';
import { vnDateTime } from '../src/utils/vnTime.js';

process.env.SCHEDULER_ENABLED = 'false';
process.env.NOTIFICATION_EMAILS = 'false';

const prisma = new PrismaClient();
const DOMAIN = '@dot5test.local';
const STAMP = Date.now();
const PASSWORD = 'MatKhau123';
let server;
let base;
let firstAuditId = 0;
const ctx = {};

const call = async (method, url, { body, token, headers = {} } = {}) => {
  const res = await fetch(`${base}/api/v1${url}`, {
    method,
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, body: json, data: json?.data, text, cookie: res.headers.get('set-cookie') };
};

const makeUser = async (role, name, extra = {}) => {
  const roleRow = await prisma.role.findUnique({ where: { code: role } });
  const user = await prisma.user.create({
    data: {
      email: `${name}-${STAMP}${DOMAIN}`,
      fullName: `Người ${name}`,
      passwordHash: ctx.passwordHash,
      roleId: roleRow.id,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
      ...extra,
    },
  });
  return { user, token: signAccessToken({ sub: user.id, role: role.toLowerCase() }) };
};

const makeStudent = async (name, n) => {
  const account = await makeUser('STUDENT', name, { phone: `09${String(STAMP + n).slice(-8)}` });
  const profile = await prisma.studentProfile.create({ data: { userId: account.user.id, contactSharePolicy: 'ON_APPLY' } });
  return { ...account, profile };
};

const login = async (email, password = PASSWORD, userAgent = 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36') => {
  const res = await call('POST', '/auth/login', { body: { email, password }, headers: { 'User-Agent': userAgent } });
  return { ...res, token: res.data?.accessToken, refreshCookie: res.cookie?.split(';')[0] };
};

/** Đơn nộp `daysAgo` ngày trước + lịch sử [[trạng thái, daysAgo]] (12:00 giờ VN) */
const makeApplication = async (student, job, daysAgo, steps = [], extra = {}) => {
  const at = (days) => vnDateTime(isoDatePlus(-days), '12:00');
  const last = steps.at(-1)?.[0] ?? 'SUBMITTED';
  let from = 'SUBMITTED';
  return prisma.application.create({
    data: {
      jobPostId: job.id,
      studentProfileId: student.profile.id,
      activeSlot: ['REJECTED', 'WITHDRAWN', 'OFFER_DECLINED'].includes(last) ? null : 1,
      profileSnapshot: { fullName: student.user.fullName, phone: student.user.phone, contactEmail: student.user.email },
      jobSnapshot: {},
      status: last,
      appliedAt: at(daysAgo),
      histories: {
        create: [
          { toStatus: 'SUBMITTED', actorRole: 'student', createdAt: at(daysAgo) },
          ...steps.map(([toStatus, days]) => {
            const row = { fromStatus: from, toStatus, actorRole: 'employer', note: toStatus === 'REJECTED' ? 'Lý do nội bộ bí mật' : null, createdAt: at(days) };
            from = toStatus;
            return row;
          }),
        ],
      },
      ...extra,
    },
  });
};

before(async () => {
  firstAuditId = (await prisma.auditLog.findFirst({ orderBy: { id: 'desc' }, select: { id: true } }))?.id ?? 0;
  ctx.passwordHash = await bcrypt.hash(PASSWORD, 4);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
  const industry = await prisma.industry.findFirst({ where: { isActive: true } });
  const ward = await prisma.location.findFirst({ where: { level: 'WARD', isActive: true } });
  ctx.admin = await makeUser('ADMIN', 'admin');
  ctx.employer = await makeUser('EMPLOYER', 'ntd');
  ctx.profile = await prisma.employerProfile.create({
    data: { userId: ctx.employer.user.id, companyName: 'Đơn vị dot5', verificationStatus: 'VERIFIED', verifiedAt: new Date() },
  });
  ctx.students = [];
  for (let i = 0; i < 6; i += 1) ctx.students.push(await makeStudent(`sv${i}`, i));
  const job = (title) =>
    prisma.jobPost.create({
      data: {
        employerProfileId: ctx.profile.id, title, industryId: industry.id, provinceId: ward.parentId, locationId: ward.id,
        headcount: 2, status: 'PUBLISHED', publishedAt: new Date(), searchText: normalizeText(title),
      },
    });
  ctx.job = await job('Phục vụ dot5');
  ctx.job2 = await job('Thu ngân dot5');
});

after(async () => {
  await prisma.auditLog.deleteMany({ where: { id: { gt: firstAuditId } } });
  await prisma.application.deleteMany({ where: { studentProfile: { user: { email: { endsWith: DOMAIN } } } } });
  await prisma.fileUpload.deleteMany({ where: { owner: { email: { endsWith: DOMAIN } } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await prisma.$disconnect();
  server.close();
});

test('Kỳ thống kê: tự chọn cách gom, biên theo giờ VN, kỳ trước cùng độ dài', () => {
  assert.deepEqual([autoGroupBy(31), autoGroupBy(32), autoGroupBy(184), autoGroupBy(185)], ['day', 'week', 'week', 'month']);
  const p = buildPeriod('2026-11-01', '2026-11-03');
  assert.deepEqual(p.periods, ['2026-11-01', '2026-11-02', '2026-11-03']);
  assert.deepEqual([p.previous.from, p.previous.to], ['2026-10-29', '2026-10-31']);
  // 23:30 giờ VN ngày 01/11 = 16:30 UTC; 00:30 giờ VN ngày 02/11 = 17:30 UTC ngày 01/11
  const counts = countByPeriod([new Date('2026-11-01T16:30:00Z'), new Date('2026-11-01T17:30:00Z')], p);
  assert.deepEqual([...counts.values()], [1, 1, 0]);
  assert.deepEqual([...countByPeriod([new Date('2026-10-31T05:00:00Z')], p, { previous: true }).values()], [0, 0, 1]);
  assert.deepEqual(buildPeriod('2026-11-01', '2026-11-30', 'week').periods[0], '2026-10-26');
  assert.deepEqual(buildPeriod('2026-01-01', '2026-12-31', 'quarter').periods, ['2026-Q1', '2026-Q2', '2026-Q3', '2026-Q4']);
  assert.equal(rate(1, 8), 12.5);
  assert.equal(rate(1, 0), null);
  assert.equal(median([5, 1, 3]), 3);
});

test('Thống kê NTD: phễu theo lần đạt bước trong kỳ, so sánh, lọc theo tin, CSV', async () => {
  const [s0, s1, s2, s3, s4] = ctx.students;
  await makeApplication(s0, ctx.job, 5, [['REVIEWING', 4], ['INTERVIEWING', 3], ['OFFERED', 2], ['HIRED', 1]], { hiredAt: new Date() });
  await makeApplication(s1, ctx.job, 5, [['REVIEWING', 3], ['REJECTED', 2]]);
  await makeApplication(s2, ctx.job, 4, [['WITHDRAWN', 3]]);
  ctx.openApplication = await makeApplication(s3, ctx.job2, 2);
  // Nộp ở kỳ trước, được tuyển trong kỳ này → tính vào "Đã tuyển", không tính vào tỷ lệ tuyển
  await makeApplication(s4, ctx.job2, 12, [['REVIEWING', 11], ['OFFERED', 6], ['HIRED', 5]], { hiredAt: new Date() });

  const range = `from=${isoDatePlus(-6)}&to=${isoDatePlus(0)}`;
  const res = await call('GET', `/employer/stats?${range}&compare=1`, { token: ctx.employer.token });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const { cards, previous, funnel, series, byJob, period } = res.data;
  assert.equal(period.groupBy, 'day');
  assert.deepEqual(
    [cards.total, cards.reviewing, cards.interviewing, cards.offered, cards.hired, cards.rejected, cards.withdrawn],
    [4, 2, 1, 2, 2, 1, 1],
  );
  // (24 giờ + 48 giờ) / 2; đơn tự rút và đơn chưa phản hồi không tính
  assert.equal(cards.avgFirstResponseHours, 36);
  assert.equal(previous.total, 1);
  assert.deepEqual(funnel.exits, { rejected: 1, withdrawn: 1, offerDeclined: 0 });
  assert.equal(series.length, 7);
  assert.equal(series.reduce((n, p) => n + p.previousApplications, 0), 1);

  const row = byJob.find((j) => j.jobId === ctx.job.id);
  assert.deepEqual([row.total, row.hired, row.headcount, row.hireRate], [3, 1, 2, 33.3]);
  const row2 = byJob.find((j) => j.jobId === ctx.job2.id);
  assert.deepEqual([row2.total, row2.hired, row2.hireRate], [1, 1, 0]);

  const one = await call('GET', `/employer/stats?${range}&jobId=${ctx.job2.id}`, { token: ctx.employer.token });
  assert.equal(one.data.cards.total, 1);
  assert.equal(one.data.previous, undefined);
  assert.equal((await call('GET', `/employer/stats?jobId=999999999`, { token: ctx.employer.token })).status, 404);
  assert.equal((await call('GET', `/employer/stats?from=2026-12-01&to=2026-11-01`, { token: ctx.employer.token })).status, 422);
  const csv = await call('GET', `/employer/stats/export.csv?${range}`, { token: ctx.employer.token });
  assert.ok(csv.text.includes('Phục vụ dot5,Đang tuyển,3'));
  assert.equal(/ca làm|chấm công/i.test(res.text), false);
});

test('Thống kê Admin: 4 mục, tỷ lệ tuyển theo đơn nộp trong kỳ, CSV khớp dữ liệu biểu đồ', async () => {
  const range = `from=${isoDatePlus(-6)}&to=${isoDatePlus(0)}`;
  for (const tab of ['users', 'jobs', 'applications', 'safety']) {
    const res = await call('GET', `/admin/stats/${tab}?${range}&compare=1`, { token: ctx.admin.token });
    assert.equal(res.status, 200, `${tab}: ${JSON.stringify(res.body)}`);
    assert.ok(res.data.cards.every((c) => res.data.definitions[c.key]), `${tab}: thiếu định nghĩa`);
    for (const chart of Object.values(res.data.series)) {
      assert.equal(chart.data.length, 7);
      assert.ok(chart.columns.length <= 5);
    }
  }
  const apps = await call('GET', `/admin/stats/applications?${range}`, { token: ctx.admin.token });
  const card = (key) => apps.data.cards.find((c) => c.key === key).value;
  const start = vnDateTime(isoDatePlus(-6));
  const submitted = await prisma.application.count({ where: { appliedAt: { gte: start } } });
  const hired = await prisma.application.count({ where: { appliedAt: { gte: start }, status: 'HIRED' } });
  assert.equal(card('hireRate'), rate(hired, submitted));
  assert.ok(apps.data.definitions.hireRate.includes('nộp trong kỳ'));

  const chart = apps.data.series.applications;
  const csv = await call('GET', `/admin/stats/applications/export.csv?${range}&chart=applications`, { token: ctx.admin.token });
  const lines = csv.text.trim().split('\r\n').slice(1);
  assert.deepEqual(lines, chart.data.map((d) => `${d.period},${d.applications}`));
  assert.equal((await call('GET', `/admin/stats/applications/export.csv?chart=constructor`, { token: ctx.admin.token })).status, 404);
  assert.equal((await call('GET', `/admin/stats/khac`, { token: ctx.admin.token })).status, 404);

  const district = await call('GET', `/admin/stats/jobs?${range}&locationLevel=district`, { token: ctx.admin.token });
  assert.equal(district.data.breakdowns.topLocations.xLabel, 'Phường/xã');
  assert.equal((await call('GET', '/admin/stats/users', { token: ctx.employer.token })).status, 403);
});

test('Đổi mật khẩu: sai mật khẩu hiện tại, mật khẩu yếu, đăng xuất thiết bị khác', async () => {
  const { email } = ctx.students[0].user;
  const first = await login(email);
  const second = await login(email, PASSWORD, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Version/18.0 Mobile Safari/604.1');
  const third = await login(email);

  const sessions = await call('GET', '/me/sessions', { token: first.token });
  assert.equal(sessions.data.length, 3);
  assert.equal(sessions.data[0].current, true);
  const phone = sessions.data.find((s) => s.device === 'mobile');
  assert.deepEqual([phone.browser, phone.os], ['Safari', 'iOS']);
  assert.match(phone.ipMasked, /\*|localhost/);

  const change = (body) => call('POST', '/me/password', { token: first.token, body });
  const wrong = await change({ currentPassword: 'SaiRoi123', newPassword: 'MatKhauMoi9' });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.body.code, 'WRONG_PASSWORD');
  assert.ok(wrong.body.fields.currentPassword);
  assert.ok((await change({ currentPassword: PASSWORD, newPassword: 'ngan1' })).body.fields.newPassword);
  assert.ok((await change({ currentPassword: PASSWORD, newPassword: PASSWORD })).body.fields.newPassword);

  // Đăng xuất một thiết bị → access token của thiết bị đó mất hiệu lực ngay
  const current = sessions.data[0].id;
  assert.equal((await call('DELETE', `/me/sessions/${current}`, { token: first.token })).body.code, 'CURRENT_SESSION');
  assert.equal((await call('DELETE', `/me/sessions/${phone.id}`, { token: first.token })).status, 200);
  assert.equal((await call('GET', '/auth/me', { token: second.token })).status, 401);
  assert.equal((await call('POST', '/auth/refresh', { headers: { Cookie: second.refreshCookie } })).status, 401);
  const stranger = await login(ctx.students[1].user.email);
  const [strangerSession] = (await call('GET', '/me/sessions', { token: stranger.token })).data;
  assert.equal((await call('DELETE', `/me/sessions/${strangerSession.id}`, { token: first.token })).status, 404);

  const ok = await change({ currentPassword: PASSWORD, newPassword: 'MatKhauMoi9', signOutOthers: true });
  assert.deepEqual(ok.data, { revokedSessions: 1 });
  assert.equal((await call('GET', '/auth/me', { token: third.token })).status, 401);
  assert.equal((await call('GET', '/me/sessions', { token: first.token })).data.length, 1);

  // Làm mới token giữ nguyên phiên
  const refreshed = await call('POST', '/auth/refresh', { headers: { Cookie: first.refreshCookie } });
  assert.equal(refreshed.status, 200);
  const after2 = await call('GET', '/me/sessions', { token: refreshed.data.accessToken });
  assert.deepEqual([after2.data.length, after2.data[0].id, after2.data[0].current], [1, current, true]);

  assert.equal((await login(email)).status, 401);
  assert.equal((await login(email, 'MatKhauMoi9')).status, 200);
  const others = await call('POST', '/me/sessions/revoke-others', { token: refreshed.data.accessToken });
  assert.equal(others.data.revokedSessions, 1);
});

test('Khoá tài khoản: đăng nhập và làm mới phiên đều trả lý do khoá', async () => {
  const student = await makeStudent('khoa', 50);
  const session = await login(student.user.email);
  const res = await call('POST', `/admin/users/${student.user.id}/lock`, {
    token: ctx.admin.token,
    body: { reason: 'Vi phạm nhiều lần', confirmEmail: student.user.email },
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const refreshed = await call('POST', '/auth/refresh', { headers: { Cookie: session.refreshCookie } });
  assert.deepEqual([refreshed.status, refreshed.body.code, refreshed.body.lockReason], [403, 'ACCOUNT_LOCKED', 'Vi phạm nhiều lần']);
  const again = await login(student.user.email);
  assert.deepEqual([again.status, again.body.lockReason], [403, 'Vi phạm nhiều lần']);
});

test('Liên hệ: đồng bộ với hồ sơ, xung đột version, số điện thoại trùng', async () => {
  const [, s1, s2] = ctx.students;
  const before1 = await call('GET', '/me/contact', { token: s1.token });
  assert.equal(before1.data.contactEmail, s1.user.email);
  const phone = `03${String(STAMP).slice(-8)}`;
  const saved = await call('PATCH', '/me/contact', {
    token: s1.token,
    body: { contactEmail: 'lienhe@dot5.vn', phone, version: before1.data.version },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const profile = await call('GET', '/student/profile', { token: s1.token });
  assert.deepEqual([profile.data.profile.phone, profile.data.profile.contactEmail], [phone, 'lienhe@dot5.vn']);
  const stale = await call('PATCH', '/me/contact', { token: s1.token, body: { contactEmail: '', phone, version: before1.data.version } });
  assert.equal(stale.body.code, 'VERSION_CONFLICT');
  const c2 = await call('GET', '/me/contact', { token: s2.token });
  const taken = await call('PATCH', '/me/contact', { token: s2.token, body: { contactEmail: '', phone, version: c2.data.version } });
  assert.ok(taken.body.fields.phone);

  const employer = await call('GET', '/me/contact', { token: ctx.employer.token });
  const updated = await call('PATCH', '/me/contact', {
    token: ctx.employer.token,
    body: { contactEmail: 'hr@dot5.vn', phone: '0281234567', version: employer.data.version },
  });
  assert.equal(updated.data.contactEmail, 'hr@dot5.vn');
  // Nhật ký không lưu email / số điện thoại
  const log = await prisma.auditLog.findFirst({ where: { action: 'account.contact_updated', actorId: s1.user.id } });
  assert.equal(JSON.stringify(log).includes(phone), false);
});

test('Đổi cách chia sẻ liên hệ: chỉ áp dụng cho đơn NTD chưa mở; ghi lượt xem hồ sơ và CV', async () => {
  const [, , , s3, , s5] = ctx.students;
  const file = await prisma.fileUpload.create({
    data: { ownerId: s3.user.id, purpose: 'CV', originalName: 'cv.pdf', mimeType: 'application/pdf', sizeBytes: 1, storageKey: `private/cv-${STAMP}.pdf` },
  });
  await prisma.application.update({
    where: { id: ctx.openApplication.id },
    data: { contactSharePolicy: 'ON_APPLY', profileSnapshot: { fullName: 'Ứng viên', phone: s3.user.phone, contactEmail: s3.user.email, cv: { fileId: file.id, title: 'CV' } } },
  });
  const unopened = await makeApplication(s3, ctx.job, 1, [], { contactSharePolicy: 'ON_APPLY' });
  const url = `/employer/applications/${ctx.openApplication.id}`;

  // NTD mở đơn thứ nhất (thấy liên hệ) và mở CV hai lần
  assert.equal((await call('GET', url, { token: ctx.employer.token })).data.contact.visible, true);
  await call('GET', url, { token: ctx.employer.token });
  assert.equal((await call('GET', `/files/${file.id}/view-url`, { token: ctx.employer.token })).status, 403);
  const open = () => call('GET', `/files/${file.id}/view-url?applicationId=${ctx.openApplication.id}`, { token: ctx.employer.token });
  assert.equal((await open()).status, 200);
  await open();

  const views = await call('GET', '/student/profile-views', { token: s3.token });
  assert.deepEqual(views.data.items.map((v) => v.what).sort(), ['cv', 'cv', 'profile']);
  assert.equal(views.data.items[0].employer.name, 'Đơn vị dot5');
  assert.equal(views.data.items[0].job.title, 'Thu ngân dot5');
  assert.equal((await call('GET', '/student/profile-views', { token: s5.token })).data.total, 0);

  const patched = await call('PATCH', '/student/privacy', { token: s3.token, body: { contactSharePolicy: 'on_interview' } });
  assert.equal(patched.data.contactSharePolicy, 'on_interview');
  assert.ok(patched.data.changeNotice && patched.data.profile);
  assert.equal((await call('GET', url, { token: ctx.employer.token })).data.contact.visible, true);
  const masked = await call('GET', `/employer/applications/${unopened.id}`, { token: ctx.employer.token });
  assert.equal(masked.data.contact.visible, false);
  assert.equal(masked.text.includes(s3.user.phone), false);
  assert.equal((await call('PATCH', '/student/privacy', { token: s3.token, body: {} })).status, 422);
});

test('Tắt tính điểm: mất điểm ở đơn của SV, danh sách và chi tiết phía NTD', async () => {
  const s3 = ctx.students[3];
  const id = ctx.openApplication.id;
  await prisma.application.update({ where: { id }, data: { matchScore: 88, matchDetail: { total: 88, confidence: 'high', parts: [] } } });
  const look = async () => {
    const [mine, detail, list, filtered] = await Promise.all([
      call('GET', `/student/applications/${id}`, { token: s3.token }),
      call('GET', `/employer/applications/${id}`, { token: ctx.employer.token }),
      call('GET', `/employer/jobs/${ctx.job2.id}/applications`, { token: ctx.employer.token }),
      call('GET', `/employer/jobs/${ctx.job2.id}/applications?minScore=50`, { token: ctx.employer.token }),
    ]);
    return [
      mine.data.application.matchScore,
      mine.data.application.matchDetail?.total ?? null,
      detail.data.application.matchScore,
      detail.data.match?.total ?? null,
      list.data.items.find((i) => i.id === id).matchScore,
      filtered.data.items.length,
    ];
  };
  assert.deepEqual(await look(), [88, 88, 88, 88, 88, 1]);
  const off = await call('PATCH', '/student/privacy', { token: s3.token, body: { isDiscoverable: false } });
  assert.equal(off.data.isDiscoverable, false);
  assert.deepEqual(await look(), [null, null, null, null, null, 0]);
  const preview = await call('GET', `/jobs/${ctx.job.id}/apply-preview`, { token: ctx.students[5].token });
  assert.equal(preview.status, 200, JSON.stringify(preview.body));
  assert.equal(preview.data.isDiscoverable, true);
  await call('PATCH', '/student/privacy', { token: s3.token, body: { isDiscoverable: true } });
  assert.deepEqual(await look(), [88, 88, 88, 88, 88, 1]);
});

test('Lý do từ chối chưa chia sẻ không có trong dữ liệu trả về cho sinh viên', async () => {
  const s1 = ctx.students[1];
  const application = await prisma.application.findFirst({ where: { studentProfileId: s1.profile.id, status: 'REJECTED' } });
  const url = `/student/applications/${application.id}`;
  const hidden = await call('GET', url, { token: s1.token });
  assert.equal(hidden.status, 200);
  assert.equal(hidden.text.includes('Lý do nội bộ bí mật'), false);
  await prisma.application.update({ where: { id: application.id }, data: { rejectionReasonShared: true } });
  assert.equal((await call('GET', url, { token: s1.token })).text.includes('Lý do nội bộ bí mật'), true);
});
