import { describeLocation, locationIdByCode } from './catalogMock';
import { getFileMeta, seedDocument } from './filesMock';

/**
 * Giả lập hồ sơ đơn vị + xác minh NTD + hàng đợi duyệt xác minh của Admin (Đợt 1 — Bước 2).
 *
 *   GET  /employer/profile                        → profile (kèm verifiedInfo nếu đã xác minh)
 *   PUT  /employer/profile {..., version}         → profile | 409 VERSION_CONFLICT | 422 {fields}
 *   (GET /employer/overview nằm trong jobsMock.js vì cần số liệu tin tuyển dụng)
 *   GET  /employer/verification                   → { status, current, history, draft, requirements, config }
 *   PUT  /employer/verification/draft {step,data} → draft
 *   POST /employer/verification/submit            → 200 | 422 {fields, missingDocuments}
 *   GET  /admin/verifications?status=&page=       → { items, total }
 *   GET  /admin/verifications/:id                 → request + documents + previous
 *   POST /admin/verifications/:id/decision        → request | 409 ALREADY_DECIDED
 *
 * Tình huống thử:
 *   - Lưu hồ sơ với tên đơn vị "Thử xung đột" → 409 VERSION_CONFLICT.
 *   - NTD gửi xác minh → hồ sơ xuất hiện trong hàng đợi Admin; Admin quyết định → NTD thấy kết quả (cùng phiên, chưa F5).
 */

const CURRENT_EMPLOYER_ID = 1;
const DAY = 24 * 3600 * 1000;
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();

export const REQUIREMENTS = {
  company: [
    { key: 'business_license', label: 'Giấy phép đăng ký kinh doanh' },
    { key: 'representative_id', label: 'CCCD người đại diện' },
  ],
  household: [
    { key: 'household_certificate', label: 'Giấy chứng nhận đăng ký hộ kinh doanh' },
    { key: 'representative_id', label: 'CCCD người đại diện' },
  ],
  individual: [
    { key: 'id_front', label: 'CCCD mặt trước' },
    { key: 'id_back', label: 'CCCD mặt sau' },
  ],
};

const CONFIG = { slaText: '1–2 ngày làm việc' };

const fail = (status, code, message, extra = {}) => ({ status, data: { success: false, code, message, ...extra } });
const ok = (data, status = 200) => ({ status, data });

// ---------------- Hồ sơ đơn vị của NTD đang đăng nhập ----------------

const employer = {
  status: 'not_submitted',
  verifiedAt: null,
  verifiedInfo: null,
  draft: null,
  profile: {
    id: CURRENT_EMPLOYER_ID,
    version: 1,
    logo: null,
    displayName: 'Cà Phê Sáng',
    employerType: 'household',
    industryId: null,
    description: '',
    website: '',
    location: { provinceId: null, districtId: null, wardId: null },
    addressLine: '',
    contactEmail: 'ntd@demo.vn',
    contactPhone: '',
    representativeName: '',
    representativeTitle: '',
  },
};

const profileResponse = () => ({
  ...employer.profile,
  verificationStatus: employer.status,
  verifiedAt: employer.verifiedAt,
  verifiedInfo: employer.verifiedInfo,
});

const PHONE = /^0\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const validateProfile = (body) => {
  const fields = {};
  const name = String(body.displayName ?? '').trim();
  if (!name) fields.displayName = 'Vui lòng nhập tên đơn vị';
  else if (name.length > 200) fields.displayName = 'Tên đơn vị tối đa 200 ký tự';
  if (body.contactPhone && !PHONE.test(body.contactPhone)) fields.contactPhone = 'Số điện thoại gồm 10 số, bắt đầu bằng 0';
  if (body.contactEmail && !EMAIL.test(body.contactEmail)) fields.contactEmail = 'Email chưa đúng định dạng';
  if (body.website && !/^https?:\/\/[^\s.]+\.[^\s]{2,}$/i.test(body.website)) fields.website = 'Website phải bắt đầu bằng http:// hoặc https://';
  if (String(body.description ?? '').length > 2000) fields.description = 'Mô tả tối đa 2000 ký tự';
  return fields;
};

