/**
 * Kiểm thử luồng hồ sơ đơn vị + xác minh nhà tuyển dụng — chạy với CSDL thật (MySQL trong .env).
 *   npm run test:verification
 *
 * Cần mạng ở lần chạy đầu: tải dữ liệu OCR tiếng Việt và tra cứu mã số thuế (api.vietqr.io).
 * Ảnh khuôn mặt lấy từ ảnh mẫu của thư viện face-api (cùng một người xuất hiện ở nhiều ảnh).
 * Tự tạo tài khoản tạm *@verifytest.local và xoá (kèm file đã mã hoá) sau khi chạy xong.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import QRCode from 'qrcode';
import sharp from 'sharp';
import app from '../src/app.js';
import { removeFile } from '../src/services/secureStorage.js';
import { shutdownOcr } from '../src/services/verification/ocr.js';
import { signAccessToken } from '../src/utils/jwt.js';
import { removeDiacritics } from '../src/utils/vnText.js';

process.env.SMTP_HOST = '';

const require = createRequire(import.meta.url);
const SAMPLES = path.join(path.dirname(require.resolve('@vladmandic/face-api/package.json')), 'demo');

const prisma = new PrismaClient();
const DOMAIN = '@verifytest.local';
// Vinamilk — MST thật, đang hoạt động (dùng để kiểm tra tra cứu và đối chiếu tên)
const TAX_CODE = '0300588569';
const COMPANY = 'Công ty Cổ phần Sữa Việt Nam';
// Sinh 01/02/2003, cấp 15/06/2021 (18 tuổi) → hạn đến mốc 25 tuổi: 01/02/2028
const ID_NUMBER = '001203012345';
const DOB = '2003-02-01';
const ISSUED_AT = '2021-06-15';
const REP_NAME = 'Nguyễn Văn An';

let server;
let base;
let employer;
let admin;
const images = {};

// ------------------------------------------------------------------
// Dựng ảnh kiểm thử
// ------------------------------------------------------------------

/** Cắt khuôn mặt (mở rộng quanh khung mặt) từ ảnh mẫu. Toạ độ khung mặt đo sẵn bằng face-api. */
const FACES = {
  // Cùng một người trong ảnh mẫu 1, 2, 4 (khoảng cách descriptor < 0.55)
  personRight1: { file: 'sample1.jpg', index: 2 },
  personRight2: { file: 'sample4.jpg', index: 0 },
  personForLeft: { file: 'sample4.jpg', index: 0 },
  personIdCard: { file: 'sample4.jpg', index: 3 },
  // Người khác
  otherPerson: { file: 'sample5.jpg', index: 3 },
};

const detectBoxes = async (file) => {
  const { detectFace } = await import('../src/services/verification/face.js');
  await detectFace(await sharp({ create: { width: 64, height: 64, channels: 3, background: '#fff' } }).jpeg().toBuffer());
  const tf = require('@tensorflow/tfjs');
  const faceapi = require('@vladmandic/face-api/dist/face-api.node-wasm.js');
  const { data, info } = await sharp(path.join(SAMPLES, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const tensor = tf.tensor3d(new Uint8Array(data), [info.height, info.width, 3], 'int32');
  const results = await faceapi
    .detectAllFaces(tensor, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 }))
    .withFaceLandmarks()
    .withFaceDescriptors();
  tf.dispose(tensor);
  return { boxes: results.map((r) => r.detection.box), width: info.width, height: info.height };
};

const cropFace = async ({ file, index }, { flip = false, pad = 0.5, width = 480 } = {}) => {
  const { boxes, width: imgW, height: imgH } = await detectBoxes(file);
  const box = boxes[index];
  const left = Math.max(0, Math.round(box.x - box.width * pad));
  const top = Math.max(0, Math.round(box.y - box.height * pad));
  const w = Math.min(imgW - left, Math.round(box.width * (1 + 2 * pad)));
  const h = Math.min(imgH - top, Math.round(box.height * (1 + 2 * pad)));
  let pipeline = sharp(path.join(SAMPLES, file)).extract({ left, top, width: w, height: h });
  if (flip) pipeline = pipeline.flop();
  return pipeline.resize({ width }).jpeg({ quality: 92 }).toBuffer();
};

const textImage = (lines, { width = 1600, height = 1100, fontSize = 40 } = {}) =>
  sharp(
    Buffer.from(
      `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#fbf8f0"/>${lines
        .map((line, i) => `<text x="70" y="${120 + i * (fontSize * 1.7)}" font-size="${fontSize}" font-family="Arial">${line}</text>`)
        .join('')}</svg>`,
    ),
  )
    .jpeg({ quality: 90 })
    .toBuffer();

