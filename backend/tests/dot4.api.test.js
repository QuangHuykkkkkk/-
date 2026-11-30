/**
 * Kiểm thử Đợt 4 với CSDL thật (MySQL trong .env), bám theo tiêu chí nghiệm thu:
 * gửi báo cáo (trùng, giới hạn ngày, tin của mình), hàng đợi Admin (mức nghiêm trọng, gom nhóm, hai Admin cùng nhận),
 * kết luận (ẩn tin, kết quả chung, không lộ người báo cáo), khoá / mở khoá tài khoản, nhật ký, tổng quan Admin.
 *   npm run prisma:seed && npm run test:dot4
 * Tự tạo tài khoản tạm *@dot4test.local và xoá sau khi chạy xong (nhật ký chỉ ghi thêm: xoá riêng các dòng của lần chạy).
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import app from '../src/app.js';
import { REPORT_CONFIG } from '../src/config/reports.js';
import { dateOnlyToDb, isoDatePlus, todayIso } from '../src/utils/date.js';
import { signAccessToken } from '../src/utils/jwt.js';
import { normalizeText } from '../src/utils/text.js';
import { addDays, addMinutes } from '../src/utils/vnTime.js';

process.env.SCHEDULER_ENABLED = 'false';
process.env.NOTIFICATION_EMAILS = 'false';

const prisma = new PrismaClient();
const DOMAIN = '@dot4test.local';
const STAMP = Date.now();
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
  return { status: res.status, body: json, data: json?.data, text };
};

const makeUser = async (role, name, extra = {}) => {
  const roleRow = await prisma.role.findUnique({ where: { code: role } });
  const user = await prisma.user.create({
    data: {
      email: `${name}-${STAMP}${DOMAIN}`,
      fullName: `Người ${name}`,
      passwordHash: 'x',
      roleId: roleRow.id,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
      ...extra,
    },
  });
  return { user, token: signAccessToken({ sub: user.id, role: role.toLowerCase() }) };
};

const makeEmployer = async (name) => {
  const account = await makeUser('EMPLOYER', name);
  const profile = await prisma.employerProfile.create({
    data: { userId: account.user.id, companyName: `Đơn vị ${name}`, verificationStatus: 'VERIFIED', verifiedAt: new Date() },
  });
  return { ...account, profile };
};

const makeJob = (employer, title, extra = {}) =>
  prisma.jobPost.create({
    data: {
      employerProfileId: employer.profile.id,
      title,
      industryId: ctx.industry.id,
      description: 'Mô tả',
      salaryMin: 25000,
      salaryMax: 30000,
      salaryUnit: 'HOUR',
      headcount: 3,
      provinceId: ctx.ward.parentId,
      locationId: ctx.ward.id,
      useEmployerAddress: false,
      workAddress: '1 Lê Lợi',
      applicationDeadline: dateOnlyToDb(isoDatePlus(10)),
      status: 'PUBLISHED',
      publishedAt: new Date(),
      searchText: normalizeText(title),
      ...extra,
    },
  });

const makeStudent = async (name) => {
  const account = await makeUser('STUDENT', name);
  const profile = await prisma.studentProfile.create({ data: { userId: account.user.id } });
  return { ...account, profile };
};

const report = (token, target, reason, extra = {}) =>
  call('POST', '/reports', {
    token,
    body: {
      ...target,
      reasonId: ctx.reasons[reason].id,
      description: 'Nhà tuyển dụng yêu cầu chuyển tiền trước khi phỏng vấn.',
      evidenceFileIds: [],
      ...extra,
    },
  });
const onJob = (job) => ({ targetType: 'job_post', jobPostId: job.id });

const latestNotification = (userId, type) => prisma.notification.findFirst({ where: { userId, type }, orderBy: { id: 'desc' } });

before(async () => {
  firstAuditId = (await prisma.auditLog.findFirst({ orderBy: { id: 'desc' }, select: { id: true } }))?.id ?? 0;
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;

  ctx.industry = await prisma.industry.findFirst({ where: { isActive: true } });
  ctx.ward = await prisma.location.findFirst({ where: { level: 'WARD', isActive: true } });
  const reasons = await prisma.reportReasonType.findMany({ where: { isActive: true } });
  ctx.reasons = Object.fromEntries(reasons.map((r) => [r.code, r]));
  [ctx.admin, ctx.admin2, ctx.employer, ctx.employer2] = await Promise.all([
    makeUser('ADMIN', 'admin'),
    makeUser('ADMIN', 'admin2'),
    makeEmployer('ntd'),
    makeEmployer('ntd2'),
  ]);
  ctx.students = await Promise.all(['sv1', 'sv2', 'sv3', 'sv4'].map(makeStudent));
});

after(async () => {
  await prisma.auditLog.deleteMany({ where: { id: { gt: firstAuditId } } });
  await prisma.report.deleteMany({ where: { reporter: { email: { endsWith: DOMAIN } } } });
  await prisma.application.deleteMany({ where: { studentProfile: { user: { email: { endsWith: DOMAIN } } } } });
  await prisma.fileUpload.deleteMany({ where: { owner: { email: { endsWith: DOMAIN } } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await prisma.$disconnect();
  server.close();
});

test('Danh mục có đủ 7 lý do đúng mức nghiêm trọng', async () => {
  const res = await call('GET', '/catalog/report-reasons?active=true');
  const severity = Object.fromEntries(res.data.items.map((r) => [r.code, r.severity]));
  assert.deepEqual(
    {
      deposit_request: severity.deposit_request,
      id_retention: severity.id_retention,
      other_scam: severity.other_scam,
      fake_company: severity.fake_company,
      job_mismatch: severity.job_mismatch,
      inappropriate: severity.inappropriate,
      spam: severity.spam,
    },
    { deposit_request: 3, id_retention: 3, other_scam: 3, fake_company: 2, job_mismatch: 2, inappropriate: 1, spam: 1 },
  );
});

test('Gửi báo cáo: kiểm tra dữ liệu, trùng đối tượng, tin của chính mình, bằng chứng của người khác', async () => {
  const [s1, s2] = ctx.students;
  ctx.job = await makeJob(ctx.employer, 'Cộng tác viên online dot4');

  assert.equal((await report(null, onJob(ctx.job), 'spam')).status, 401);
  assert.equal((await report(ctx.admin.token, onJob(ctx.job), 'spam')).status, 403);
  const short = await report(s1.token, onJob(ctx.job), 'spam', { description: 'Ngắn' });
  assert.equal(short.status, 422);
  assert.ok(short.body.fields.description);
  assert.equal((await report(s1.token, onJob({ id: 999999999 }), 'spam')).status, 404);

  const own = await report(ctx.employer.token, onJob(ctx.job), 'spam');
  assert.equal(own.status, 403);
  assert.equal(own.body.code, 'OWN_TARGET');

  const foreign = await prisma.fileUpload.create({
    data: { ownerId: s2.user.id, purpose: 'REPORT_EVIDENCE', originalName: 'a.png', mimeType: 'image/png', sizeBytes: 1, storageKey: `private/t-${STAMP}.png` },
  });
  const stolen = await report(s1.token, onJob(ctx.job), 'spam', { evidenceFileIds: [foreign.id] });
  assert.equal(stolen.status, 422);

  const mine = await prisma.fileUpload.create({
    data: { ownerId: s1.user.id, purpose: 'REPORT_EVIDENCE', originalName: 'b.png', mimeType: 'image/png', sizeBytes: 1, storageKey: `private/t2-${STAMP}.png` },
  });
  const created = await report(s1.token, onJob(ctx.job), 'spam', { evidenceFileIds: [mine.id] });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  ctx.report1 = created.data.id;

  const dup = await report(s1.token, onJob(ctx.job), 'deposit_request');
  assert.equal(dup.status, 409);
  assert.equal(dup.body.code, 'REPORT_ALREADY_OPEN');
  assert.equal(dup.body.reportId, ctx.report1);

  // Hai request song song của cùng một người → chỉ một báo cáo
  const pair = await Promise.all([report(s2.token, onJob(ctx.job), 'deposit_request'), report(s2.token, onJob(ctx.job), 'deposit_request')]);
  assert.deepEqual(pair.map((r) => r.status).sort(), [201, 409]);
  ctx.report2 = pair.find((r) => r.status === 201).data.id;

  // Bằng chứng: chỉ người gửi và Admin xem được
  assert.equal((await call('GET', `/files/${mine.id}/view-url`, { token: ctx.employer.token })).status, 403);
  assert.equal((await call('GET', `/files/${mine.id}/view-url`, { token: ctx.admin.token })).status, 200);
});

test('Giới hạn báo cáo mỗi ngày → 429 DAILY_LIMIT { retryAt }', async () => {
  const s4 = ctx.students[3];
  await prisma.report.createMany({
    data: Array.from({ length: REPORT_CONFIG.dailyLimit }, () => ({ reporterId: s4.user.id, targetType: 'JOB_POST', status: 'RESOLVED' })),
  });
  const res = await report(s4.token, onJob(ctx.job), 'spam');
  assert.equal(res.status, 429);
  assert.equal(res.body.code, 'DAILY_LIMIT');
  assert.ok(new Date(res.body.retryAt) > new Date());
  await prisma.report.deleteMany({ where: { reporterId: s4.user.id } });
});

test('Hàng đợi: mức 3 lên đầu, số báo cáo khác, gom theo đối tượng, chỉ Admin', async () => {
  assert.equal((await call('GET', '/admin/reports', { token: ctx.students[0].token })).status, 403);
  const all = await call('GET', '/admin/reports?tab=pending&pageSize=100', { token: ctx.admin.token });
  const severities = all.data.items.map((i) => i.severity);
  assert.deepEqual(severities, [...severities].sort((a, b) => b - a));
  const item = all.data.items.find((i) => i.id === ctx.report2);
  assert.equal(item.severity, 3);
  assert.equal(item.otherOpenCount, 1);

  const grouped = await call('GET', '/admin/reports?tab=pending&grouped=1&pageSize=100', { token: ctx.admin.token });
  const group = grouped.data.items.find((i) => i.target.type === 'job_post' && i.target.id === ctx.job.id);
  assert.equal(group.reportCount, 2);
  assert.equal(group.severity, 3);
  assert.deepEqual([...group.reportIds].sort(), [ctx.report1, ctx.report2].sort());
});

test('Hai Admin cùng nhận → chỉ một người được xử lý; người kia chỉ xem', async () => {
  const [a, b] = await Promise.all([
    call('POST', `/admin/reports/${ctx.report2}/assign`, { token: ctx.admin.token }),
    call('POST', `/admin/reports/${ctx.report2}/assign`, { token: ctx.admin2.token }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  ctx.owner = a.status === 200 ? ctx.admin : ctx.admin2;
  ctx.other = a.status === 200 ? ctx.admin2 : ctx.admin;
  const lost = a.status === 409 ? a : b;
  assert.equal(lost.body.code, 'ALREADY_ASSIGNED');
  assert.equal(lost.body.assignedTo.id, ctx.owner.user.id);

  const viewOnly = await call('GET', `/admin/reports/${ctx.report2}`, { token: ctx.other.token });
  assert.deepEqual(viewOnly.data.allowedActions, []);
  const denied = await call('POST', `/admin/reports/${ctx.report2}/resolve`, {
    token: ctx.other.token,
    body: { resolution: 'no_violation', note: 'x' },
  });
  assert.equal(denied.status, 409);

  const noted = await call('POST', `/admin/reports/${ctx.report2}/actions`, { token: ctx.owner.token, body: { actionType: 'note', note: 'Đã đối chiếu' } });
  assert.ok(noted.data.actions.some((x) => x.type === 'note' && x.note === 'Đã đối chiếu'));
  assert.equal(noted.data.target.moderation.id, ctx.job.id);
  assert.ok(noted.data.employerSummary.pastReports);
});

test('Ẩn tin + áp dụng cho báo cáo cùng đối tượng: gỡ khỏi trang công khai, kết quả chung, không lộ người báo cáo', async () => {
  const [s1, s2, s3] = ctx.students;
  await prisma.savedJob.create({ data: { studentProfileId: s3.profile.id, jobPostId: ctx.job.id } });

  const missing = await call('POST', `/admin/reports/${ctx.report2}/resolve`, { token: ctx.owner.token, body: { resolution: 'job_hidden', note: 'Rõ ràng' } });
  assert.equal(missing.status, 422);
  assert.ok(missing.body.fields.warningMessage);

  const body = { resolution: 'job_hidden', note: 'Đối chiếu ảnh chuyển khoản', warningMessage: 'Tin yêu cầu đặt cọc', applyToRelatedIds: [ctx.report1] };
  const headers = { 'Idempotency-Key': `dot4-resolve-${STAMP}` };
  const res = await call('POST', `/admin/reports/${ctx.report2}/resolve`, { token: ctx.owner.token, body, headers });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual([...res.data.resolvedIds].sort(), [ctx.report1, ctx.report2].sort());
  const again = await call('POST', `/admin/reports/${ctx.report2}/resolve`, { token: ctx.owner.token, body, headers });
  assert.equal(again.data.replayed, true);

  assert.equal((await prisma.jobPost.findUnique({ where: { id: ctx.job.id } })).status, 'HIDDEN');
  const pub = await call('GET', `/jobs/x-${ctx.job.id}`);
  assert.ok([404, 410].includes(pub.status), `status ${pub.status}`);

  const mine = await call('GET', '/me/reports', { token: s2.token });
  assert.equal(mine.data.items[0].publicOutcome, 'Đã xử lý: tin đã bị gỡ');
  assert.equal(mine.text.includes('Đối chiếu ảnh chuyển khoản'), false);
  assert.ok(await latestNotification(s1.user.id, 'report.resolved'));
  assert.ok(await latestNotification(s3.user.id, 'saved_job.closed'));

  const toEmployer = await prisma.notification.findMany({ where: { userId: ctx.employer.user.id } });
  assert.equal(toEmployer.length, 1);
  const employerView = await call('GET', `/employer/jobs/${ctx.job.id}`, { token: ctx.employer.token });
  const leaked = JSON.stringify(toEmployer) + employerView.text;
  [s1, s2].forEach((s) => {
    assert.equal(leaked.includes(s.user.email), false);
    assert.equal(leaked.includes(s.user.fullName), false);
  });

  // Đã kết luận → báo cáo lại được
  assert.equal((await report(s2.token, { targetType: 'employer', employerId: ctx.employer.profile.id }, 'fake_company')).status, 201);
});

test('Yêu cầu chỉnh sửa: tin về "Cần chỉnh sửa", NTD thấy lý do và sửa, gửi duyệt lại được', async () => {
  const job = await makeJob(ctx.employer, 'Phục vụ dot4 cần sửa');
  const created = await report(ctx.students[0].token, onJob(job), 'job_mismatch');
  await call('POST', `/admin/reports/${created.data.id}/assign`, { token: ctx.admin.token });
  const res = await call('POST', `/admin/reports/${created.data.id}/resolve`, {
    token: ctx.admin.token,
    body: { resolution: 'request_changes', note: 'Mô tả chưa khớp', warningMessage: 'Vui lòng ghi rõ công việc thực tế' },
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const view = await call('GET', `/employer/jobs/${job.id}`, { token: ctx.employer.token });
  assert.equal(view.data.status, 'changes_requested');
  assert.equal(view.data.lastModeration.reason, 'Vui lòng ghi rõ công việc thực tế');
  const saved = await call('PUT', `/employer/jobs/${job.id}`, {
    token: ctx.employer.token,
    body: { ...view.data, title: 'Phục vụ dot4 đã sửa', version: view.data.version },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.data.title, 'Phục vụ dot4 đã sửa');
  const mine = await call('GET', '/me/reports', { token: ctx.students[0].token });
  assert.equal(mine.data.items[0].publicOutcome, 'Đã xử lý: đã nhắc nhở nhà tuyển dụng');
});

const makeApplication = (student, job, extra = {}) =>
  prisma.application.create({
    data: {
      jobPostId: job.id,
      studentProfileId: student.profile.id,
      activeSlot: 1,
      profileSnapshot: { fullName: student.user.fullName },
      jobSnapshot: {},
      ...extra,
    },
  });

test('Khoá NTD: xem ảnh hưởng, bắt buộc lý do + email, ẩn tin, huỷ lịch, thu hồi đề nghị, chặn ngay phiên đang dùng', async () => {
  const [s1, s2, s3] = ctx.students;
  const { employer2 } = ctx;
  const job = await makeJob(employer2, 'Pha chế dot4');
  const waiting = await makeJob(employer2, 'Tin chờ duyệt dot4', { status: 'PENDING', publishedAt: null });
  await prisma.jobPostRevision.create({ data: { jobPostId: waiting.id, kind: 'NEW', data: { title: waiting.title } } });
  const a1 = await makeApplication(s1, job, { status: 'INTERVIEWING' });
  const a2 = await makeApplication(s2, job, { status: 'OFFERED' });
  await makeApplication(s3, job);
  const interview = await prisma.interview.create({
    data: { applicationId: a1.id, scheduledAt: addDays(new Date(), 2), durationMinutes: 30, mode: 'PHONE', status: 'CONFIRMED' },
  });
  const past = await prisma.interview.create({
    data: { applicationId: a1.id, scheduledAt: addMinutes(new Date(), -600), durationMinutes: 30, mode: 'PHONE', status: 'COMPLETED' },
  });
  const offer = await prisma.jobOffer.create({
    data: { applicationId: a2.id, status: 'PENDING', positionTitle: 'Pha chế', expiresAt: addDays(new Date(), 3), versionNo: 1 },
  });
  ctx.lockJob = job;

  const url = `/admin/users/${employer2.user.id}`;
  const impact = await call('GET', `${url}/lock-impact`, { token: ctx.admin.token });
  assert.deepEqual(
    [impact.data.hiddenJobs, impact.data.pendingJobs, impact.data.activeApplications, impact.data.upcomingInterviews, impact.data.openOffers],
    [1, 1, 3, 1, 1],
  );
  assert.ok(impact.data.notes.includes('Lịch sử ứng tuyển và dữ liệu kiểm duyệt được giữ nguyên'));

  const lock = (body) => call('POST', `${url}/lock`, { token: ctx.admin.token, body });
  assert.ok((await lock({ confirmEmail: employer2.user.email })).body.fields.reason);
  assert.equal((await lock({ reason: 'Lừa đảo', confirmEmail: 'sai@x.vn' })).body.code, 'EMAIL_MISMATCH');
  assert.equal((await call('POST', `/admin/users/${ctx.admin2.user.id}/lock`, { token: ctx.admin.token, body: {} })).status, 403);
  assert.equal((await call('POST', `/admin/users/${ctx.admin.user.id}/lock`, { token: ctx.admin.token, body: {} })).status, 403);

  const ok = await lock({ reason: 'Lừa đảo nội bộ', publicMessage: 'Vi phạm quy định an toàn', confirmEmail: employer2.user.email });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.deepEqual([ok.data.hiddenJobs, ok.data.cancelledInterviews, ok.data.revokedOffers], [1, 1, 1]);

  // Access token đang dùng bị chặn ngay, chỉ thấy nội dung công khai
  const blocked = await call('GET', '/auth/me', { token: employer2.token });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.code, 'ACCOUNT_LOCKED');
  assert.equal(blocked.body.lockReason, 'Vi phạm quy định an toàn');

  assert.equal((await prisma.jobPost.findUnique({ where: { id: job.id } })).status, 'HIDDEN');
  assert.equal((await prisma.interview.findUnique({ where: { id: interview.id } })).status, 'CANCELLED');
  assert.equal((await prisma.interview.findUnique({ where: { id: past.id } })).status, 'COMPLETED');
  assert.equal((await prisma.jobOffer.findUnique({ where: { id: offer.id } })).status, 'WITHDRAWN');
  assert.equal(await prisma.application.count({ where: { jobPostId: job.id, activeSlot: 1 } }), 3);
  const cancelled = await latestNotification(s1.user.id, 'interview.cancelled');
  assert.ok(cancelled && !cancelled.content.includes('Lừa đảo'));
  assert.ok(await latestNotification(s2.user.id, 'offer.revoked'));

  // Không duyệt / hiển thị lại tin của NTD đang bị khoá
  const approve = await call('POST', `/admin/moderation/jobs/${waiting.id}/decision`, { token: ctx.admin.token, body: { action: 'approve' } });
  assert.equal(approve.body.code, 'EMPLOYER_LOCKED');
  const unhide = await call('POST', `/admin/moderation/jobs/${job.id}/decision`, { token: ctx.admin.token, body: { action: 'unhide' } });
  assert.equal(unhide.body.code, 'EMPLOYER_LOCKED');
});

test('Mở khoá: cần lý do, tin không tự hiện lại, lịch sử ghi ai / khi nào / vì sao', async () => {
  const { employer2 } = ctx;
  const url = `/admin/users/${employer2.user.id}`;
  assert.equal((await call('POST', `${url}/unlock`, { token: ctx.admin.token, body: {} })).status, 422);
  const res = await call('POST', `${url}/unlock`, { token: ctx.admin.token, body: { reason: 'Đã xác minh lại' } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.data.reopenedJobs, 1);

  const view = await call('GET', `/employer/jobs/${ctx.lockJob.id}`, { token: employer2.token });
  assert.equal(view.data.status, 'changes_requested');

  const detail = await call('GET', url, { token: ctx.admin.token });
  assert.deepEqual(detail.data.statusHistory.map((h) => [h.from, h.to]), [['locked', 'active'], ['active', 'locked']]);
  assert.equal(detail.data.statusHistory[0].actor.id, ctx.admin.user.id);
  assert.equal(detail.data.statusHistory[1].reason, 'Lừa đảo nội bộ');
  assert.ok(detail.data.allowedActions.includes('lock'));
});

test('Kết luận "khoá tài khoản" khoá và đóng báo cáo cùng lúc; sai email thì không thay đổi gì', async () => {
  const employer = await makeEmployer('ntd3');
  const job = await makeJob(employer, 'Tin lừa đảo dot4');
  const created = await report(ctx.students[0].token, onJob(job), 'other_scam');
  const url = `/admin/reports/${created.data.id}`;
  await call('POST', `${url}/assign`, { token: ctx.admin.token });
  const resolve = (confirmEmail) =>
    call('POST', `${url}/resolve`, {
      token: ctx.admin.token,
      body: { resolution: 'account_locked', note: 'Xác nhận lừa đảo', lock: { reason: 'Lừa đảo', confirmEmail } },
    });
  assert.equal((await resolve('sai@x.vn')).body.code, 'EMAIL_MISMATCH');
  assert.equal((await prisma.report.findUnique({ where: { id: created.data.id } })).status, 'REVIEWING');
  assert.equal((await prisma.user.findUnique({ where: { id: employer.user.id } })).status, 'ACTIVE');

  assert.equal((await resolve(employer.user.email)).status, 200);
  assert.equal((await prisma.user.findUnique({ where: { id: employer.user.id } })).status, 'LOCKED');
  const history = await prisma.accountStatusHistory.findFirst({ where: { userId: employer.user.id } });
  assert.equal(history.reportId, created.data.id);
  assert.equal((await prisma.jobPost.findUnique({ where: { id: job.id } })).status, 'HIDDEN');
});

test('Danh sách người dùng: lọc, sắp xếp, CSV không có SĐT và che email', async () => {
  const q = `q=${STAMP}`;
  const employers = await call('GET', `/admin/users?${q}&role=employer&sort=email`, { token: ctx.admin.token });
  assert.equal(employers.data.total, 3);
  const emails = employers.data.items.map((u) => u.email);
  assert.deepEqual(emails, [...emails].sort());
  const locked = await call('GET', `/admin/users?${q}&status=locked`, { token: ctx.admin.token });
  assert.equal(locked.data.total, 1);

  await prisma.user.update({ where: { id: ctx.students[0].user.id }, data: { phone: `07${String(STAMP).slice(-8)}` } });
  const csv = await call('GET', `/admin/users/export.csv?${q}`, { token: ctx.admin.token });
  assert.equal(csv.status, 200);
  assert.equal(csv.text.includes(ctx.students[0].user.email), false);
  assert.equal(csv.text.includes(String(STAMP).slice(-8)), false);
});

test('Nhật ký: lọc theo người / nhóm / đối tượng, có trước–sau, con trỏ, CSV, chỉ đọc', async () => {
  const day = `from=${todayIso()}&to=${todayIso()}`;
  const get = (query) => call('GET', `/admin/audit-logs?${query}`, { token: ctx.admin.token });

  const forJob = await get(`entityType=job_post&entityId=${ctx.lockJob.id}`);
  const actions = forJob.data.items.map((i) => i.action);
  assert.ok(actions.includes('job_post.hidden_by_lock') && actions.includes('job_post.reopened_by_unlock'), actions.join());
  const hidden = forJob.data.items.find((i) => i.action === 'job_post.hidden_by_lock');
  assert.deepEqual(hidden.changes, [{ field: 'status', label: 'Trạng thái', before: 'Đang tuyển', after: 'Bị ẩn' }]);
  assert.equal(hidden.actor.id, ctx.admin.user.id);
  assert.equal(hidden.entity.url, `/admin/kiem-duyet-tin/${ctx.lockJob.id}`);
  assert.match(hidden.ip, /\*|localhost/);

  const accounts = await get(`${day}&group=accounts&actorId=${ctx.admin.user.id}`);
  assert.ok(accounts.data.items.length >= 3);
  assert.ok(accounts.data.items.every((i) => i.group === 'accounts' && i.actor.id === ctx.admin.user.id));
  assert.ok((await get(`userId=${ctx.employer2.user.id}`)).data.items.some((i) => i.action === 'account.unlocked'));

  // Con trỏ: trang 2 → quay lại đúng trang 1
  await prisma.auditLog.createMany({
    data: Array.from({ length: 60 }, () => ({
      action: 'account.verified', groupKey: 'accounts', entityType: 'user', entityId: ctx.admin.user.id,
    })),
  });
  const first = await get(`entityType=user&entityId=${ctx.admin.user.id}`);
  assert.equal(first.data.items.length, 50);
  assert.equal(first.data.prevCursor, null);
  const second = await get(`entityType=user&entityId=${ctx.admin.user.id}&cursor=${first.data.nextCursor}`);
  assert.equal(second.data.nextCursor, null);
  const back = await get(`entityType=user&entityId=${ctx.admin.user.id}&cursor=${second.data.prevCursor}`);
  assert.deepEqual(back.data.items.map((i) => i.id), first.data.items.map((i) => i.id));
  assert.equal((await get(`${day}&actor=system`)).data.items.every((i) => i.actor === null), true);

  const csv = await call('GET', `/admin/audit-logs/export.csv?${day}&group=accounts`, { token: ctx.admin.token });
  assert.ok(csv.text.includes('Khoá tài khoản'));
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.equal((await call(method, `/admin/audit-logs/${hidden.id}`, { token: ctx.admin.token })).status, 404);
  }
  assert.equal((await get('')).status, 200);
  assert.equal((await call('GET', '/admin/audit-logs', { token: ctx.students[0].token })).status, 403);
});

test('Tổng quan Admin: thẻ việc cần xử lý khớp badge thanh bên', async () => {
  const dash = await call('GET', '/admin/dashboard?range=7', { token: ctx.admin.token });
  assert.equal(dash.status, 200, JSON.stringify(dash.body));
  const counts = await call('GET', '/admin/queue-counts', { token: ctx.admin.token });
  const { queues } = dash.data;
  assert.deepEqual(counts.data, {
    verifications: queues.verificationsPending.count,
    jobs: queues.jobsPending.count,
    reports: queues.reportsOpen.count,
  });
  assert.equal(dash.data.stats.length, 8);
  assert.ok(dash.data.stats.every((s) => s.spark.length === 30));
  assert.equal(dash.data.series.applicationsDaily.length, 7);
  assert.ok(dash.data.series.applicationsDaily.at(-1).applications >= 3);
  assert.ok(dash.data.recentModeration.length > 0);
  const workload = dash.data.adminWorkload.reduce((sum, w) => sum + w.openReports, 0);
  assert.equal(workload, queues.reportsOpen.count);
  assert.equal((await call('GET', '/admin/dashboard', { token: ctx.employer.token })).status, 403);
});