const isProfileComplete = (p) =>
  Boolean(p.displayName && p.employerType && p.industryId && p.location?.wardId && p.addressLine && (p.contactPhone || p.contactEmail));

const getProfile = () => ok(profileResponse());

const putProfile = ({ body }) => {
  const p = employer.profile;
  if (String(body.displayName ?? '').trim() === 'Thử xung đột' && Number(body.version) === p.version) {
    p.version += 1; // giả lập: người khác vừa lưu hồ sơ
  }
  if (Number(body.version) !== p.version) {
    return fail(409, 'VERSION_CONFLICT', 'Dữ liệu đã được người khác cập nhật', { currentVersion: p.version });
  }
  const fields = validateProfile(body);
  if (Object.keys(fields).length) return fail(422, 'VALIDATION_ERROR', Object.values(fields)[0], { fields });

  const allowed = [
    'logo', 'displayName', 'employerType', 'industryId', 'description', 'website', 'location',
    'addressLine', 'contactEmail', 'contactPhone', 'representativeName', 'representativeTitle',
  ];
  for (const key of allowed) if (body[key] !== undefined) p[key] = body[key];
  p.displayName = p.displayName.trim();
  p.version += 1;
  return ok(profileResponse());
};

/**
 * Ảnh chụp NTD đang đăng nhập — dùng bởi jobsMock (tổng quan, gửi duyệt tin, thông tin NTD cho Admin).
 * @returns {{ id: number, status: string, verifiedAt: string|null, profile: object, profileComplete: boolean }}
 */
export const getCurrentEmployer = () => ({
  id: CURRENT_EMPLOYER_ID,
  status: employer.status,
  verifiedAt: employer.verifiedAt,
  profile: { ...employer.profile },
  profileComplete: isProfileComplete(employer.profile),
  verifiedInfo: employer.verifiedInfo ? { ...employer.verifiedInfo } : null,
});

/** Công cụ thử (chỉ chế độ mock, môi trường dev): đánh dấu NTD đang đăng nhập đã xác minh */
export const markCurrentEmployerVerified = () => {
  employer.status = 'verified';
  employer.verifiedAt = new Date().toISOString();
  employer.verifiedInfo = {
    legalName: employer.profile.displayName,
    taxCode: '0312345678',
    registeredAddress: [employer.profile.addressLine, describeLocation(employer.profile.location)].filter(Boolean).join(', '),
  };
  return getCurrentEmployer();
};

// ---------------- Yêu cầu xác minh (của mọi NTD) ----------------

let nextRequestId = 900;
/** Mọi lần gửi xác minh, kể cả của NTD đang đăng nhập */
const requests = [];

const doc = (key, title, lines, kind) => [key, seedDocument(kind ?? 'image', { title, lines })];

const seedRequest = ({ employerId, employerName, attempt = 1, status, days, decidedDaysAgo, decisionReason = null, fixGuidance = null, flaggedFields = [], data, documents }) => {
  const request = {
    id: nextRequestId++,
    employerId,
    employerName,
    attempt,
    status,
    submittedAt: ago(days),
    decidedAt: decidedDaysAgo !== undefined ? ago(decidedDaysAgo) : null,
    decisionReason,
    fixGuidance,
    flaggedFields,
    data,
    documents: Object.fromEntries(documents),
  };
  requests.push(request);
  return request;
};

const loc = (province, district, ward) => ({
  provinceId: locationIdByCode(province),
  districtId: locationIdByCode(district),
  wardId: locationIdByCode(ward),
});

