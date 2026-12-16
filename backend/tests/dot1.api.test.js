/**
 * Kiểm thử luồng Đợt 1 với CSDL thật (MySQL trong .env), bám theo tiêu chí nghiệm thu:
 * danh mục → xác minh NTD → tạo tin → Admin duyệt → trang công khai → bản sửa → ẩn tin.
 *   npm run prisma:seed && npm run test:dot1
 * Tự tạo tài khoản tạm *@dot1test.local và xoá sau khi chạy xong.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import app from '../src/app.js';
import { deleteFile, storageDriver } from '../src/services/storage.js';
import { isoDatePlus } from '../src/utils/date.js';
import { signAccessToken } from '../src/utils/jwt.js';

const prisma = new PrismaClient();
const DOMAIN = '@dot1test.local';
const STAMP = Date.now();
let server;
let base;
let adminToken;
let employerToken;
let studentToken;
const ctx = {};

const call = async (method, path, { body, token, form } = {}) => {
  const res = await fetch(`${base}/api/v1${path}`, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  return { status: res.status, body: json, data: json?.data };
};

const tinyPdf = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF');
// Ảnh PNG 1×1 hợp lệ (Cloudinary kiểm tra nội dung ảnh, không nhận tệp chỉ có phần đầu)
const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/** Kết quả eKYC hợp lệ: 079 (TP.HCM) · 0 = nam sinh 1900–1999 · 90 = năm 1990 */
const validEkyc = (fullName) => ({
  front: {
    idNumber: '079090123456',
    fullName,
    dateOfBirth: '15/03/1990',
    gender: 'Nam',
    nationality: 'Việt Nam',
    placeOfOrigin: 'Quận 1, TP. Hồ Chí Minh',
    placeOfResidence: '1 Lê Lợi, Phường Sài Gòn, TP. Hồ Chí Minh',
    expiryDate: '15/03/2030',
  },
  back: { issueDate: '10/08/2021', issuedBy: 'Cục Cảnh sát quản lý hành chính về trật tự xã hội' },
  sources: { qr: true, ocr: true },
  manualEdits: [],
  face: { livenessPassed: true, challenges: ['left', 'right', 'up', 'down'], distance: 0.41, matched: true, completedAt: new Date().toISOString() },
});
const upload = (token, purpose, buffer, name, type) => {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type }), name);
  form.append('purpose', purpose);
  return call('POST', '/files', { token, form });
};

const makeUser = async (role, name) => {
  const user = await prisma.user.create({
    data: {
      email: `${name}-${STAMP}${DOMAIN}`,
      passwordHash: 'x',
      role,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
      fullName: name,
    },
  });
  return { user, token: signAccessToken({ sub: user.id, role: role.toLowerCase() }) };
};

before(async () => {
  const locations = await prisma.location.count();
  if (!locations) throw new Error('Chưa có danh mục — chạy `npm run prisma:seed` trước');
  ({ token: adminToken } = await makeUser('ADMIN', 'admin'));
  ({ token: employerToken, user: ctx.employerUser } = await makeUser('EMPLOYER', 'ntd'));
  ({ token: studentToken } = await makeUser('STUDENT', 'sv'));
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      base = `http://127.0.0.1:${server.address().port}`;
      // Link xem tệp dựng theo APP_URL → trỏ về server kiểm thử
      process.env.APP_URL = base;
      resolve();
    });
  });
});

