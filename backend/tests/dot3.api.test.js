/**
 * Kiểm thử luồng Đợt 3 với CSDL thật (MySQL trong .env), bám theo tiêu chí nghiệm thu:
 * xem xét → hẹn phỏng vấn → SV xác nhận / xin đổi giờ → ghi kết quả → gửi đề nghị (phiên bản) → SV chấp nhận → Đã tuyển;
 * bỏ qua phỏng vấn, thu hồi, từ chối đề nghị, từ chối ứng viên, thao tác hàng loạt, thông báo, trang tổng quan.
 *   npm run prisma:seed && npm run test:dot3
 * Tự tạo tài khoản tạm *@dot3test.local và xoá sau khi chạy xong.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import app from '../src/app.js';
import { expireOverdueOffers } from '../src/modules/offers/offer.service.js';
import { dateOnlyToDb, isoDatePlus } from '../src/utils/date.js';
import { signAccessToken } from '../src/utils/jwt.js';
import { normalizeText } from '../src/utils/text.js';
import { vnDateTime } from '../src/utils/vnTime.js';

process.env.SCHEDULER_ENABLED = 'false';
// Không gửi email thật qua SMTP trong .env khi kiểm thử
process.env.NOTIFICATION_EMAILS = 'false';

const prisma = new PrismaClient();
const DOMAIN = '@dot3test.local';
const STAMP = Date.now();
const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
let server;
let base;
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
  const user = await prisma.user.create({
    data: { email: `${name}-${STAMP}${DOMAIN}`, passwordHash: 'x', role, status: 'ACTIVE', emailVerifiedAt: new Date(), ...extra },
  });
  return { user, token: signAccessToken({ sub: user.id, role: role.toLowerCase() }) };
};

/** Sinh viên đủ hồ sơ để ứng tuyển, rảnh 07:00–23:00 mọi ngày */
const makeStudent = async (name, n) => {
  const { user, token } = await makeUser('STUDENT', name, { fullName: `Sinh Viên ${name}`, phone: `08${String(STAMP + n).slice(-8)}` });
  const profile = await prisma.studentProfile.create({
    data: {
      userId: user.id,
      school: 'Trường Đại học Kiểm Thử',
      major: 'Marketing',
      contactSharePolicy: 'ON_INTERVIEW',
      availabilityUpdatedAt: new Date(),
      availabilities: { create: DAYS.map((dayOfWeek) => ({ dayOfWeek, startTime: '07:00', endTime: '23:00' })) },
      skills: { create: [{ skillId: ctx.skills[0].id, level: 3 }] },
    },
  });
  return { user, token, profile };
};

const makeJob = (title) =>
  prisma.jobPost.create({
    data: {
      employerProfileId: ctx.employerProfile.id,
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
      schedules: { create: ['MONDAY', 'WEDNESDAY'].map((dayOfWeek) => ({ dayOfWeek, startTime: '18:00', endTime: '22:00' })) },
      skills: { create: [{ skillId: ctx.skills[0].id, isRequired: true }] },
    },
  });