const seedQueue = () => {
  // Lần gửi trước (bị yêu cầu bổ sung) của "Giáo dục Ánh Dương"
  seedRequest({
    employerId: 12,
    employerName: 'Trung tâm Giáo dục Ánh Dương',
    status: 'needs_more_info',
    days: 9,
    decidedDaysAgo: 7,
    decisionReason: 'Ảnh giấy phép bị mờ, không đọc được mã số thuế.',
    fixGuidance: 'Chụp lại giấy phép ở nơi đủ sáng, thấy rõ 4 góc.',
    flaggedFields: ['documents.business_license', 'legalName'],
    data: {
      employerType: 'company', legalName: 'Công ty TNHH Ánh Dương', taxCode: '0312345678',
      registeredLocation: loc('01', '005', '00157'), addressLine: '12 Trần Thái Tông',
      representativeName: 'Lê Thị Thu', representativeTitle: 'Giám đốc', idNumberLast4: '4821',
    },
    documents: [
      doc('business_license', 'GIẤY PHÉP KINH DOANH', ['(ảnh mờ)', 'Tên: Công ty TNHH Ánh Dương']),
      doc('representative_id', 'CĂN CƯỚC CÔNG DÂN', ['Họ tên: Lê Thị Thu', 'Số: ********4821']),
    ],
  });
  seedRequest({
    employerId: 12,
    employerName: 'Trung tâm Giáo dục Ánh Dương',
    attempt: 2,
    status: 'pending',
    days: 5,
    data: {
      employerType: 'company', legalName: 'Công ty TNHH Giáo dục Ánh Dương', taxCode: '0312345678',
      registeredLocation: loc('01', '005', '00160'), addressLine: '12 Trần Thái Tông',
      representativeName: 'Lê Thị Thu', representativeTitle: 'Giám đốc', idNumberLast4: '4821',
    },
    documents: [
      doc('business_license', 'GIẤY PHÉP KINH DOANH', ['Tên: Công ty TNHH Giáo dục Ánh Dương', 'MST: 0312345678'], 'pdf'),
      doc('representative_id', 'CĂN CƯỚC CÔNG DÂN', ['Họ tên: Lê Thị Thu', 'Số: ********4821']),
    ],
  });
  seedRequest({
    employerId: 13,
    employerName: 'Trà Sữa Mây',
    status: 'pending',
    days: 3.5,
    data: {
      employerType: 'household', legalName: 'Hộ kinh doanh Trà Sữa Mây', taxCode: '8012345678',
      registeredLocation: loc('79', '770', '27142'), addressLine: '88 Võ Văn Tần',
      representativeName: 'Phạm Minh Tú', representativeTitle: 'Chủ hộ', idNumberLast4: '0912',
    },
    documents: [
      doc('household_certificate', 'GIẤY CHỨNG NHẬN HỘ KINH DOANH', ['Tên hộ: Trà Sữa Mây', 'Chủ hộ: Phạm Minh Tú']),
      doc('representative_id', 'CĂN CƯỚC CÔNG DÂN', ['Họ tên: Phạm Minh Tú', 'Số: ********0912']),
    ],
  });
  seedRequest({
    employerId: 14,
    employerName: 'Siêu thị Mini Xanh',
    status: 'pending',
    days: 1.2,
    data: {
      employerType: 'company', legalName: 'Công ty CP Bán lẻ Xanh', taxCode: '0109876543',
      registeredLocation: loc('79', '769', '26794'), addressLine: '5 Đường số 9',
      representativeName: 'Đỗ Quang Huy', representativeTitle: 'Quản lý cửa hàng', idNumberLast4: '7733',
    },
    documents: [
      doc('business_license', 'GIẤY PHÉP KINH DOANH', ['Tên: Công ty CP Bán lẻ Xanh', 'MST: 0109876543']),
      doc('representative_id', 'CĂN CƯỚC CÔNG DÂN', ['Họ tên: Đỗ Quang Huy', 'Số: ********7733']),
    ],
  });
  seedRequest({
    employerId: 15,
    employerName: 'Nguyễn Văn Bình',
    status: 'pending',
    days: 0.3,
    data: {
      employerType: 'individual', legalName: 'Nguyễn Văn Bình', taxCode: '',
      registeredLocation: loc('48', '492', '20227'), addressLine: '21 Lê Duẩn',
      representativeName: 'Nguyễn Văn Bình', representativeTitle: '', idNumberLast4: '5566',
    },
    documents: [
      doc('id_front', 'CCCD - MẶT TRƯỚC', ['Họ tên: Nguyễn Văn Bình', 'Số: ********5566']),
      doc('id_back', 'CCCD - MẶT SAU', ['Ngày cấp: 01/01/2022']),
    ],
  });
  seedRequest({
    employerId: 16,
    employerName: 'Quán Cơm Nhà Làm',
    status: 'needs_more_info',
    days: 4,
    decidedDaysAgo: 2,
    decisionReason: 'Tên không khớp giấy phép.',
    fixGuidance: 'Nhập đúng tên hộ kinh doanh như trên giấy chứng nhận.',
    flaggedFields: ['legalName'],
    data: {
      employerType: 'household', legalName: 'Cơm Nhà Làm', taxCode: '8098765432',
      registeredLocation: loc('79', '760', '26737'), addressLine: '3 Lê Thánh Tôn',
      representativeName: 'Trần Văn Hậu', representativeTitle: 'Chủ hộ', idNumberLast4: '1188',
    },
    documents: [
      doc('household_certificate', 'GIẤY CHỨNG NHẬN HỘ KINH DOANH', ['Tên hộ: Quán Cơm Nhà Làm']),
      doc('representative_id', 'CĂN CƯỚC CÔNG DÂN', ['Họ tên: Trần Văn Hậu']),
    ],
  });
  seedRequest({
    employerId: 17,
    employerName: 'Công ty CP Sự Kiện Vui',
    status: 'verified',
    days: 12,
    decidedDaysAgo: 11,
    data: {
      employerType: 'company', legalName: 'Công ty CP Sự Kiện Vui', taxCode: '0315556667',
      registeredLocation: loc('79', '778', '27475'), addressLine: '100 Nguyễn Thị Thập',
      representativeName: 'Vũ Hải Nam', representativeTitle: 'Giám đốc', idNumberLast4: '2468',
    },
    documents: [
      doc('business_license', 'GIẤY PHÉP KINH DOANH', ['Tên: Công ty CP Sự Kiện Vui']),
      doc('representative_id', 'CĂN CƯỚC CÔNG DÂN', ['Họ tên: Vũ Hải Nam']),
    ],
  });
  seedRequest({
    employerId: 18,
    employerName: 'Shop Thời Trang Sao',
    status: 'rejected',
    days: 6,
    decidedDaysAgo: 5,
    decisionReason: 'Giấy tờ có dấu hiệu chỉnh sửa.',
    fixGuidance: 'Liên hệ hỗ trợ nếu bạn cho rằng đây là nhầm lẫn.',
    data: {
      employerType: 'household', legalName: 'Hộ kinh doanh Sao', taxCode: '8011112222',
      registeredLocation: loc('01', '001', '00001'), addressLine: '9 Phúc Xá',
      representativeName: 'Ngô Bảo Ngọc', representativeTitle: 'Chủ hộ', idNumberLast4: '3030',
    },
    documents: [
      doc('household_certificate', 'GIẤY CHỨNG NHẬN HỘ KINH DOANH', ['Tên hộ: Sao']),
      doc('representative_id', 'CĂN CƯỚC CÔNG DÂN', ['Họ tên: Ngô Bảo Ngọc']),
    ],
  });
};

