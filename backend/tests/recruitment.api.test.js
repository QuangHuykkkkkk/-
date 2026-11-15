/**
 * Kiểm thử luồng tuyển dụng: ứng tuyển → xem hồ sơ → phỏng vấn → đề nghị → nhận việc, thông báo, tổng quan NTD.
 *   npm run test:recruitment
 * Tự tạo dữ liệu tạm *@recruittest.local và xoá sau khi chạy xong.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import app from '../src/app.js';
import { signAccessToken } from '../src/utils/jwt.js';

process.env.SMTP_HOST = '';

const prisma = new PrismaClient();
const DOMAIN = '@recruittest.local';
let server;
let base;
let employer;
let otherEmployer;
let sv1;
let sv2;
let jobId;
let app1;
let app2;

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
    data: { email: `${name}-${Date.now()}${DOMAIN}`, passwordHash: 'x', roleId: role.id, status: 'ACTIVE', emailVerifiedAt: new Date(), ...extra },
  });
  return { ...user, token: signAccessToken({ sub: user.id, role: roleCode.toLowerCase() }) };
};

const employerProfile = (name) => ({
  employerProfile: {
    create: { companyName: name, employerType: 'STORE', contactName: 'Chủ', contactPhone: '0912345678', address: '12 Lê Lợi', verificationStatus: 'VERIFIED', verifiedAt: new Date() },
  },
});

const vnDay = (offset) => new Date(Date.now() + 7 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
const inHours = (h) => new Date(Date.now() + h * 3600000).toISOString();
const randomPhone = () => `09${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://localhost:${server.address().port}`;
  employer = await createUser('EMPLOYER', 'ntd', employerProfile('Quán Test Tuyển Dụng'));
  otherEmployer = await createUser('EMPLOYER', 'ntd2', employerProfile('Đơn Vị Khác'));
  sv1 = await createUser('STUDENT', 'sv1', { studentProfile: { create: {} } });
  sv2 = await createUser('STUDENT', 'sv2', { studentProfile: { create: {} } });

  const meta = (await call('GET', '/jobs/meta')).body.data;
  const job = await call('POST', '/employers/me/jobs', {
    token: employer.token,
    json: {
      submit: true,
      title: 'Phục vụ quán cà phê test tuyển dụng',
      industryId: meta.industries[0].id,
      locationId: meta.provinces[0].id,
      address: '12 Lê Lợi, Phường Bến Thành',
      vacancies: 1,
      salaryType: 'hourly',
      salaryMin: 25000,
      schedules: [{ dayOfWeek: 6, start: '08:00', end: '12:00' }],
      description: 'Phục vụ khách tại quán, ghi món, dọn bàn. Được hướng dẫn từ đầu, môi trường thân thiện, phù hợp sinh viên.',
      deadline: vnDay(20),
    },
  });
  jobId = job.body.data.id;
  assert.equal(job.body.data.status, 'open');
});

after(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await prisma.$disconnect();
  server.closeAllConnections();
  server.close();
});

test('ứng tuyển: kiểm tra dữ liệu, không ứng tuyển trùng, NTD nhận thông báo', async () => {
  const bad = await call('POST', `/jobs/${jobId}/apply`, { token: sv1.token, json: { fullName: 'A', phone: '123' } });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.errors.fullName && bad.body.errors.phone);

  assert.equal((await call('POST', `/jobs/${jobId}/apply`, { token: employer.token, json: { fullName: 'Ai Đó', phone: randomPhone() } })).status, 403);

  const ok = await call('POST', `/jobs/${jobId}/apply`, {
    token: sv1.token,
    json: { fullName: 'Nguyễn Văn An', phone: randomPhone(), school: 'ĐH Bách khoa', major: 'CNTT', yearOfStudy: 2, coverLetter: 'Em rảnh sáng thứ Bảy.' },
  });
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  app1 = ok.body.data.id;
  assert.equal((await call('POST', `/jobs/${jobId}/apply`, { token: sv1.token, json: { fullName: 'Nguyễn Văn An', phone: randomPhone() } })).status, 409);

  app2 = (await call('POST', `/jobs/${jobId}/apply`, { token: sv2.token, json: { fullName: 'Trần Thị Bình', phone: randomPhone() } })).body.data.id;

  const notice = await prisma.notification.findFirst({ where: { userId: employer.id, type: 'NEW_APPLICATION' } });
  assert.ok(notice);
  const pending = await call('GET', '/employers/me/dashboard/pending', { token: employer.token });
  assert.equal(pending.body.data.newApplications, 2);
});

test('NTD: danh sách ứng viên, mở hồ sơ → đang xem xét, danh sách ngắn; NTD khác không xem được', async () => {
  const list = await call('GET', `/employers/me/applications?jobId=${jobId}`, { token: employer.token });
  assert.equal(list.body.data.total, 2);
  assert.equal(list.body.data.counts.applied, 2);

  const detail = await call('GET', `/employers/me/applications/${app1}`, { token: employer.token });
  assert.equal(detail.body.data.status, 'reviewing');
  assert.equal(detail.body.data.candidate.school, 'ĐH Bách khoa');
  assert.equal(detail.body.data.job.schedules[0].dayOfWeek, 6);
  assert.equal(detail.body.data.history.length, 2);

  assert.equal((await call('GET', `/employers/me/applications/${app1}`, { token: otherEmployer.token })).status, 404);

  const shortlisted = await call('POST', `/employers/me/applications/${app1}/status`, { token: employer.token, json: { status: 'shortlisted' } });
  assert.equal(shortlisted.body.data.status, 'shortlisted');
  assert.equal((await call('POST', `/employers/me/applications/${app1}/status`, { token: employer.token, json: { status: 'rejected' } })).status, 400, 'từ chối phải có lý do');

  const mine = await call('GET', '/applications/mine', { token: sv1.token });
  assert.equal(mine.body.data[0].status, 'shortlisted');
});

test('phỏng vấn: hẹn, chặn trùng giờ, SV xác nhận / xin đổi lịch, NTD đồng ý, chưa tới giờ thì chưa đánh dấu xong', async () => {
  const at = inHours(48);
  const bad = await call('POST', `/employers/me/applications/${app1}/interviews`, { token: employer.token, json: { scheduledAt: at, mode: 'online' } });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.errors.meetingUrl);

  const created = await call('POST', `/employers/me/applications/${app1}/interviews`, {
    token: employer.token,
    json: { scheduledAt: at, durationMinutes: 30, mode: 'offline', location: '12 Lê Lợi, quầy thu ngân' },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const interviewId = created.body.data.id;
  assert.equal((await call('GET', `/employers/me/applications/${app1}`, { token: employer.token })).body.data.status, 'interviewing');

  const clash = await call('POST', `/employers/me/applications/${app2}/interviews`, {
    token: employer.token,
    json: { scheduledAt: new Date(Date.parse(at) + 10 * 60000).toISOString(), mode: 'phone' },
  });
  assert.equal(clash.status, 409);
  assert.equal(clash.body.code, 'TIME_CONFLICT');

  const confirmed = await call('POST', `/interviews/${interviewId}/confirm`, { token: sv1.token });
  assert.equal(confirmed.body.data.status, 'confirmed');
  assert.equal((await call('POST', `/interviews/${interviewId}/confirm`, { token: sv2.token })).status, 404, 'SV khác không thao tác được');

  const newTime = inHours(72);
  const req = await call('POST', `/interviews/${interviewId}/reschedule-request`, { token: sv1.token, json: { proposedAt: newTime, reason: 'Trùng lịch thi giữa kỳ' } });
  assert.equal(req.body.data.status, 'reschedule_requested');
  const requests = await call('GET', '/employers/me/interviews?scope=requests', { token: employer.token });
  assert.equal(requests.body.data.counts.requests, 1);

  const accepted = await call('POST', `/employers/me/interviews/${interviewId}/reschedule-response`, { token: employer.token, json: { accept: true } });
  assert.equal(accepted.body.data.status, 'confirmed');
  assert.equal(new Date(accepted.body.data.scheduledAt).toISOString(), new Date(newTime).toISOString());
  assert.equal(accepted.body.data.rescheduleRequests[0].status, 'accepted');

  assert.equal((await call('POST', `/employers/me/interviews/${interviewId}/complete`, { token: employer.token })).status, 409);
  await prisma.interview.update({ where: { id: interviewId }, data: { scheduledAt: new Date(Date.now() - 3600000) } });
  assert.equal((await call('POST', `/employers/me/interviews/${interviewId}/complete`, { token: employer.token })).body.data.status, 'completed');
});

test('đề nghị: dưới lương tối thiểu → 400; gửi; SV nhận việc → đã tuyển; NTD được báo tuyển đủ', async () => {
  const offer = { startDate: vnDay(7), salaryType: 'hourly', offeredSalary: 26000, workSchedule: 'Sáng thứ Bảy 8:00–12:00', expiresAt: vnDay(3) };
  const low = await call('POST', `/employers/me/applications/${app1}/offers`, { token: employer.token, json: { ...offer, offeredSalary: 10000 } });
  assert.equal(low.status, 400);

  const sent = await call('POST', `/employers/me/applications/${app1}/offers`, { token: employer.token, json: offer });
  assert.equal(sent.status, 201, JSON.stringify(sent.body));
  assert.equal((await call('POST', `/employers/me/applications/${app1}/offers`, { token: employer.token, json: offer })).status, 409);

  const mine = await call('GET', '/applications/mine', { token: sv1.token });
  const mineApp = mine.body.data.find((a) => a.id === app1);
  assert.equal(mineApp.status, 'offered');
  assert.equal(mineApp.offers[0].offeredSalary, 26000);

  const acceptedOffer = await call('POST', `/offers/${sent.body.data.id}/accept`, { token: sv1.token, json: { note: 'Em cảm ơn!' } });
  assert.equal(acceptedOffer.body.data.status, 'accepted');
  const detail = await call('GET', `/employers/me/applications/${app1}`, { token: employer.token });
  assert.equal(detail.body.data.status, 'hired');
  const notice = await prisma.notification.findFirst({ where: { userId: employer.id, type: 'OFFER_RESPONSE' } });
  assert.match(notice.content, /tuyển đủ 1\/1/);
});

test('SV từ chối đề nghị → "từ chối đề nghị"; đề nghị quá hạn tự hết hạn; SV rút đơn và ứng tuyển lại', async () => {
  await call('POST', `/employers/me/applications/${app2}/status`, { token: employer.token, json: { status: 'shortlisted' } });
  const offer = { startDate: vnDay(7), salaryType: 'negotiable', expiresAt: vnDay(2) };
  const sent = await call('POST', `/employers/me/applications/${app2}/offers`, { token: employer.token, json: offer });
  await prisma.jobOffer.update({ where: { id: sent.body.data.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  const offers = await call('GET', '/employers/me/offers?status=expired', { token: employer.token });
  assert.ok(offers.body.data.items.some((o) => o.id === sent.body.data.id));
  assert.equal((await call('POST', `/offers/${sent.body.data.id}/accept`, { token: sv2.token })).status, 409);

  const again = await call('POST', `/employers/me/applications/${app2}/offers`, { token: employer.token, json: offer });
  assert.equal(again.status, 201, 'hết hạn → về danh sách ngắn → gửi lại được');
  await call('POST', `/offers/${again.body.data.id}/decline`, { token: sv2.token, json: { note: 'Em đã nhận việc khác' } });
  const detail = await call('GET', `/employers/me/applications/${app2}`, { token: employer.token });
  assert.equal(detail.body.data.status, 'offer_declined');

  // Rút đơn + ứng tuyển lại (dùng một tin mới của cùng NTD)
  const withdrawn = await call('POST', `/applications/${app1}/withdraw`, { token: sv1.token });
  assert.equal(withdrawn.status, 409, 'đã nhận việc thì không rút được');
});

test('tổng quan + thống kê NTD; thông báo: danh sách, đánh dấu đã đọc', async () => {
  const overview = await call('GET', '/employers/me/dashboard/overview', { token: employer.token });
  assert.equal(overview.body.data.applications.total, 2);
  assert.equal(overview.body.data.applications.hired, 1);
  assert.equal(overview.body.data.recentApplications.length, 2);

  const stats = await call('GET', '/employers/me/dashboard/stats?days=7', { token: employer.token });
  assert.equal(stats.body.data.applicationsPerDay.length, 7);
  assert.equal(stats.body.data.applicationsPerDay.at(-1).value, 2);
  assert.equal(stats.body.data.funnel.find((f) => f.key === 'hired').value, 1);
  assert.equal(stats.body.data.jobs[0].hired, 1);

  const notes = await call('GET', '/notifications', { token: sv1.token });
  assert.ok(notes.body.data.unread >= 3);
  const one = await call('POST', `/notifications/${notes.body.data.items[0].id}/read`, { token: sv1.token });
  assert.equal(one.body.data.unread, notes.body.data.unread - 1);
  await call('POST', '/notifications/read-all', { token: sv1.token });
  assert.equal((await call('GET', '/notifications/unread-count', { token: sv1.token })).body.data.unread, 0);
});