after(async () => {
  const users = await prisma.user.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  const profiles = await prisma.employerProfile.findMany({ where: { userId: { in: ids } }, select: { id: true } });
  const profileIds = profiles.map((p) => p.id);
  // Tệp tải lên trong lúc kiểm thử (ổ đĩa hoặc Cloudinary) — bản ghi tự xoá theo tài khoản
  const files = await prisma.fileUpload.findMany({ where: { ownerId: { in: ids } }, select: { storageKey: true } });
  await prisma.jobPost.deleteMany({ where: { employerProfileId: { in: profileIds } } });
  await prisma.employerVerificationRequest.deleteMany({ where: { employerProfileId: { in: profileIds } } });
  await prisma.employerProfile.deleteMany({ where: { id: { in: profileIds } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await Promise.all(files.map((f) => deleteFile(f.storageKey).catch(() => {})));
  if (ctx.industryId) await prisma.industry.delete({ where: { id: ctx.industryId } }).catch(() => {});
  await prisma.$disconnect();
  server?.close();
});

// ---------------- Bước 1: Danh mục ----------------

test('Danh mục: cảnh báo trùng tên khác dấu / hoa thường', async () => {
  const res = await call('GET', `/admin/catalog/industries/check-name?name=${encodeURIComponent('PHUC VU')}`, { token: adminToken });
  assert.equal(res.status, 200);
  assert.equal(res.data.duplicate, true);
  assert.equal(res.data.match.name, 'Phục vụ');

  const dup = await call('POST', '/admin/catalog/industries', { token: adminToken, body: { name: 'phục VỤ' } });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.code, 'DUPLICATE_NAME');
  assert.ok(dup.body.fields.name);
});

test('Danh mục: chỉ admin; tắt ngành → biến mất khỏi danh mục công khai; sai version → 409', async () => {
  assert.equal((await call('GET', '/admin/catalog/industries', { token: employerToken })).status, 403);

  const parent = (await call('GET', '/catalog/industries')).data.items.find((x) => x.name === 'Dịch vụ ăn uống');
  const created = await call('POST', '/admin/catalog/industries', {
    token: adminToken,
    body: { name: `Ngành thử ${STAMP}`, parentId: parent.id, sortOrder: 99 },
  });
  assert.equal(created.status, 201);
  ctx.industryId = created.data.id;
  assert.equal(created.data.parentName, 'Dịch vụ ăn uống');

  const off = await call('PATCH', `/admin/catalog/industries/${ctx.industryId}`, {
    token: adminToken,
    body: { isActive: false, version: created.data.version },
  });
  assert.equal(off.status, 200);
  assert.equal(off.data.isActive, false);
  const publicList = (await call('GET', '/catalog/industries')).data.items;
  assert.ok(!publicList.some((x) => x.id === ctx.industryId));

  const stale = await call('PATCH', `/admin/catalog/industries/${ctx.industryId}`, {
    token: adminToken,
    body: { isActive: true, version: created.data.version },
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.code, 'VERSION_CONFLICT');
});

test('Danh mục: khu vực 3 cấp + nhập CSV (dryRun)', async () => {
  const provinces = (await call('GET', '/catalog/locations')).data.items;
  const hcm = provinces.find((x) => x.code === '79');
  assert.ok(hcm);
  // Khu vực 2 cấp: phường/xã thuộc thẳng tỉnh/thành
  const wards = (await call('GET', `/catalog/locations?parentId=${hcm.id}`)).data.items;
  const saigon = wards.find((x) => x.code === '26740');
  assert.equal(saigon.level, 'ward');
  ctx.location = { provinceId: hcm.id, wardId: saigon.id };

  const form = new FormData();
  form.append('file', new Blob(['code,name,parent_code,level\n99901,Phường Thử,79,ward\n26740,Trùng,79,ward\n'], { type: 'text/csv' }), 'kv.csv');
  const res = await call('POST', '/admin/catalog/locations/import?dryRun=true', { token: adminToken, form });
  assert.equal(res.status, 200);
  assert.deepEqual([res.data.valid, res.data.invalid, res.data.imported], [1, 1, false]);
  assert.equal(res.data.errors[0].line, 3);
});

// ---------------- Bước 2: Hồ sơ + xác minh ----------------

test('Tệp: kiểm tra loại theo nội dung; giấy tờ riêng tư không có url công khai', async () => {
  const bad = await upload(employerToken, 'verification_document', Buffer.from('not a pdf at all'), 'x.pdf', 'application/pdf');
  assert.equal(bad.status, 422);
  assert.equal(bad.body.code, 'FILE_TYPE_NOT_ALLOWED');

  const ok1 = await upload(employerToken, 'verification_document', tinyPdf, 'giấy phép.pdf', 'application/pdf');
  assert.equal(ok1.status, 201);
  assert.equal(ok1.data.url, null);
  assert.equal(ok1.data.originalName, 'giấy phép.pdf');
  ctx.docs = { business_license: { id: ok1.data.id } };
  for (const key of ['id_front', 'id_back', 'face_photo']) {
    const img = await upload(employerToken, 'verification_document', tinyPng, `${key}.png`, 'image/png');
    assert.equal(img.status, 201);
    ctx.docs[key] = { id: img.data.id };
  }
  if (storageDriver() === 'cloudinary') {
    // Đúng phần đầu PNG nhưng nội dung hỏng → Cloudinary từ chối → 422, không phải 500
    const broken = await upload(employerToken, 'verification_document', tinyPng.subarray(0, 29), 'hong.png', 'image/png');
    assert.equal(broken.status, 422);
    assert.equal(broken.body.code, 'FILE_INVALID');
  }
  ctx.pdfId = ok1.data.id;

  // Chỉ chủ tệp / Admin lấy được link; link có chữ ký, sai chữ ký → 403
  assert.equal((await call('GET', `/files/${ok1.data.id}/view-url`, { token: studentToken })).status, 403);
  const view = await call('GET', `/files/${ok1.data.id}/view-url`, { token: adminToken });
  assert.equal(view.status, 200);
  const content = await fetch(view.data.url);
  assert.equal(content.status, 200);
  assert.equal(content.headers.get('content-type'), 'application/pdf');
  assert.equal((await fetch(view.data.url.replace(/sig=\w+/, 'sig=chu-ky-gia'))).status, 403);
  // Admin xem tệp của người khác → 1 dòng nhật ký; sinh viên bị từ chối → không ghi
  assert.equal(await prisma.auditLog.count({ where: { action: 'file.viewed', entityType: 'file', entityId: ok1.data.id } }), 1);
});

test('Hồ sơ đơn vị: lưu + 409 khi sai version + 422 theo từng ô', async () => {
  const profile = await call('GET', '/employer/profile', { token: employerToken });
  assert.equal(profile.status, 200);
  assert.equal(profile.data.verificationStatus, 'not_submitted');

  const invalid = await call('PUT', '/employer/profile', {
    token: employerToken,
    body: { version: profile.data.version, displayName: '', contactPhone: '123' },
  });
  assert.equal(invalid.status, 422);
  assert.ok(invalid.body.fields.displayName && invalid.body.fields.contactPhone);

  const saved = await call('PUT', '/employer/profile', {
    token: employerToken,
    body: {
      version: profile.data.version,
      displayName: `Quán Thử ${STAMP}`,
      employerType: 'company',
      location: ctx.location,
      addressLine: '1 Lê Lợi',
      contactPhone: '0901234567',
    },
  });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.data.location, ctx.location);
  ctx.employerSlug = saved.data.slug;

  const conflict = await call('PUT', '/employer/profile', {
    token: employerToken,
    body: { version: profile.data.version, displayName: 'Khác' },
  });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.code, 'VERSION_CONFLICT');
});

test('Hồ sơ đơn vị: chọn nhiều ngành, ngành cha gồm ngành con', async () => {
  const { items } = (await call('GET', '/catalog/industries')).data;
  const parent = items.find((x) => x.name === 'Dịch vụ ăn uống');
  const child = items.find((x) => x.parentId === parent.id);
  const other = items.find((x) => x.parentId && x.parentId !== parent.id);
  const save = async (industryIds) => {
    const { version, displayName } = (await call('GET', '/employer/profile', { token: employerToken })).data;
    return call('PUT', '/employer/profile', { token: employerToken, body: { version, displayName, ...(industryIds && { industryIds }) } });
  };
  const idsOf = (res) => res.data.industries.map((x) => x.id);

  assert.deepEqual(idsOf(await save([child.id, other.id])), [child.id, other.id]);
  assert.deepEqual(idsOf(await save([child.id, parent.id, other.id])), [parent.id, other.id]);
  // Không gửi industryIds → giữ nguyên
  assert.deepEqual(idsOf(await save()), [parent.id, other.id]);
  const page = await call('GET', `/employers/${ctx.employerSlug}`);
  assert.deepEqual(page.data.employer.industries.map((x) => x.name), [parent.name, other.name]);

  const invalid = await save([parent.id, 99999999]);
  assert.equal(invalid.status, 422);
  assert.ok(invalid.body.fields.industryIds);
  assert.deepEqual(idsOf(await save([])), []);
});

test('Tin: NTD chưa xác minh vẫn lưu nháp được nhưng không gửi duyệt được', async () => {
  const draft = await call('POST', '/employer/jobs', { token: employerToken, body: { title: `Phục vụ thử ${STAMP}` } });
  assert.equal(draft.status, 201);
  assert.equal(draft.data.status, 'draft');
  ctx.jobId = draft.data.id;
  ctx.jobVersion = draft.data.version;

  const submit = await call('POST', `/employer/jobs/${ctx.jobId}/submit`, { token: employerToken });
  assert.equal(submit.status, 403);
  assert.equal(submit.body.code, 'EMPLOYER_NOT_VERIFIED');
});

test('Xác minh: gửi → yêu cầu bổ sung (NTD thấy nguyên văn lý do) → gửi lại → phê duyệt', async () => {
  const data = {
    employerType: 'company',
    legalName: `Công ty TNHH Thử ${STAMP}`,
    taxCode: String(STAMP).slice(-10),
    registeredLocation: ctx.location,
    addressLine: '1 Lê Lợi',
    representativeName: 'Nguyễn Văn A',
    representativeTitle: 'Giám đốc',
    idNumber: '079090123456',
    ekyc: validEkyc('NGUYỄN VĂN A'),
  };
  const missing = await call('POST', '/employer/verification/submit', { token: employerToken, body: { data } });
  assert.equal(missing.status, 422);
  assert.deepEqual(missing.body.missingDocuments, ['business_license', 'id_front', 'id_back', 'face_photo']);

  const draft = await call('PUT', '/employer/verification/draft', { token: employerToken, body: { step: 2, data: { ...data, documents: ctx.docs } } });
  assert.equal(draft.data.data.idNumber, undefined, 'không lưu số CCCD đầy đủ');
  assert.equal(draft.data.data.idNumberLast4, '3456');
  assert.equal(draft.data.data.ekyc, undefined, 'phiên eKYC không lưu vào nháp');
  assert.deepEqual(Object.keys(draft.data.data.documents), ['business_license'], 'ảnh CCCD/khuôn mặt không lưu vào nháp');

  // eKYC: server kiểm tra lại, không tin client
  const bad = validEkyc('TRẦN THỊ B');
  bad.front.gender = 'Nữ'; // số thứ 4 = 0 → nam
  bad.front.expiryDate = '01/01/2020';
  bad.face.challenges = ['left', 'left'];
  const ekycInvalid = await call('POST', '/employer/verification/submit', {
    token: employerToken,
    body: { data: { ...data, ekyc: bad, documents: { ...ctx.docs, face_photo: { id: ctx.pdfId } } } },
  });
  assert.equal(ekycInvalid.status, 422);
  const f = ekycInvalid.body.fields;
  assert.ok(f['ekyc.idNumber'] && f['ekyc.fullName'] && f['ekyc.expiryDate'] && f['ekyc.face'], JSON.stringify(f));
  assert.ok(f['documents.face_photo'], 'ảnh khuôn mặt phải là ảnh, không phải PDF');
  const mismatch = await call('POST', '/employer/verification/submit', {
    token: employerToken,
    body: { data: { ...data, idNumber: '079090999999', documents: ctx.docs } },
  });
  assert.ok(mismatch.body.fields?.idNumber, 'số CCCD khai phải trùng số trên thẻ');

  const first = await call('POST', '/employer/verification/submit', { token: employerToken, body: { data: { ...data, documents: ctx.docs } } });
  assert.equal(first.status, 200);
  assert.equal(first.data.status, 'pending');
  const requestId = first.data.current.id;

  const queue = await call('GET', '/admin/verifications?status=pending&pageSize=100', { token: adminToken });
  assert.ok(queue.data.items.some((x) => x.id === requestId));

  const noReason = await call('POST', `/admin/verifications/${requestId}/decision`, { token: adminToken, body: { action: 'reject' } });
  assert.equal(noReason.status, 422);

  const reason = 'Ảnh giấy phép bị mờ, không đọc được mã số thuế.';
  const more = await call('POST', `/admin/verifications/${requestId}/decision`, {
    token: adminToken,
    body: { action: 'needs_more_info', reason, fixGuidance: 'Chụp lại', flaggedFields: ['documents.business_license', 'legalName', '<script>'] },
  });
  assert.equal(more.status, 200);
  assert.equal((await call('POST', `/admin/verifications/${requestId}/decision`, { token: adminToken, body: { action: 'approve' } })).status, 409);

  const mine = await call('GET', '/employer/verification', { token: employerToken });
  assert.equal(mine.data.status, 'needs_more_info');
  assert.equal(mine.data.current.decisionReason, reason);
  assert.deepEqual(mine.data.current.flaggedFields, ['documents.business_license', 'legalName']);

  const second = await call('POST', '/employer/verification/submit', {
    token: employerToken,
    body: { data: { ...data, documents: ctx.docs } },
  });
  assert.equal(second.status, 200);
  assert.equal(second.data.current.attempt, 2);

  const detail = await call('GET', `/admin/verifications/${second.data.current.id}`, { token: adminToken });
  assert.equal(detail.data.previous.id, requestId);
  assert.equal(detail.data.documents.length, 4);
  assert.equal(detail.data.ekyc.idNumberLast4, '3456');
  assert.equal(detail.data.ekyc.face.matched, true);
  assert.ok(detail.data.ekyc.checks.every((c) => c.passed));
  assert.equal(JSON.stringify(detail.data.ekyc).includes('079090123456'), false, 'không lưu số CCCD đầy đủ');

  const approved = await call('POST', `/admin/verifications/${second.data.current.id}/decision`, { token: adminToken, body: { action: 'approve' } });
  assert.equal(approved.status, 200);
  const profile = await call('GET', '/employer/profile', { token: employerToken });
  assert.equal(profile.data.verificationStatus, 'verified');
  assert.equal(profile.data.verifiedInfo.legalName, data.legalName);
});

// ---------------- Bước 3: Tin + kiểm duyệt ----------------

const fullJob = () => ({
  title: `Phục vụ thử ${STAMP}`,
  industryId: ctx.industryForJob,
  jobTypeIds: [ctx.jobTypeIds[1], ctx.jobTypeIds[0], ctx.jobTypeIds[0]],
  headcount: 2,
  description: 'Phục vụ khách.\n- Dọn bàn\n- Yêu cầu đặt cọc 200.000 đ',
  salaryNegotiable: false,
  salaryMin: 25000,
  salaryMax: 30000,
  salaryUnit: 'hour',
  useEmployerAddress: true,
  schedules: [
    { dayOfWeek: 1, start: '18:00', end: '20:00' },
    { dayOfWeek: 1, start: '20:00', end: '22:00' },
  ],
  applicationDeadline: isoDatePlus(10),
  contactName: 'Hà',
  contactPhone: '0901234567',
});

test('Tin: gửi thiếu → 422 liệt kê lỗi; đủ → chờ duyệt; Admin thấy cờ cảnh báo và duyệt → hiện ở Tìm việc + trang NTD', async () => {
  ctx.industryForJob = (await call('GET', '/catalog/industries')).data.items.find((x) => x.name === 'Phục vụ').id;
  ctx.jobTypes = (await call('GET', '/catalog/job-types')).data.items.slice(0, 2);
  ctx.jobTypeIds = ctx.jobTypes.map((x) => x.id).sort((a, b) => a - b);

  const incomplete = await call('POST', `/employer/jobs/${ctx.jobId}/submit`, { token: employerToken });
  assert.equal(incomplete.status, 422);
  assert.ok(incomplete.body.fields.description && incomplete.body.fields.schedules && incomplete.body.fields.applicationDeadline);

  const saved = await call('PUT', `/employer/jobs/${ctx.jobId}`, { token: employerToken, body: { ...fullJob(), version: ctx.jobVersion } });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.data.schedules, [{ dayOfWeek: 1, start: '18:00', end: '22:00' }], 'gộp khung giờ nối tiếp');
  assert.ok(saved.data.addressText.startsWith('1 Lê Lợi'));
  assert.deepEqual(saved.data.jobTypeIds, ctx.jobTypeIds, 'nhiều loại hình, bỏ trùng');

  const stale = await call('PUT', `/employer/jobs/${ctx.jobId}`, { token: employerToken, body: { title: 'x', version: ctx.jobVersion } });
  assert.equal(stale.status, 409);

  const submitted = await call('POST', `/employer/jobs/${ctx.jobId}/submit`, { token: employerToken });
  assert.equal(submitted.status, 200);
  assert.equal(submitted.data.kind, 'new');
  assert.equal(submitted.data.job.status, 'pending_review');
  assert.equal((await call('POST', `/employer/jobs/${ctx.jobId}/submit`, { token: employerToken })).body.code, 'PENDING_REVISION_EXISTS');

  const queue = await call('GET', '/admin/moderation/jobs?tab=new&pageSize=100', { token: adminToken });
  const item = queue.data.items.find((x) => x.id === ctx.jobId);
  assert.ok(item);
  const detail = await call('GET', `/admin/moderation/jobs/${ctx.jobId}`, { token: adminToken });
  assert.deepEqual(detail.data.flags.find((f) => f.code === 'sensitive_keywords').keywords, ['đặt cọc']);

  // Chưa duyệt → chưa công khai
  assert.equal((await call('GET', `/jobs/${ctx.jobId}`)).status, 404);

  const approve = await call('POST', `/admin/moderation/jobs/${ctx.jobId}/decision`, {
    token: adminToken,
    body: { action: 'approve', revisionId: detail.data.revision.id },
  });
  assert.equal(approve.status, 200);
  assert.equal(approve.data.status, 'open');

  const search = await call('GET', `/jobs?q=${encodeURIComponent(`phuc vu thu ${STAMP}`)}&slots=toi&salaryUnit=hour&salaryFrom=26000`);
  assert.equal(search.data.total, 1);
  assert.equal(search.data.items[0].employerVerifiedAt !== null, true);
  assert.equal(search.data.items[0].scheduleSummary, 'Tối T2');
  const noMatch = await call('GET', `/jobs?q=${encodeURIComponent(`phuc vu thu ${STAMP}`)}&slots=sang`);
  assert.equal(noMatch.data.total, 0);
  const without = await call('GET', `/jobs/count-without?filter=slots&q=${encodeURIComponent(`phuc vu thu ${STAMP}`)}&slots=sang`);
  assert.equal(without.data.total, 1);

  const page = await call('GET', `/employers/${ctx.employerSlug}`);
  assert.equal(page.status, 200);
  assert.match(page.data.verifiedInfo.taxCode, /\*{4}/);
  assert.equal((await call('GET', `/employers/${ctx.employerSlug}/jobs`)).data.total, 1);

  const pub = await call('GET', `/jobs/phuc-vu-${ctx.jobId}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.data.job.industryName, 'Phục vụ');
  assert.deepEqual([...pub.data.job.jobTypeNames].sort(), ctx.jobTypes.map((x) => x.name).sort());
});

test('Sửa tin đang tuyển: công khai vẫn bản cũ; Admin thấy phần thay đổi; duyệt xong đổi sang bản mới', async () => {
  const current = await call('GET', `/employer/jobs/${ctx.jobId}`, { token: employerToken });
  const newTitle = `Phục vụ thử ${STAMP} (tăng lương)`;
  const edited = await call('PUT', `/employer/jobs/${ctx.jobId}`, {
    token: employerToken,
    body: { title: newTitle, salaryMin: 28000, jobTypeIds: [...ctx.jobTypeIds].reverse(), version: current.data.version },
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.title, newTitle);
  assert.notEqual(edited.data.live.title, newTitle);

  const sub = await call('POST', `/employer/jobs/${ctx.jobId}/submit`, { token: employerToken });
  assert.equal(sub.data.kind, 'edit');
  assert.notEqual((await call('GET', `/jobs/${ctx.jobId}`)).data.job.title, newTitle);

  const detail = await call('GET', `/admin/moderation/jobs/${ctx.jobId}`, { token: adminToken });
  assert.deepEqual(detail.data.revision.changedFields, ['title', 'salary'], 'đổi thứ tự loại hình không tính là sửa');
  assert.ok(detail.data.previousApproved);

  // Số lượng / hạn nộp đổi ngay, không cần duyệt lại
  const quick = await call('PATCH', `/employer/jobs/${ctx.jobId}/quick`, { token: employerToken, body: { headcount: 5 } });
  assert.equal(quick.data.live.headcount, 5);

  const ok1 = await call('POST', `/admin/moderation/jobs/${ctx.jobId}/decision`, {
    token: adminToken,
    body: { action: 'approve', revisionId: detail.data.revision.id },
  });
  assert.equal(ok1.status, 200);
  const pub = await call('GET', `/jobs/${ctx.jobId}`);
  assert.equal(pub.data.job.title, newTitle);
  assert.equal(pub.data.job.headcount, 5);

  // Bỏ bớt một loại hình → phải duyệt lại, duyệt xong công khai chỉ còn một
  const cur2 = await call('GET', `/employer/jobs/${ctx.jobId}`, { token: employerToken });
  await call('PUT', `/employer/jobs/${ctx.jobId}`, { token: employerToken, body: { jobTypeIds: [ctx.jobTypeIds[0]], version: cur2.data.version } });
  await call('POST', `/employer/jobs/${ctx.jobId}/submit`, { token: employerToken });
  const detail2 = await call('GET', `/admin/moderation/jobs/${ctx.jobId}`, { token: adminToken });
  assert.deepEqual(detail2.data.revision.changedFields, ['jobTypeIds']);
  await call('POST', `/admin/moderation/jobs/${ctx.jobId}/decision`, { token: adminToken, body: { action: 'approve', revisionId: detail2.data.revision.id } });
  assert.deepEqual((await call('GET', `/jobs/${ctx.jobId}`)).data.job.jobTypeIds, [ctx.jobTypeIds[0]]);
});

test('Ẩn tin: biến mất khỏi công khai (410 hidden), NTD thấy lý do; đóng / nhân bản / xoá nháp', async () => {
  const noReason = await call('POST', `/admin/moderation/jobs/${ctx.jobId}/decision`, { token: adminToken, body: { action: 'hide' } });
  assert.equal(noReason.status, 422);
  const hide = await call('POST', `/admin/moderation/jobs/${ctx.jobId}/decision`, {
    token: adminToken,
    body: { action: 'hide', reason: 'Nội dung không phù hợp' },
  });
  assert.equal(hide.data.status, 'hidden');

  const gone = await call('GET', `/jobs/${ctx.jobId}`);
  assert.equal(gone.status, 410);
  assert.equal(gone.body.reason, 'hidden');
  assert.ok(gone.body.title);

  const list = await call('GET', '/employer/jobs?status=hidden', { token: employerToken });
  assert.equal(list.data.items[0].reason, 'Nội dung không phù hợp');
  assert.equal(list.data.counts.hidden, 1);

  await call('POST', `/admin/moderation/jobs/${ctx.jobId}/decision`, { token: adminToken, body: { action: 'unhide' } });
  const closeNoReason = await call('POST', `/employer/jobs/${ctx.jobId}/status`, { token: employerToken, body: { to: 'closed' } });
  assert.equal(closeNoReason.status, 422);
  const closed = await call('POST', `/employer/jobs/${ctx.jobId}/status`, { token: employerToken, body: { to: 'closed', reason: 'Đã tuyển đủ' } });
  assert.equal(closed.data.status, 'closed');
  assert.equal((await call('GET', `/jobs/${ctx.jobId}`)).body.reason, 'closed');

  const copy = await call('POST', `/employer/jobs/${ctx.jobId}/duplicate`, { token: employerToken });
  assert.equal(copy.status, 201);
  assert.equal(copy.data.status, 'draft');
  assert.equal(copy.data.applicationDeadline, null);
  assert.equal((await call('DELETE', `/employer/jobs/${ctx.jobId}`, { token: employerToken })).status, 409);
  assert.equal((await call('DELETE', `/employer/jobs/${copy.data.id}`, { token: employerToken })).status, 204);
});

test('Trang chủ: số liệu thật', async () => {
  const home = await call('GET', '/home');
  assert.equal(home.status, 200);
  assert.equal(typeof home.data.stats.openJobs, 'number');
  assert.ok(Array.isArray(home.data.latest));
});