let seeded = false;
const ensureSeeded = () => {
  if (!seeded) {
    seeded = true;
    seedQueue();
  }
};

const requestsOf = (employerId) => requests.filter((r) => r.employerId === employerId).sort((a, b) => a.attempt - b.attempt);

const withAddress = (data) => ({ ...data, registeredAddress: [data.addressLine, describeLocation(data.registeredLocation)].filter(Boolean).join(', ') });

const presentRequest = (request) => ({
  ...request,
  data: withAddress(request.data),
  documents: Object.fromEntries(Object.entries(request.documents).map(([key, file]) => [key, getFileMeta(file.id) ?? file])),
});

// ---------------- API của NTD ----------------

const getVerification = () => {
  ensureSeeded();
  const history = requestsOf(CURRENT_EMPLOYER_ID).map(presentRequest).reverse();
  return ok({
    status: employer.status,
    current: history[0] ?? null,
    history,
    draft: employer.draft,
    requirements: REQUIREMENTS,
    config: CONFIG,
    verifiedAt: employer.verifiedAt,
    verifiedInfo: employer.verifiedInfo,
  });
};

const putDraft = ({ body }) => {
  employer.draft = { step: Number(body.step) || 0, data: body.data ?? {}, savedAt: new Date().toISOString() };
  return ok(employer.draft);
};