const idCardFront = async (faceBuffer, { name = REP_NAME, id = ID_NUMBER } = {}) => {
  const qr = await QRCode.toBuffer(`${id}|123456789|${name}|01022003|Nam|12 Lê Lợi, Hà Nội|15062021`, { width: 240, margin: 1 });
  const face = await sharp(faceBuffer).resize(380, 480, { fit: 'cover' }).toBuffer();
  const text = await textImage(['CĂN CƯỚC CÔNG DÂN', `Số: ${id}`, `Họ và tên: ${name}`, 'Ngày sinh: 01/02/2003', 'Quê quán: Thanh Xuân, Hà Nội', 'Có giá trị đến: 01/02/2028'], {
    width: 820,
    height: 420,
    fontSize: 34,
  });
  return sharp({ create: { width: 1400, height: 880, channels: 3, background: '#e7eef5' } })
    .composite([
      { input: face, left: 50, top: 280 },
      { input: qr, left: 1110, top: 40 },
      { input: text, left: 420, top: 330 },
    ])
    .jpeg({ quality: 90 })
    .toBuffer();
};

// ------------------------------------------------------------------
// Gọi API
// ------------------------------------------------------------------

const call = async (method, url, { token, json, form } = {}) => {
  const res = await fetch(`${base}/api/v1${url}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(json && { 'Content-Type': 'application/json' }) },
    body: json ? JSON.stringify(json) : form,
  });
  const type = res.headers.get('content-type') ?? '';
  const body = type.includes('application/json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, body, type };
};

const blob = (buffer, type = 'image/jpeg') => new Blob([buffer], { type });

const startLiveness = async (steps) => {
  const res = await call('POST', '/employers/me/verification/liveness', { token: employer.token });
  assert.equal(res.status, 201);
  // Ảnh mẫu không có tư thế nhìn thẳng của người này → đặt thứ tự động tác cố định cho bài kiểm thử
  if (steps) await prisma.verificationLivenessSession.update({ where: { token: res.body.data.token }, data: { steps } });
  return res.body.data.token;
};

const submitForm = ({ token, name = REP_NAME, idFront = images.idFront, selfies = images.selfies }) => {
  const form = new FormData();
  form.append('representativeName', name);
  form.append('idNumber', ID_NUMBER);
  form.append('dob', DOB);
  form.append('gender', 'Nam');
  form.append('hometown', 'Thanh Xuân, Hà Nội');
  form.append('residence', '12 Lê Lợi, Hà Nội');
  form.append('issuedAt', ISSUED_AT);
  form.append('issuedBy', 'Cục Cảnh sát quản lý hành chính về trật tự xã hội');
  form.append('consent', 'true');
  form.append('livenessToken', token);
  form.append('businessLicense', blob(images.license), 'license.jpg');
  form.append('idFront', blob(idFront), 'front.jpg');
  form.append('idBack', blob(images.idBack), 'back.jpg');
  selfies.forEach((buffer, i) => form.append('selfies', blob(buffer), `selfie-${i}.jpg`));
  return form;
};

/** Xác thực khuôn mặt cho một phiên quét: CCCD mặt trước + ảnh quét */
const faceCheck = ({ token, idFront = images.idFront, selfies = images.selfies }) => {
  const form = new FormData();
  form.append('livenessToken', token);
  form.append('idFront', blob(idFront), 'front.jpg');
  selfies.forEach((buffer, i) => form.append('selfies', blob(buffer), `selfie-${i}.jpg`));
  return call('POST', '/employers/me/verification/face-check', { token: employer.token, form });
};

const createUser = async (roleCode, name) => {
  const role = await prisma.role.findUnique({ where: { code: roleCode } });
  assert.ok(role, 'Chưa có vai trò trong CSDL — hãy chạy npm run prisma:seed');
  const user = await prisma.user.create({
    data: {
      email: `${name}-${Date.now()}${DOMAIN}`,
      passwordHash: 'x',
      roleId: role.id,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    },
  });
  return { ...user, token: signAccessToken({ sub: user.id, role: roleCode.toLowerCase() }) };
};

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://localhost:${server.address().port}`;

  // Dọn dữ liệu cũ nếu lần chạy trước bị dừng giữa chừng
  await prisma.employerProfile.deleteMany({ where: { taxCode: TAX_CODE, user: { email: { endsWith: DOMAIN } } } });
  employer = await createUser('EMPLOYER', 'ntd');
  admin = await createUser('ADMIN', 'admin');

  images.license = await textImage([
    'CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM',
    'GIẤY CHỨNG NHẬN ĐĂNG KÝ DOANH NGHIỆP',
    'CÔNG TY CỔ PHẦN',
    `Mã số doanh nghiệp: ${TAX_CODE}`,
    `1. Tên công ty viết bằng tiếng Việt: ${COMPANY.toUpperCase()}`,
    '2. Địa chỉ trụ sở chính: 10 Tân Trào, Phường Tân Mỹ, TP Hồ Chí Minh',
    '4. Người đại diện theo pháp luật của công ty',
    `Họ và tên: ${REP_NAME.toUpperCase()} Giới tính: Nam`,
  ]);
  images.blurryLicense = await sharp(images.license).blur(8).jpeg().toBuffer();
  images.idBack = await textImage(['Đặc điểm nhân dạng: Sẹo chấm C.1cm', 'Ngày, tháng, năm: 15/06/2021', 'CỤC TRƯỞNG CỤC CẢNH SÁT'], {
    width: 1400,
    height: 880,
  });
  images.idFront = await idCardFront(await cropFace(FACES.personIdCard));
  images.idFrontOther = await idCardFront(await cropFace(FACES.otherPerson));
  images.selfies = [
    await cropFace(FACES.personRight1),
    await cropFace(FACES.personForLeft, { flip: true }),
    await cropFace(FACES.personRight2),
  ];
});