const apply = async (student, job, cvId = null) => {
  const res = await call('POST', '/applications', { token: student.token, body: { jobId: job.id, cvId } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.data.applicationId;
};

const appDetail = (id, query = '') => call('GET', `/employer/applications/${id}${query}`, { token: ctx.employer.token });

const latestNotification = (userId, type) => prisma.notification.findFirst({ where: { userId, type }, orderBy: { id: 'desc' } });

const offerBody = (extra = {}) => ({
  positionTitle: 'Phục vụ ca tối',
  salaryAmount: '24.000',
  salaryUnit: 'hour',
  salaryNote: 'Trả cuối tuần',
  workLocation: '1 Lê Lợi',
  startDate: isoDatePlus(5),
  scheduleNote: 'Tối T2, T4 18:00–22:00',
  content: 'Chúng tôi rất vui mời bạn làm việc.',
  conditionsNote: 'Thử việc 1 tuần',
  expiresInDays: 7,
  ...extra,
});

before(async () => {
  ctx.ward = await prisma.location.findFirst({ where: { level: 'WARD', isActive: true } });
  ctx.industry = await prisma.industry.findFirst({ where: { parentId: { not: null }, isActive: true } });
  ctx.skills = await prisma.skill.findMany({ where: { isActive: true }, take: 3, orderBy: { id: 'asc' } });
  if (!ctx.ward || !ctx.industry || ctx.skills.length < 2) throw new Error('Chưa có danh mục — chạy `npm run prisma:seed` trước');

  ctx.employer = await makeUser('EMPLOYER', 'ntd', { fullName: 'NTD Thử' });
  ctx.employerProfile = await prisma.employerProfile.create({
    data: { userId: ctx.employer.user.id, companyName: `Quán Thử ${STAMP}`, verificationStatus: 'VERIFIED', verifiedAt: new Date() },
  });
  ctx.otherEmployer = await makeUser('EMPLOYER', 'ntd2');
  await prisma.employerProfile.create({ data: { userId: ctx.otherEmployer.user.id, companyName: 'Đơn vị khác' } });
  ctx.sv = await makeStudent('a', 1);
  ctx.sv2 = await makeStudent('b', 2);
  ctx.job = await makeJob('Phục vụ ca tối Đợt 3');
  ctx.job2 = await makeJob('Pha chế Đợt 3');
  ctx.job3 = await makeJob('Thu ngân Đợt 3');

  // CV (tệp riêng tư) để kiểm tra quyền xem của NTD
  const file = await prisma.fileUpload.create({
    data: { ownerId: ctx.sv.user.id, purpose: 'CV', originalName: 'cv.pdf', mimeType: 'application/pdf', sizeBytes: 10, storageKey: `private/test/${STAMP}.pdf` },
  });
  ctx.cv = await prisma.studentCv.create({ data: { studentProfileId: ctx.sv.profile.id, fileId: file.id, title: 'CV', isDefault: true } });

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
  await prisma.jobPost.deleteMany({ where: { employerProfile: { userId: { in: ids } } } });
  await prisma.studentCv.deleteMany({ where: { studentProfile: { userId: { in: ids } } } });
  await prisma.fileUpload.deleteMany({ where: { ownerId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
  server?.close();
});

test('Ứng viên theo tin: thẻ, số đếm, bộ lọc khớp lịch / điểm, chỉ NTD sở hữu xem được', async () => {
  ctx.appId = await apply(ctx.sv, ctx.job, ctx.cv.id);
  ctx.app2Id = await apply(ctx.sv2, ctx.job);

  const submitted = await latestNotification(ctx.employer.user.id, 'application.submitted');
  assert.ok(submitted, 'NTD nhận thông báo đơn mới');
  assert.equal(submitted.digestPending, true, 'email đơn mới của NTD gộp theo ngày');
  assert.ok(await latestNotification(ctx.sv.user.id, 'application.submitted'), 'SV nhận xác nhận');

  const res = await call('GET', `/employer/jobs/${ctx.job.id}/applications`, { token: ctx.employer.token });
  assert.equal(res.status, 200);
  assert.equal(res.data.counts.applied, 2);
  assert.equal(res.data.job.headcount, 3);
  const card = res.data.items.find((i) => i.id === ctx.appId);
  assert.equal(card.unseen, true);
  assert.deepEqual(card.allowedActions, ['review', 'reject']);
  assert.deepEqual(card.scheduleOverlap, { matched: 2, total: 2 });
  assert.equal(card.matchedSkills[0].id, ctx.skills[0].id);
  assert.ok(res.data.scoreNote.includes('tham khảo'));
  assert.deepEqual(res.data.orderedIds, [ctx.app2Id, ctx.appId], 'mới nhất trước');

  const slots = await call('GET', `/employer/jobs/${ctx.job.id}/applications?slots=1@18:00-22:00,3@19:00-21:00`, { token: ctx.employer.token });
  assert.equal(slots.data.total, 2);
  const night = await call('GET', `/employer/jobs/${ctx.job.id}/applications?slots=1@23:00-23:30`, { token: ctx.employer.token });
  assert.equal(night.data.total, 0, 'không rảnh sau 23:00');
  const minScore = await call('GET', `/employer/jobs/${ctx.job.id}/applications?minScore=101`, { token: ctx.employer.token });
  assert.equal(minScore.data.total, 0);
  const byName = await call('GET', `/employer/jobs/${ctx.job.id}/applications?q=${encodeURIComponent('vien a')}`, { token: ctx.employer.token });
  assert.deepEqual(byName.data.items.map((i) => i.id), [ctx.appId]);

  const other = await call('GET', `/employer/jobs/${ctx.job.id}/applications`, { token: ctx.otherEmployer.token });
  assert.equal(other.status, 404);
  assert.equal((await call('GET', `/employer/applications/${ctx.appId}`, { token: ctx.otherEmployer.token })).status, 404);
});

test('Chi tiết ứng viên: liên hệ bị che, nav J/K, đánh dấu đã xem, ghi chú nội bộ, xem CV có kiểm tra quyền', async () => {
  const d = await appDetail(ctx.appId);
  assert.equal(d.status, 200);
  assert.equal(d.data.contact.visible, false);
  assert.equal(d.data.contact.phone, undefined, 'không lộ SĐT');
  assert.ok(d.data.contact.phoneMasked.includes('*'));
  assert.equal(d.data.nav.prevId, ctx.app2Id);
  assert.equal(d.data.nav.nextId, null);
  assert.equal(d.data.cv.fileId, ctx.cv.fileId);
  assert.ok(!d.data.allowedActions.includes('hire'), 'NTD không có nút Đã tuyển');

  assert.equal((await call('POST', `/employer/applications/${ctx.appId}/seen`, { token: ctx.employer.token })).status, 204);
  const list = await call('GET', `/employer/jobs/${ctx.job.id}/applications?unseen=1`, { token: ctx.employer.token });
  assert.deepEqual(list.data.items.map((i) => i.id), [ctx.app2Id]);

  const note = await call('PUT', `/employer/applications/${ctx.appId}/note`, { token: ctx.employer.token, body: { text: 'Nhanh nhẹn' } });
  assert.equal(note.data.internalNote, 'Nhanh nhẹn');
  const studentView = await call('GET', `/student/applications/${ctx.appId}`, { token: ctx.sv.token });
  assert.ok(!JSON.stringify(studentView.data).includes('Nhanh nhẹn'), 'SV không thấy ghi chú nội bộ');

  const cv = await call('GET', `/files/${ctx.cv.fileId}/view-url?applicationId=${ctx.appId}`, { token: ctx.employer.token });
  assert.equal(cv.status, 200);
  assert.ok(cv.data.url);
  assert.equal((await call('GET', `/files/${ctx.cv.fileId}/view-url`, { token: ctx.employer.token })).status, 403);
  assert.equal((await call('GET', `/files/${ctx.cv.fileId}/view-url?applicationId=${ctx.appId}`, { token: ctx.otherEmployer.token })).status, 403);
});

test('Chuyển sang Đang xem xét: kiểm tra version, Idempotency-Key, thông báo SV', async () => {
  const d = await appDetail(ctx.appId);
  const stale = await call('POST', `/employer/applications/${ctx.appId}/transition`, { token: ctx.employer.token, body: { to: 'reviewing', version: d.data.application.version - 1 } });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.code, 'VERSION_CONFLICT');

  const headers = { 'Idempotency-Key': `review-${STAMP}` };
  const ok = await call('POST', `/employer/applications/${ctx.appId}/transition`, { token: ctx.employer.token, headers, body: { to: 'reviewing', version: d.data.application.version } });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.application.status, 'reviewing');
  assert.deepEqual(ok.data.allowedActions, ['schedule_interview', 'send_offer', 'reject']);
  const again = await call('POST', `/employer/applications/${ctx.appId}/transition`, { token: ctx.employer.token, headers, body: { to: 'reviewing', version: d.data.application.version } });
  assert.equal(again.status, 200, 'gửi lại cùng khoá không lỗi');
  assert.equal(again.data.replayed, true);

  const twice = await call('POST', `/employer/applications/${ctx.appId}/transition`, { token: ctx.employer.token, body: { to: 'reviewing', version: ok.data.application.version } });
  assert.equal(twice.status, 409);
  assert.equal(twice.body.code, 'TRANSITION_NOT_ALLOWED');
  assert.equal(twice.body.currentStatus, 'reviewing');
  assert.ok(await latestNotification(ctx.sv.user.id, 'application.reviewing'));
});

test('Hẹn phỏng vấn: gợi ý trong lịch rảnh, cảnh báo ngoài lịch / trùng lịch, đơn chuyển Mời phỏng vấn, liên hệ hiện ra', async () => {
  const draft = await call('GET', `/employer/applications/${ctx.appId}/interview-draft`, { token: ctx.employer.token });
  assert.equal(draft.status, 200);
  assert.equal(draft.data.roundNo, 1);
  assert.ok(draft.data.suggestions.length >= 3 && draft.data.suggestions.length <= 5, 'gợi ý 3–5 khung');
  ctx.slot = draft.data.suggestions[0];

  const outside = vnDateTime(isoDatePlus(2), '03:00');
  const check = await call('GET', `/employer/applications/${ctx.appId}/interview-check?startsAt=${encodeURIComponent(outside.toISOString())}&duration=30`, { token: ctx.employer.token });
  assert.ok(check.data.warnings.some((w) => w.code === 'OUTSIDE_AVAILABILITY'));

  const bad = await call('POST', '/employer/interviews', { token: ctx.employer.token, body: { applicationId: ctx.appId, startsAt: ctx.slot.startsAt, durationMinutes: 30, mode: 'online', meetingUrl: 'http://meet.example.com' } });
  assert.equal(bad.status, 422);
  assert.ok(bad.body.fields.meetingUrl, 'link họp phải https');
  const noTz = await call('POST', '/employer/interviews', { token: ctx.employer.token, body: { applicationId: ctx.appId, startsAt: '2026-12-01T18:00', durationMinutes: 30, mode: 'onsite', locationAddress: 'x' } });
  assert.ok(noTz.body.fields.startsAt, 'bắt buộc ISO có múi giờ');

  const created = await call('POST', '/employer/interviews', {
    token: ctx.employer.token,
    body: { applicationId: ctx.appId, startsAt: ctx.slot.startsAt, endsAt: ctx.slot.endsAt, mode: 'onsite', locationAddress: draft.data.defaultAddress || '1 Lê Lợi', noteToCandidate: 'Mang theo CCCD bản photo.' },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.data.application.status, 'interviewing');
  assert.equal(created.data.interview.status, 'scheduled');
  assert.equal(created.data.interview.mode, 'onsite');
  assert.ok(!created.data.warnings.some((w) => w.code === 'OUTSIDE_AVAILABILITY'), 'khung gợi ý nằm trong lịch rảnh');
  ctx.interviewId = created.data.interview.id;
  assert.ok(await latestNotification(ctx.sv.user.id, 'interview.scheduled'));

  // Hẹn ứng viên khác trùng giờ → cảnh báo trùng lịch của chính NTD
  await call('POST', `/employer/applications/${ctx.app2Id}/transition`, { token: ctx.employer.token, body: { to: 'reviewing', version: (await appDetail(ctx.app2Id)).data.application.version } });
  const clash = await call('GET', `/employer/applications/${ctx.app2Id}/interview-check?startsAt=${encodeURIComponent(ctx.slot.startsAt)}&endsAt=${encodeURIComponent(ctx.slot.endsAt)}`, { token: ctx.employer.token });
  const conflict = clash.data.warnings.find((w) => w.code === 'EMPLOYER_CONFLICT');
  assert.ok(conflict && conflict.message.startsWith('Bạn đã có lịch với Sinh Viên a lúc'));

  const d = await appDetail(ctx.appId);
  assert.equal(d.data.contact.visible, true, 'mời phỏng vấn → hiện SĐT/email');
  assert.equal(d.data.contact.phone, ctx.sv.user.phone);
  assert.equal(d.data.nextRoundNo, 2);
  assert.deepEqual(d.data.interviews[0].allowedActions, ['update', 'cancel']);
});

test('SV xác nhận, xin đổi giờ (một yêu cầu đang chờ), NTD thấy trong Cần xử lý và chấp nhận; giờ cũ được lưu', async () => {
  const list = await call('GET', '/student/interviews?tab=upcoming', { token: ctx.sv.token });
  const item = list.data.items.find((i) => i.id === ctx.interviewId);
  assert.deepEqual(item.allowedActions, ['confirm', 'request_reschedule', 'add_to_calendar']);
  assert.ok(item.mapUrl.startsWith('https://www.google.com/maps'));
  assert.equal(item.result, undefined, 'SV không thấy kết quả nội bộ');

  const dash = await call('GET', '/student/dashboard', { token: ctx.sv.token });
  assert.ok(dash.data.pendingActions.some((p) => p.kind === 'interview_confirm' && p.entityId === ctx.interviewId));

  const confirmed = await call('POST', `/student/interviews/${ctx.interviewId}/confirm`, { token: ctx.sv.token });
  assert.equal(confirmed.data.status, 'confirmed');
  assert.ok(await latestNotification(ctx.employer.user.id, 'interview.confirmed'));

  const startsAt = vnDateTime(isoDatePlus(3), '19:00').toISOString();
  const endsAt = vnDateTime(isoDatePlus(3), '19:30').toISOString();
  const noMsg = await call('POST', `/student/interviews/${ctx.interviewId}/reschedule-request`, { token: ctx.sv.token, body: { proposedSlots: [{ startsAt, endsAt }] } });
  assert.equal(noMsg.status, 422);
  const req = await call('POST', `/student/interviews/${ctx.interviewId}/reschedule-request`, { token: ctx.sv.token, body: { proposedSlots: [{ startsAt, endsAt }], message: 'Hôm đó mình có lịch thi' } });
  assert.equal(req.status, 201);
  assert.equal(req.data.status, 'reschedule_requested');
  assert.equal(req.data.pendingReschedule.message, 'Hôm đó mình có lịch thi');
  const dup = await call('POST', `/student/interviews/${ctx.interviewId}/reschedule-request`, { token: ctx.sv.token, body: { proposedSlots: [{ startsAt, endsAt }], message: 'x' } });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.code, 'PENDING_EXISTS');

  const emp = await call('GET', '/employer/interviews', { token: ctx.employer.token });
  const pending = emp.data.needsAction.rescheduleRequests.find((r) => r.interviewId === ctx.interviewId);
  assert.ok(pending);
  const dashboard = await call('GET', '/employer/dashboard', { token: ctx.employer.token });
  assert.ok(dashboard.data.todo.some((t) => t.kind === 'reschedule_requests'));

  const accepted = await call('POST', `/employer/interviews/${ctx.interviewId}/reschedule/${pending.id}`, { token: ctx.employer.token, body: { action: 'accept', slotIndex: 0 } });
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  assert.equal(accepted.data.interview.status, 'confirmed');
  assert.equal(new Date(accepted.data.interview.startsAt).toISOString(), startsAt);

  const after = await call('GET', '/student/interviews', { token: ctx.sv.token });
  const changed = after.data.items.find((i) => i.id === ctx.interviewId);
  assert.equal(changed.changed, true);
  assert.equal(new Date(changed.previous.startsAt).toISOString(), new Date(ctx.slot.startsAt).toISOString(), 'giờ cũ để gạch ngang');
  assert.equal(changed.pendingReschedule, null);
  assert.ok(await latestNotification(ctx.sv.user.id, 'interview.updated'));
});

test('Ghi kết quả: chỉ sau giờ kết thúc; Đạt → gợi ý gửi đề nghị', async () => {
  const early = await call('POST', `/employer/interviews/${ctx.interviewId}/result`, { token: ctx.employer.token, body: { result: 'passed' } });
  assert.equal(early.status, 409);
  assert.equal(early.body.code, 'INTERVIEW_NOT_ENDED');

  await prisma.interview.update({ where: { id: ctx.interviewId }, data: { scheduledAt: new Date(Date.now() - 2 * 3_600_000) } });
  const emp = await call('GET', '/employer/interviews?from=' + isoDatePlus(-1), { token: ctx.employer.token });
  assert.ok(emp.data.needsAction.missingResults.some((i) => i.id === ctx.interviewId), 'lịch đã qua chưa ghi kết quả');

  const res = await call('POST', `/employer/interviews/${ctx.interviewId}/result`, { token: ctx.employer.token, body: { result: 'passed', resultNote: 'Giao tiếp tốt' } });
  assert.equal(res.status, 200);
  assert.equal(res.data.interview.status, 'completed');
  assert.equal(res.data.nextStep.action, 'send_offer');
});

test('Đề nghị: cảnh báo lương thấp, phiên bản mới thay bản cũ, bản cũ không phản hồi được, chấp nhận cần tick → Đã tuyển', async () => {
  const draft = await call('GET', `/employer/applications/${ctx.appId}/offer-draft`, { token: ctx.employer.token });
  assert.equal(draft.data.mode, 'new');
  assert.equal(draft.data.prefill.positionTitle, ctx.job.title);
  assert.equal(draft.data.prefill.salaryAmount, 25000);

  const invalid = await call('POST', `/employer/applications/${ctx.appId}/offers`, { token: ctx.employer.token, body: offerBody({ startDate: isoDatePlus(0), content: '' }) });
  assert.equal(invalid.status, 422);
  assert.ok(invalid.body.fields.startDate && invalid.body.fields.content);

  const preview = await call('POST', `/employer/applications/${ctx.appId}/offers/preview`, { token: ctx.employer.token, body: offerBody() });
  assert.ok(preview.data.letter.diffFromJob.some((d) => d.field === 'salaryAmount' && d.direction === 'lower'));

  const v1 = await call('POST', `/employer/applications/${ctx.appId}/offers`, { token: ctx.employer.token, headers: { 'Idempotency-Key': `offer1-${STAMP}` }, body: offerBody() });
  assert.equal(v1.status, 201, JSON.stringify(v1.body));
  assert.equal(v1.data.offer.versionNo, 1);
  assert.equal(v1.data.offer.salaryAmount, 24000);
  assert.ok(v1.data.warnings.some((w) => w.code === 'SALARY_BELOW_JOB' && w.message.includes('25.000')));
  assert.equal(v1.data.application.status, 'offered');
  assert.ok(await latestNotification(ctx.sv.user.id, 'offer.sent'));

  const detail = await appDetail(ctx.appId);
  assert.deepEqual(detail.data.allowedActions, ['view_offer', 'revise_offer', 'revoke_offer', 'reject']);

  const wrong = await call('POST', `/employer/applications/${ctx.appId}/offers`, { token: ctx.employer.token, body: offerBody({ replacesOfferId: 999999 }) });
  assert.equal(wrong.status, 409);
  assert.equal(wrong.body.code, 'OFFER_CHANGED');

  const v2 = await call('POST', `/employer/applications/${ctx.appId}/offers`, { token: ctx.employer.token, body: offerBody({ salaryAmount: 26000, replacesOfferId: v1.data.offer.id }) });
  assert.equal(v2.status, 201);
  assert.equal(v2.data.offer.versionNo, 2);
  assert.equal(v2.data.warnings.length, 0);
  assert.ok(await latestNotification(ctx.sv.user.id, 'offer.revised'));

  const versions = await call('GET', `/employer/applications/${ctx.appId}/offers`, { token: ctx.employer.token });
  assert.deepEqual(versions.data.map((o) => [o.versionNo, o.status]), [[2, 'sent'], [1, 'superseded']]);
  assert.deepEqual(versions.data[0].changedFields, ['salaryAmount']);

  const old = await call('GET', `/student/offers/${v1.data.offer.id}`, { token: ctx.sv.token });
  assert.deepEqual(old.data.allowedActions, []);
  assert.equal(old.data.notice.kind, 'superseded');
  assert.equal(old.data.latestOfferId, v2.data.offer.id);
  const acceptOld = await call('POST', `/student/offers/${v1.data.offer.id}/accept`, { token: ctx.sv.token, body: { versionNo: 1, acknowledged: true } });
  assert.equal(acceptOld.status, 409);
  assert.equal(acceptOld.body.code, 'OFFER_NOT_OPEN');
  assert.equal(acceptOld.body.latestOfferId, v2.data.offer.id);

  const current = await call('GET', `/student/offers/${v2.data.offer.id}`, { token: ctx.sv.token });
  assert.deepEqual(current.data.allowedActions, ['accept', 'decline']);
  assert.ok(current.data.countdown.expiresAt && current.data.countdown.serverNow);
  assert.equal(current.data.employer.name, ctx.employerProfile.companyName);

  const summary = await call('GET', `/student/applications/${ctx.appId}`, { token: ctx.sv.token });
  assert.equal(summary.data.offer.id, v2.data.offer.id);
  assert.equal(summary.data.offer.linkUrl, `/sinh-vien/de-nghi/${v2.data.offer.id}`);

  const noTick = await call('POST', `/student/offers/${v2.data.offer.id}/accept`, { token: ctx.sv.token, body: { versionNo: 2 } });
  assert.equal(noTick.status, 422);
  assert.equal(noTick.body.code, 'ACKNOWLEDGEMENT_REQUIRED');

  const headers = { 'Idempotency-Key': `accept-${STAMP}` };
  const accepted = await call('POST', `/student/offers/${v2.data.offer.id}/accept`, { token: ctx.sv.token, headers, body: { versionNo: 2, acknowledged: true } });
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  assert.deepEqual([accepted.data.applicationId, accepted.data.status], [ctx.appId, 'hired']);
  const replay = await call('POST', `/student/offers/${v2.data.offer.id}/accept`, { token: ctx.sv.token, headers, body: { versionNo: 2, acknowledged: true } });
  assert.equal(replay.status, 200);
  assert.equal(replay.data.replayed, true);

  const hired = await call('GET', `/student/applications/${ctx.appId}`, { token: ctx.sv.token });
  assert.equal(hired.data.application.status, 'hired');
  assert.equal(hired.data.hired.title, 'Chúc mừng! Bạn đã được tuyển');
  assert.equal(hired.data.hired.startDate, isoDatePlus(5));
  assert.ok(hired.data.employer.contact);

  const empView = await appDetail(ctx.appId);
  assert.equal(empView.data.application.status, 'hired');
  assert.deepEqual(empView.data.allowedActions, []);
  assert.ok(empView.data.endNote);
  assert.equal(empView.data.job.hiredCount, 1);
  assert.ok(await latestNotification(ctx.employer.user.id, 'offer.accepted'));

  const tabs = await call('GET', '/employer/offers?tab=accepted', { token: ctx.employer.token });
  assert.ok(tabs.data.items.some((o) => o.id === v2.data.offer.id));
});

test('Bỏ qua phỏng vấn, thu hồi (SV nhận 409), hết hạn, từ chối đề nghị → offer_declined (khác rejected)', async () => {
  const appId = await apply(ctx.sv, ctx.job2);
  const v = (await appDetail(appId)).data.application.version;
  await call('POST', `/employer/applications/${appId}/transition`, { token: ctx.employer.token, body: { to: 'reviewing', version: v } });

  const o1 = await call('POST', `/employer/applications/${appId}/offers`, { token: ctx.employer.token, body: offerBody() });
  assert.equal(o1.status, 201, 'gửi đề nghị thẳng từ Đang xem xét');
  const skipped = await call('GET', `/student/applications/${appId}`, { token: ctx.sv.token });
  assert.equal(skipped.data.progress.skippedInterview, true);

  const noReason = await call('POST', `/employer/offers/${o1.data.offer.id}/revoke`, { token: ctx.employer.token, body: {} });
  assert.equal(noReason.status, 422);
  const revoked = await call('POST', `/employer/offers/${o1.data.offer.id}/revoke`, { token: ctx.employer.token, body: { reason: 'Tạm ngưng tuyển' } });
  assert.equal(revoked.data.offer.status, 'revoked');
  assert.equal(revoked.data.application.status, 'offered', 'đơn giữ nguyên trạng thái');
  const late = await call('POST', `/student/offers/${o1.data.offer.id}/accept`, { token: ctx.sv.token, body: { versionNo: 1, acknowledged: true } });
  assert.equal(late.status, 409);
  assert.equal(late.body.currentStatus, 'revoked');
  const revokedView = await call('GET', `/student/offers/${o1.data.offer.id}`, { token: ctx.sv.token });
  assert.ok(revokedView.data.notice.message.includes('Tạm ngưng tuyển'));

  const afterRevoke = await appDetail(appId);
  assert.deepEqual(afterRevoke.data.allowedActions, ['view_offer', 'send_offer', 'reject']);

  // Hết hạn: chuyển hạn về quá khứ rồi chạy tác vụ hết hạn
  const o2 = await call('POST', `/employer/applications/${appId}/offers`, { token: ctx.employer.token, body: offerBody({ expiresInDays: 1 }) });
  assert.equal(o2.data.offer.versionNo, 2);
  await prisma.jobOffer.update({ where: { id: o2.data.offer.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  assert.equal(await expireOverdueOffers({ id: o2.data.offer.id }), 1);
  const expired = await call('GET', `/student/offers/${o2.data.offer.id}`, { token: ctx.sv.token });
  assert.equal(expired.data.offer.status, 'expired');
  assert.equal(expired.data.notice.kind, 'expired');
  assert.ok(await latestNotification(ctx.employer.user.id, 'offer.expired'));

  const o3 = await call('POST', `/employer/applications/${appId}/offers`, { token: ctx.employer.token, body: offerBody() });
  const declined = await call('POST', `/student/offers/${o3.data.offer.id}/decline`, { token: ctx.sv.token, body: { reasonCode: 'other_job' } });
  assert.equal(declined.status, 200);
  assert.equal(declined.data.status, 'offer_declined');
  const view = await call('GET', `/student/applications/${appId}`, { token: ctx.sv.token });
  assert.equal(view.data.application.status, 'offer_declined');
  assert.ok(await latestNotification(ctx.employer.user.id, 'offer.declined'));
  const reject = await call('POST', `/employer/applications/${appId}/transition`, { token: ctx.employer.token, body: { to: 'rejected', reason: 'x', version: (await appDetail(appId)).data.application.version } });
  assert.equal(reject.status, 409, 'đơn đã kết thúc');
});

test('Từ chối ứng viên: bắt buộc lý do; chỉ chia sẻ khi bật; hàng loạt bỏ qua đơn vừa rút', async () => {
  const a1 = await apply(ctx.sv, ctx.job3);
  const a2 = await apply(ctx.sv2, ctx.job3);

  const noReason = await call('POST', `/employer/applications/${a1}/transition`, { token: ctx.employer.token, body: { to: 'rejected', version: 1 } });
  assert.equal(noReason.status, 422);
  assert.equal(noReason.body.code, 'REASON_REQUIRED');

  const hiddenReason = await call('POST', `/employer/applications/${a1}/transition`, { token: ctx.employer.token, body: { to: 'rejected', reasonCode: 'schedule_mismatch', version: (await appDetail(a1)).data.application.version } });
  assert.equal(hiddenReason.status, 200);
  assert.equal(hiddenReason.data.application.status, 'rejected');
  const sv = await call('GET', `/student/applications/${a1}`, { token: ctx.sv.token });
  assert.equal(sv.data.application.status, 'rejected');
  assert.equal(sv.data.application.rejectionReason, null, 'không chia sẻ lý do');
  const n = await latestNotification(ctx.sv.user.id, 'application.rejected');
  assert.ok(!n.content.includes('Chưa phù hợp lịch'));

  // SV2 rút đơn trước khi NTD từ chối hàng loạt
  const d2 = await call('GET', `/student/applications/${a2}`, { token: ctx.sv2.token });
  await call('POST', `/student/applications/${a2}/withdraw`, { token: ctx.sv2.token, body: { version: d2.data.application.version } });
  const a3 = await apply(ctx.sv2, ctx.job2);
  const bulk = await call('POST', '/employer/applications/bulk-transition', {
    token: ctx.employer.token,
    body: { ids: [a2, a3], to: 'rejected', reason: 'Đã tuyển đủ', shareReasonWithStudent: true },
  });
  assert.equal(bulk.status, 200);
  assert.deepEqual(bulk.data.succeeded, [a3]);
  assert.deepEqual(bulk.data.skipped, [{ id: a2, reason: 'withdrawn', currentStatus: 'withdrawn' }]);
  assert.equal(bulk.data.message, 'Đã xử lý 1/2, 1 đơn vừa bị ứng viên rút');
  const shared = await call('GET', `/student/applications/${a3}`, { token: ctx.sv2.token });
  assert.equal(shared.data.application.rejectionReason, 'Đã tuyển đủ');
});

test('Thông báo: số chưa đọc, lọc nhóm, đánh dấu đã đọc; cài đặt email với loại bắt buộc bị khoá', async () => {
  const count = await call('GET', '/notifications/unread-count', { token: ctx.sv.token });
  assert.ok(count.data.count > 0);
  assert.ok(count.data.latestImportant, 'có thông báo quan trọng (lời mời PV / đề nghị)');

  const interviews = await call('GET', '/notifications?group=interviews', { token: ctx.sv.token });
  assert.ok(interviews.data.items.length > 0);
  assert.ok(interviews.data.items.every((i) => i.group === 'interviews' && i.type.startsWith('interview.')));
  const first = interviews.data.items[0];
  assert.ok(first.linkUrl);

  const read = await call('POST', `/notifications/${first.id}/read`, { token: ctx.sv.token });
  assert.equal(read.data.unreadCount, count.data.count - 1);
  assert.equal((await call('POST', `/notifications/${first.id}/read`, { token: ctx.employer.token })).status, 404, 'không đọc được thông báo của người khác');
  const all = await call('POST', '/notifications/read-all', { token: ctx.sv.token });
  assert.equal(all.data.unreadCount, 0);
  const unread = await call('GET', '/notifications?filter=unread', { token: ctx.sv.token });
  assert.equal(unread.data.total, 0);

  const prefs = await call('GET', '/notification-preferences', { token: ctx.sv.token });
  const locked = prefs.data.find((p) => p.type === 'interview.scheduled');
  assert.equal(locked.emailLocked, true);
  assert.ok(!prefs.data.some((p) => p.type === 'offer.accepted'), 'SV không nhận loại của NTD');
  const saved = await call('PUT', '/notification-preferences', {
    token: ctx.sv.token,
    body: [{ type: 'interview.scheduled', emailEnabled: false }, { type: 'application.reviewing', emailEnabled: true }],
  });
  assert.equal(saved.data.find((p) => p.type === 'interview.scheduled').emailEnabled, true, 'loại bắt buộc vẫn bật');
  assert.equal(saved.data.find((p) => p.type === 'application.reviewing').emailEnabled, true);
  const off = await call('PUT', '/notification-preferences', {
    token: ctx.sv.token,
    body: [{ type: 'application.reviewing', emailEnabled: false }, { type: 'application.rejected', emailEnabled: false }],
  });
  assert.equal(off.data.find((p) => p.type === 'application.reviewing').emailEnabled, false, 'ghi đè giá trị đã lưu');
  const stored = await prisma.user.findUnique({ where: { id: ctx.sv.user.id }, select: { notificationPrefs: true } });
  assert.deepEqual(stored.notificationPrefs, { 'application.reviewing': false, 'application.rejected': false }, 'loại bắt buộc không được lưu');
  const badType = await call('PUT', '/notification-preferences', { token: ctx.sv.token, body: [{ type: 'offer.accepted', emailEnabled: false }] });
  assert.equal(badType.status, 422);

  const empPrefs = await call('GET', '/notification-preferences', { token: ctx.employer.token });
  assert.equal(empPrefs.data.find((p) => p.type === 'application.submitted').emailMode, 'digest');
});

test('Tổng quan NTD: phễu ghi rõ cách tính, tin đang tuyển; mẫu email 600px không chứa SĐT', async () => {
  const dash = await call('GET', `/employer/dashboard?jobId=${ctx.job.id}`, { token: ctx.employer.token });
  assert.equal(dash.status, 200);
  assert.equal(dash.data.funnel.applied, 2);
  assert.equal(dash.data.funnel.hired, 1);
  assert.equal(dash.data.funnel.interviewing, 1);
  assert.ok(dash.data.funnel.note.startsWith('Tỷ lệ = '));
  const job = dash.data.openJobs.find((j) => j.id === ctx.job.id);
  assert.deepEqual([job.hiredCount, job.headcount], [1, 3]);

  const sv = await call('GET', '/student/dashboard', { token: ctx.sv2.token });
  assert.equal(sv.status, 200);
  assert.ok(Array.isArray(sv.data.pendingActions));
  assert.equal(sv.data.greeting.name, 'Sinh Viên b');

  const list = await call('GET', '/dev/email-templates');
  assert.ok(list.data.length >= 6);
  for (const name of ['interview-scheduled', 'interview-updated', 'interview-cancelled', 'offer-sent', 'offer-accepted', 'application-rejected']) {
    const html = await call('GET', `/dev/email-templates/${name}`);
    assert.equal(html.status, 200);
    assert.ok(html.text.includes('width="600"'));
    assert.ok(html.text.includes('Tắt email loại này') && html.text.includes('Mẹo an toàn khi tìm việc'));
    assert.ok(!/0\d{9}/.test(html.text), `${name} không chứa SĐT`);
  }
});