/** Kiểm tra dữ liệu gửi xác minh, trả { fields, missingDocuments } */
const validateSubmission = (data = {}) => {
  const fields = {};
  const type = data.employerType;
  if (!REQUIREMENTS[type]) fields.employerType = 'Vui lòng chọn loại hình';
  if (!String(data.legalName ?? '').trim()) fields.legalName = 'Vui lòng nhập tên pháp lý';
  if (type !== 'individual' && !/^(\d{10}|\d{13})$/.test(String(data.taxCode ?? ''))) {
    fields.taxCode = 'Mã số thuế gồm 10 hoặc 13 chữ số';
  }
  if (!data.registeredLocation?.wardId) fields.registeredLocation = 'Vui lòng chọn đủ tỉnh, quận, phường';
  if (!String(data.addressLine ?? '').trim()) fields.addressLine = 'Vui lòng nhập số nhà, tên đường';
  if (!String(data.representativeName ?? '').trim()) fields.representativeName = 'Vui lòng nhập họ tên người đại diện';
  if (!/^\d{12}$/.test(String(data.idNumber ?? '')) && !data.idNumberLast4) fields.idNumber = 'Số CCCD gồm 12 chữ số';
  const missingDocuments = (REQUIREMENTS[type] ?? []).map((r) => r.key).filter((key) => !data.documents?.[key]?.id);
  return { fields, missingDocuments };
};

const submit = ({ body }) => {
  ensureSeeded();
  const data = body?.data ?? employer.draft?.data;
  const { fields, missingDocuments } = validateSubmission(data);
  if (Object.keys(fields).length || missingDocuments.length) {
    return fail(422, 'VALIDATION_ERROR', 'Hồ sơ xác minh chưa đầy đủ', { fields, missingDocuments });
  }
  const previous = requestsOf(CURRENT_EMPLOYER_ID);
  const { idNumber, documents, ...rest } = data;
  const request = {
    id: nextRequestId++,
    employerId: CURRENT_EMPLOYER_ID,
    employerName: employer.profile.displayName,
    attempt: previous.length + 1,
    status: 'pending',
    submittedAt: new Date().toISOString(),
    decidedAt: null,
    decisionReason: null,
    fixGuidance: null,
    flaggedFields: [],
    // Chỉ lưu 4 số cuối CCCD
    data: { ...rest, idNumberLast4: idNumber ? String(idNumber).slice(-4) : data.idNumberLast4 },
    documents: Object.fromEntries(Object.entries(documents).map(([key, file]) => [key, { id: file.id }])),
  };
  requests.push(request);
  employer.status = 'pending';
  employer.draft = null;
  return ok({ status: employer.status, current: presentRequest(request) });
};

// ---------------- API của Admin ----------------

const STATUS_ORDER = { pending: 'oldest', needs_more_info: 'newest', verified: 'newest', rejected: 'newest' };