after(async () => {
  const docs = await prisma.employerVerificationDocument.findMany({
    where: { request: { employerProfile: { user: { email: { endsWith: DOMAIN } } } } },
  });
  await Promise.all(docs.map((doc) => removeFile(doc.fileUrl).catch(() => {})));
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await prisma.$disconnect();
  await shutdownOcr();
  server.closeAllConnections();
  server.close();
});

// ------------------------------------------------------------------

test('quyền: sinh viên/khách không gọi được API nhà tuyển dụng và admin', async () => {
  const anonymous = await call('GET', '/employers/me/profile', { token: 'sai' });
  assert.equal(anonymous.status, 401);
  const asAdmin = await call('GET', '/employers/me/profile', { token: admin.token });
  assert.equal(asAdmin.status, 403);
  const asEmployer = await call('GET', '/admin/verifications', { token: employer.token });
  assert.equal(asEmployer.status, 403);
});

test('hồ sơ đơn vị: MST sai chữ số kiểm tra → 400; hợp lệ → 200; chưa có hồ sơ thì chưa xác minh được', async () => {
  const empty = await call('GET', '/employers/me/profile', { token: employer.token });
  assert.equal(empty.body.data.profile, null);

  const noProfile = await call('POST', '/employers/me/verification/liveness', { token: employer.token });
  assert.equal(noProfile.status, 409);
  assert.equal(noProfile.body.code, 'PROFILE_REQUIRED');

  const payload = {
    employerType: 'company',
    companyName: COMPANY,
    taxCode: '0300588560',
    contactName: 'Phòng nhân sự',
    contactPhone: '0912345678',
    contactEmail: 'tuyendung@vinamilk.com.vn',
    website: 'https://www.vinamilk.com.vn',
    address: '10 Tân Trào, Phường Tân Mỹ, TP Hồ Chí Minh',
  };
  const bad = await call('PUT', '/employers/me/profile', { token: employer.token, json: payload });
  assert.equal(bad.status, 400);
  assert.match(bad.body.errors.taxCode, /chữ số kiểm tra/);

  const ok = await call('PUT', '/employers/me/profile', { token: employer.token, json: { ...payload, taxCode: TAX_CODE } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.profile.verificationStatus, 'not_submitted');

  const status = await call('GET', '/employers/me/verification', { token: employer.token });
  assert.deepEqual(status.body.data.requiredDocuments, ['businessLicense', 'idFront', 'idBack']);
});

test('kiểm tra nhanh ảnh: giấy phép đọc được MST + người đại diện; ảnh mờ bị từ chối; CCCD đọc đủ các trường', async () => {
  const check = (kind, buffer) => {
    const form = new FormData();
    form.append('kind', kind);
    form.append('file', blob(buffer), 'x.jpg');
    return call('POST', '/employers/me/verification/check-image', { token: employer.token, form });
  };

  const license = await check('businessLicense', images.license);
  assert.equal(license.status, 200);
  const lic = license.body.data.extracted;
  assert.equal(license.body.data.ok, true, JSON.stringify(license.body.data));
  assert.ok(lic.taxCodes.includes(TAX_CODE), `OCR đọc được: ${lic.taxCodes}`);
  assert.equal(lic.taxCodeMatches, true);
  // OCR có thể đọc thiếu dấu (NGUYEN thay vì NGUYỄN) — so khớp không phân biệt dấu như hệ thống
  assert.equal(removeDiacritics(lic.representative), removeDiacritics(REP_NAME));

  const blurry = await check('businessLicense', images.blurryLicense);
  assert.equal(blurry.body.data.ok, false);
  assert.match(blurry.body.data.issues[0], /mờ/);

  const idFront = await check('idFront', images.idFront);
  const front = idFront.body.data.extracted;
  assert.equal(idFront.body.data.ok, true, JSON.stringify(idFront.body.data));
  assert.equal(front.qrRead, true);
  assert.equal(front.idNumber, ID_NUMBER);
  assert.equal(front.fullName, REP_NAME.toUpperCase());
  assert.equal(front.dob, DOB);
  assert.equal(front.gender, 'Nam');
  assert.equal(front.residence, '12 Lê Lợi, Hà Nội');
  assert.equal(front.issuedAt, ISSUED_AT);

  const idBack = await check('idBack', images.idBack);
  assert.equal(idBack.body.data.extracted.issuedAt, ISSUED_AT);
  assert.match(idBack.body.data.extracted.issuedBy, /Cục Cảnh sát/);

  const notImage = new FormData();
  notImage.append('kind', 'idBack');
  notImage.append('file', new Blob(['hello'], { type: 'text/plain' }), 'a.txt');
  const wrongType = await call('POST', '/employers/me/verification/check-image', { token: employer.token, form: notImage });
  assert.equal(wrongType.status, 400);
  assert.equal(wrongType.body.code, 'INVALID_FILE_TYPE');
});

test('xác thực khuôn mặt: sai động tác → 422; khác người với CCCD → 422; đúng → 200 và không xác thực lại được', async () => {
  const wrongPose = await faceCheck({ token: await startLiveness(['front', 'left', 'right']) });
  assert.equal(wrongPose.status, 422);
  assert.equal(wrongPose.body.code, 'FACE_CHECK_FAILED');
  assert.match(wrongPose.body.message, /Bước 1/);

  const other = await faceCheck({ token: await startLiveness(['right', 'left', 'right']), idFront: images.idFrontOther });
  assert.equal(other.status, 422);
  assert.ok(other.body.issues.some((i) => i.key === 'face_match'), JSON.stringify(other.body.issues));

  const token = await startLiveness(['right', 'left', 'right']);
  const ok = await faceCheck({ token });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.ok(['match', 'review'].includes(ok.body.data.status));
  assert.ok(ok.body.data.similarity > 0);

  const again = await faceCheck({ token });
  assert.equal(again.status, 409);
});

test('gửi hồ sơ: chưa xác thực khuôn mặt → 422; đổi ảnh sau khi xác thực → 422; thông tin khác QR → 422; thiếu trường CCCD → 400', async () => {
  const notChecked = await call('POST', '/employers/me/verification', {
    token: employer.token,
    form: submitForm({ token: await startLiveness(['right', 'left', 'right']) }),
  });
  assert.equal(notChecked.status, 422);
  assert.ok(notChecked.body.issues.some((i) => i.key === 'liveness'));

  const token = await startLiveness(['right', 'left', 'right']);
  assert.equal((await faceCheck({ token })).status, 200);
  const swapped = await call('POST', '/employers/me/verification', {
    token: employer.token,
    form: submitForm({ token, idFront: images.idFrontOther }),
  });
  assert.equal(swapped.status, 422);
  assert.match(swapped.body.message, /đã thay đổi/);

  const token2 = await startLiveness(['right', 'left', 'right']);
  assert.equal((await faceCheck({ token: token2 })).status, 200);
  const wrongName = await call('POST', '/employers/me/verification', {
    token: employer.token,
    form: submitForm({ token: token2, name: 'Trần Thị Bình' }),
  });
  assert.equal(wrongName.status, 422);
  assert.ok(wrongName.body.issues.some((i) => i.key === 'id_qr'), JSON.stringify(wrongName.body.issues));

  const missing = new FormData();
  missing.append('representativeName', REP_NAME);
  missing.append('idNumber', ID_NUMBER);
  missing.append('consent', 'true');
  missing.append('livenessToken', 'x');
  const invalid = await call('POST', '/employers/me/verification', { token: employer.token, form: missing });
  assert.equal(invalid.status, 400);
  for (const field of ['dob', 'gender', 'hometown', 'residence', 'issuedAt']) assert.ok(invalid.body.errors[field], field);
});

test('gửi hồ sơ hợp lệ → 201; admin thấy đủ thông tin CCCD + người đại diện khớp giấy phép; duyệt; ảnh khuôn mặt bị xoá', async () => {
  const token = await startLiveness(['right', 'left', 'right']);
  assert.equal((await faceCheck({ token })).status, 200);
  const res = await call('POST', '/employers/me/verification', { token: employer.token, form: submitForm({ token }) });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const requestId = res.body.data.requestId;

  const status = await call('GET', '/employers/me/verification', { token: employer.token });
  assert.equal(status.body.data.status, 'pending');

  const locked = await call('PUT', '/employers/me/profile', {
    token: employer.token,
    json: {
      employerType: 'company',
      companyName: 'Tên khác',
      taxCode: TAX_CODE,
      contactName: 'Phòng nhân sự',
      contactPhone: '0912345678',
      address: '10 Tân Trào, TP Hồ Chí Minh',
    },
  });
  assert.equal(locked.status, 409);
  assert.equal(locked.body.code, 'VERIFICATION_PENDING');

  // Quản trị viên duyệt hồ sơ
  const list = await call('GET', '/admin/verifications?status=pending', { token: admin.token });
  assert.ok(list.body.data.items.some((item) => item.id === requestId));

  const detail = await call('GET', `/admin/verifications/${requestId}`, { token: admin.token });
  const data = detail.body.data;
  assert.equal(data.representativeIdLast4, '2345');
  assert.equal(data.identity.gender, 'Nam');
  assert.equal(data.identity.hometown, 'Thanh Xuân, Hà Nội');
  assert.equal(data.identity.residence, '12 Lê Lợi, Hà Nội');
  assert.equal(data.identity.issuedAt.slice(0, 10), ISSUED_AT);
  assert.equal(data.identity.expiresAt.slice(0, 10), '2028-02-01');
  assert.equal(removeDiacritics(data.licenseRepresentative), removeDiacritics(REP_NAME));
  assert.ok(data.faceMatchScore > 0);
  const byKey = Object.fromEntries(data.checks.map((c) => [c.key, c.status]));
  assert.equal(byKey.license_tax_code, 'pass');
  assert.equal(byKey.license_representative, 'pass');
  assert.equal(byKey.id_qr, 'pass');
  assert.equal(byKey.id_expiry, 'pass');
  assert.equal(byKey.liveness, 'pass');
  assert.ok(['pass', 'warn'].includes(byKey.face_match));
  assert.equal(data.documents.length, 6);

  const front = data.documents.find((doc) => doc.type === 'idFront');
  const file = await call('GET', `/admin/verifications/${requestId}/documents/${front.id}/file`, { token: admin.token });
  assert.equal(file.status, 200);
  assert.equal(file.type, 'image/jpeg');
  assert.deepEqual(file.body, images.idFront, 'ảnh giải mã phải trùng ảnh gốc');

  const stored = await prisma.employerVerificationDocument.findUnique({ where: { id: front.id } });
  const fs = await import('node:fs/promises');
  const { STORAGE_DIR } = await import('../src/config/verification.js');
  const raw = await fs.readFile(path.join(STORAGE_DIR, 'verification', stored.fileUrl));
  assert.notEqual(raw.subarray(0, 2).toString('hex'), 'ffd8', 'file trên đĩa không được là JPEG thô');

  const approve = await call('POST', `/admin/verifications/${requestId}/approve`, { token: admin.token });
  assert.equal(approve.status, 200);
  const twice = await call('POST', `/admin/verifications/${requestId}/approve`, { token: admin.token });
  assert.equal(twice.status, 409);

  const selfies = await prisma.employerVerificationDocument.findMany({ where: { requestId, documentType: 'FACE_SELFIE' } });
  assert.ok(selfies.every((doc) => doc.deletedAt), 'ảnh khuôn mặt phải bị xoá sau khi duyệt');
  const gone = await call('GET', `/admin/verifications/${requestId}/documents/${selfies[0].id}/file`, { token: admin.token });
  assert.equal(gone.status, 410);

  const verified = await call('GET', '/employers/me/verification', { token: employer.token });
  assert.equal(verified.body.data.status, 'verified');

  // Đổi tên sau khi đã xác minh → mất xác minh
  const changed = await call('PUT', '/employers/me/profile', {
    token: employer.token,
    json: {
      employerType: 'company',
      companyName: 'Công ty Cổ phần Sữa Việt Nam - Chi nhánh mới',
      taxCode: TAX_CODE,
      contactName: 'Phòng nhân sự',
      contactPhone: '0912345678',
      address: '10 Tân Trào, TP Hồ Chí Minh',
    },
  });
  assert.equal(changed.status, 200);
  assert.equal(changed.body.data.verificationReset, true);
});