const adminList = ({ query }) => {
  ensureSeeded();
  const status = query.status || 'pending';
  const items = requests
    .filter((r) => r.status === status)
    .sort((a, b) =>
      STATUS_ORDER[status] === 'oldest'
        ? new Date(a.submittedAt) - new Date(b.submittedAt)
        : new Date(b.decidedAt ?? b.submittedAt) - new Date(a.decidedAt ?? a.submittedAt),
    );
  const pageSize = Math.min(Number(query.pageSize) || 20, 100);
  const page = Math.max(Number(query.page) || 1, 1);
  return ok({
    items: items.slice((page - 1) * pageSize, page * pageSize).map((r) => ({
      id: r.id,
      employerName: r.employerName,
      employerType: r.data.employerType,
      attempt: r.attempt,
      status: r.status,
      submittedAt: r.submittedAt,
      decidedAt: r.decidedAt,
    })),
    total: items.length,
    page,
    pageSize,
  });
};

const documentsList = (request) =>
  (REQUIREMENTS[request.data.employerType] ?? []).map((r) => ({
    key: r.key,
    label: r.label,
    file: request.documents[r.key] ? getFileMeta(request.documents[r.key].id) : null,
  }));

const adminDetail = ({ params }) => {
  ensureSeeded();
  const request = requests.find((r) => r.id === Number(params.id));
  if (!request) return fail(404, 'NOT_FOUND', 'Không tìm thấy yêu cầu xác minh');
  const previous = requestsOf(request.employerId).find((r) => r.attempt === request.attempt - 1);
  return ok({
    ...presentRequest(request),
    documents: documentsList(request),
    previous: previous
      ? {
          id: previous.id,
          status: previous.status,
          decisionReason: previous.decisionReason,
          decidedAt: previous.decidedAt,
          data: withAddress(previous.data),
          documents: documentsList(previous),
        }
      : null,
  });
};

const ACTION_STATUS = { approve: 'verified', needs_more_info: 'needs_more_info', reject: 'rejected' };

const decide = ({ params, body }) => {
  ensureSeeded();
  const request = requests.find((r) => r.id === Number(params.id));
  if (!request) return fail(404, 'NOT_FOUND', 'Không tìm thấy yêu cầu xác minh');
  if (request.status !== 'pending') return fail(409, 'ALREADY_DECIDED', 'Yêu cầu này đã được xử lý');
  if (!ACTION_STATUS[body.action]) return fail(422, 'VALIDATION_ERROR', 'Quyết định không hợp lệ', { fields: { action: 'Quyết định không hợp lệ' } });
  if (body.action !== 'approve' && !String(body.reason ?? '').trim()) {
    return fail(422, 'VALIDATION_ERROR', 'Vui lòng nhập lý do', { fields: { reason: 'Vui lòng nhập lý do' } });
  }

  Object.assign(request, {
    status: ACTION_STATUS[body.action],
    decidedAt: new Date().toISOString(),
    decisionReason: body.action === 'approve' ? null : body.reason.trim(),
    fixGuidance: body.action === 'approve' ? null : (body.fixGuidance ?? '').trim() || null,
    flaggedFields: body.action === 'approve' ? [] : body.flaggedFields ?? [],
  });

  if (request.employerId === CURRENT_EMPLOYER_ID) {
    employer.status = request.status;
    if (request.status === 'verified') {
      const data = withAddress(request.data);
      employer.verifiedAt = request.decidedAt;
      employer.verifiedInfo = { legalName: data.legalName, taxCode: data.taxCode, registeredAddress: data.registeredAddress };
    }
  }
  return ok(presentRequest(request));
};

export const verificationRoutes = [
  { method: 'GET', path: '/employer/profile', handler: getProfile },
  { method: 'PUT', path: '/employer/profile', handler: putProfile },
  { method: 'GET', path: '/employer/verification', handler: getVerification },
  { method: 'PUT', path: '/employer/verification/draft', handler: putDraft },
  { method: 'POST', path: '/employer/verification/submit', handler: submit },
  { method: 'GET', path: '/admin/verifications', handler: adminList },
  { method: 'GET', path: '/admin/verifications/:id', handler: adminDetail },
  { method: 'POST', path: '/admin/verifications/:id/decision', handler: decide },
];
