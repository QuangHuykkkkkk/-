import { JOB_CONFIG } from '../config';
import { findSensitiveKeywords } from '../utils/jobText';
import { toSlug } from '../utils/slug';
import { isoDatePlus, validateJob } from '../utils/validators';
import { describeLocation, industryIdByName, jobTypeIdByCode, locationIdByCode, skillsByNames } from './catalogMock';
import { getCurrentEmployer } from './verificationMock';

/**
 * Giả lập tin tuyển dụng của NTD + kiểm duyệt tin của Admin (Đợt 1 — Bước 3).
 *
 *   GET    /employer/overview                       → { verificationStatus, profileComplete, firstJobPosted, jobCounts }
 *   POST   /employer/jobs                           → job (draft)
 *   GET    /employer/jobs?status=&q=&sort=&page=    → { items, total, counts }
 *   GET    /employer/jobs/:id                       → job + pendingRevision? + lastModeration?
 *   PUT    /employer/jobs/:id {..., version}        → job | 409 VERSION_CONFLICT | 422 {fields}
 *   PATCH  /employer/jobs/:id/quick                 → job (số lượng, hạn nộp — không cần duyệt lại)
 *   POST   /employer/jobs/:id/submit                → revision | 403 EMPLOYER_NOT_VERIFIED | 409 PENDING_REVISION_EXISTS | 422
 *   POST   /employer/jobs/:id/withdraw-revision     → job
 *   POST   /employer/jobs/:id/status {to, reason}   → job
 *   POST   /employer/jobs/:id/duplicate             → job mới (draft)
 *   DELETE /employer/jobs/:id                       → 204 (chỉ nháp)
 *   GET    /admin/moderation/jobs?tab=&page=        → { items, total }
 *   GET    /admin/moderation/jobs/:id               → job + revision + previousApproved + flags + employerSummary + history
 *   POST   /admin/moderation/jobs/:id/decision      → job | 409 REVISION_CHANGED
 *
 * Tình huống thử:
 *   - Lưu tin có tiêu đề "Thử xung đột" → 409 VERSION_CONFLICT.
 *   - Mặc định NTD đang đăng nhập CHƯA xác minh → không gửi duyệt được. Trong console (chế độ dev + mock):
 *     window.__mock.verifyEmployer() để đánh dấu đã xác minh.
 */

const DAY = 24 * 3600 * 1000;
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
const ok = (data, status = 200) => ({ status, data });
const fail = (status, code, message, extra = {}) => ({ status, data: { success: false, code, message, ...extra } });
const ADMIN = 'Quản trị viên';

/** Các trường nội dung của tin (phần cần duyệt) */
const CONTENT_KEYS = [
  'title', 'industryId', 'jobTypeId', 'headcount', 'description', 'requirements', 'benefits', 'skills',
  'salaryNegotiable', 'salaryMin', 'salaryMax', 'salaryUnit', 'salaryNote',
  'useEmployerAddress', 'location', 'workAddress', 'schedules', 'scheduleNote',
  'applicationDeadline', 'contactName', 'contactPhone', 'contactEmail',
];

/** Nhóm so sánh khi duyệt bản sửa (changedFields) */
const DIFF_GROUPS = {
  title: ['title'],
  industryId: ['industryId'],
  jobTypeId: ['jobTypeId'],
  headcount: ['headcount'],
  description: ['description'],
  requirements: ['requirements'],
  benefits: ['benefits'],
  skills: ['skills'],
  salary: ['salaryNegotiable', 'salaryMin', 'salaryMax', 'salaryUnit', 'salaryNote'],
  location: ['useEmployerAddress', 'location', 'workAddress'],
  schedules: ['schedules'],
  scheduleNote: ['scheduleNote'],
  applicationDeadline: ['applicationDeadline'],
  contact: ['contactName', 'contactPhone', 'contactEmail'],
};

// ---------------- Nhà tuyển dụng ----------------

const loc = (province, district, ward) => ({
  provinceId: locationIdByCode(province),
  districtId: locationIdByCode(district),
  wardId: locationIdByCode(ward),
});

/** Thông tin pháp lý đã xác minh (mock) */
const legal = (legalName, taxCode, registeredAddress) => ({ legalName, taxCode, registeredAddress });

/** NTD khác (NTD đang đăng nhập lấy từ verificationMock) */
const OTHER_EMPLOYERS = {
  12: {
    name: 'Trung tâm Giáo dục Ánh Dương', verifiedAt: ago(7), joinedAt: ago(40), reportCount: 0, location: loc('01', '005', '00160'), addressLine: '12 Trần Thái Tông',
    employerType: 'company', industry: 'Gia sư', website: 'https://anhduong.edu.vn',
    description: 'Trung tâm dạy kèm và luyện thi cho học sinh cấp 2, cấp 3 tại Cầu Giấy.\n- Lớp nhỏ 5–8 học sinh\n- Giáo trình do trung tâm biên soạn',
    verifiedInfo: legal('Công ty TNHH Giáo dục Ánh Dương', '0109876543', '12 Trần Thái Tông, Cầu Giấy, Hà Nội'),
  },
  13: {
    name: 'Trà Sữa Mây', verifiedAt: null, joinedAt: ago(10), reportCount: 2, location: loc('79', '770', '27142'), addressLine: '88 Võ Văn Tần',
    employerType: 'household', industry: 'Pha chế', website: '', description: 'Quán trà sữa nhỏ ở Quận 3.',
  },
  14: {
    name: 'Siêu thị Mini Xanh', verifiedAt: ago(20), joinedAt: ago(60), reportCount: 0, location: loc('79', '769', '26794'), addressLine: '5 Đường số 9',
    employerType: 'company', industry: 'Bán hàng', website: 'https://minixanh.vn', description: 'Chuỗi siêu thị mini gần khu ký túc xá.',
    verifiedInfo: legal('Công ty CP Bán lẻ Xanh', '0314567890', '5 Đường số 9, Linh Trung, TP. Thủ Đức, TP. Hồ Chí Minh'),
  },
  17: {
    name: 'Công ty CP Sự Kiện Vui', verifiedAt: ago(11), joinedAt: ago(90), reportCount: 1, location: loc('79', '778', '27475'), addressLine: '100 Nguyễn Thị Thập',
    employerType: 'company', industry: 'Hỗ trợ sự kiện', website: 'https://sukienvui.vn', description: 'Tổ chức sự kiện doanh nghiệp, ra mắt sản phẩm.',
    verifiedInfo: legal('Công ty Cổ phần Sự Kiện Vui', '0312223334', '100 Nguyễn Thị Thập, Quận 7, TP. Hồ Chí Minh'),
  },
  20: {
    name: 'Nhà hàng Hương Quê', verifiedAt: ago(30), joinedAt: ago(120), reportCount: 0, location: loc('01', '005', '00157'), addressLine: '45 Xuân Thuỷ',
    employerType: 'company', industry: 'Phục vụ', website: 'https://huongque.vn',
    description: 'Nhà hàng món Việt truyền thống, phục vụ 200 khách mỗi tối.\n- Môi trường thân thiện, nhiều bạn sinh viên\n- Có bữa ăn ca',
    verifiedInfo: legal('Công ty TNHH Ẩm thực Hương Quê', '0101234567', '45 Xuân Thuỷ, Dịch Vọng, Cầu Giấy, Hà Nội'),
  },
  21: {
    name: 'Chuỗi Trà Sữa Bông', verifiedAt: ago(18), joinedAt: ago(70), reportCount: 0, location: loc('48', '492', '20227'), addressLine: '120 Bạch Đằng',
    employerType: 'company', industry: 'Pha chế', website: 'https://trasuabong.vn', description: 'Chuỗi 6 cửa hàng trà sữa tại Đà Nẵng.',
    verifiedInfo: legal('Công ty TNHH Bông Đà Nẵng', '0401122334', '120 Bạch Đằng, Hải Châu, Đà Nẵng'),
  },
  22: {
    name: 'Cửa hàng Tiện Lợi 24h', verifiedAt: ago(45), joinedAt: ago(200), reportCount: 0, location: loc('79', '760', '26737'), addressLine: '30 Lê Thánh Tôn',
    employerType: 'company', industry: 'Thu ngân', website: '', description: 'Cửa hàng tiện lợi mở cửa 24/7 tại trung tâm Quận 1.',
    verifiedInfo: legal('Công ty CP Tiện Lợi 24h', '0315556667', '30 Lê Thánh Tôn, Bến Thành, Quận 1, TP. Hồ Chí Minh'),
  },
  23: {
    name: 'Trung tâm Anh ngữ Sao Mai', verifiedAt: ago(25), joinedAt: ago(150), reportCount: 0, location: loc('01', '006', null), addressLine: '88 Chùa Bộc',
    employerType: 'company', industry: 'Trợ giảng', website: 'https://saomai.edu.vn', description: 'Dạy tiếng Anh giao tiếp cho thiếu nhi và người đi làm.',
    verifiedInfo: legal('Công ty TNHH Giáo dục Sao Mai', '0107778889', '88 Chùa Bộc, Đống Đa, Hà Nội'),
  },
  24: {
    name: 'Shop Thời Trang Nắng', verifiedAt: null, joinedAt: ago(15), reportCount: 0, location: loc('48', '490', null), addressLine: '15 Nguyễn Lương Bằng',
    employerType: 'household', industry: 'Bán hàng', website: '', description: 'Shop quần áo nữ, bán tại cửa hàng và online.',
  },
  25: {
    name: 'Công ty TNHH Giao Nhanh', verifiedAt: ago(60), joinedAt: ago(240), reportCount: 0, location: loc('79', '765', null), addressLine: '210 Điện Biên Phủ',
    employerType: 'company', industry: 'Giao hàng', website: 'https://giaonhanh.vn', description: 'Dịch vụ giao hàng nội thành trong 2 giờ.',
    verifiedInfo: legal('Công ty TNHH Giao Nhanh', '0318889990', '210 Điện Biên Phủ, Bình Thạnh, TP. Hồ Chí Minh'),
  },
  26: {
    name: 'Agency Truyền Thông Lửa', verifiedAt: ago(9), joinedAt: ago(80), reportCount: 0, location: loc('79', '770', '27154'), addressLine: '67 Trần Quốc Thảo',
    employerType: 'company', industry: 'Cộng tác viên nội dung', website: 'https://lua.agency', description: 'Agency nội dung số và sự kiện cho thương hiệu trẻ.',
    verifiedInfo: legal('Công ty TNHH Truyền Thông Lửa', '0316667778', '67 Trần Quốc Thảo, Quận 3, TP. Hồ Chí Minh'),
  },
  27: {
    name: 'Quán Ăn Nhà Bé', verifiedAt: null, joinedAt: ago(5), reportCount: 0, location: loc('01', '001', '00001'), addressLine: '9 Phúc Xá',
    employerType: 'household', industry: 'Phụ bếp', website: '', description: '',
  },
};

const employerInfo = (employerId) => {
  if (employerId === 1) {
    const current = getCurrentEmployer();
    return {
      id: 1,
      name: current.profile.displayName,
      employerType: current.profile.employerType,
      industryId: current.profile.industryId,
      website: current.profile.website,
      description: current.profile.description,
      verifiedInfo: current.verifiedInfo,
      verifiedAt: current.status === 'verified' || current.verifiedAt ? current.verifiedAt : null,
      verified: Boolean(current.verifiedAt),
      joinedAt: ago(14),
      reportCount: 0,
      location: current.profile.location,
      addressLine: current.profile.addressLine,
      logoUrl: current.profile.logo?.url ?? null,
    };
  }
  const other = OTHER_EMPLOYERS[employerId];
  return {
    id: employerId,
    ...other,
    industryId: other.industry ? industryIdByName(other.industry) : null,
    verifiedInfo: other.verifiedAt ? other.verifiedInfo ?? null : null,
    verified: Boolean(other.verifiedAt),
    logoUrl: null,
  };
};

// ---------------- Tin tuyển dụng ----------------

let nextJobId = 300;
let nextRevisionId = 7000;
const jobs = [];

const blankContent = () => ({
  title: '',
  industryId: null,
  jobTypeId: null,
  headcount: 1,
  description: '',
  requirements: '',
  benefits: '',
  skills: [],
  salaryNegotiable: false,
  salaryMin: null,
  salaryMax: null,
  salaryUnit: 'hour',
  salaryNote: '',
  useEmployerAddress: true,
  location: { provinceId: null, districtId: null, wardId: null },
  workAddress: '',
  schedules: [],
  scheduleNote: '',
  applicationDeadline: null,
  contactName: '',
  contactPhone: '',
  contactEmail: '',
});

const pickContent = (source) => Object.fromEntries(CONTENT_KEYS.filter((k) => source[k] !== undefined).map((k) => [k, source[k]]));

/** Nội dung kèm địa chỉ làm việc thực tế (lấy địa chỉ đơn vị nếu bật "Dùng địa chỉ đơn vị") */
const resolveContent = (content, employerId) => {
  const employer = employerInfo(employerId);
  const location = content.useEmployerAddress ? employer.location : content.location;
  const workAddress = content.useEmployerAddress ? employer.addressLine : content.workAddress;
  return {
    ...content,
    location,
    workAddress,
    locationId: location?.wardId ?? null,
    addressText: [workAddress, describeLocation(location ?? {})].filter(Boolean).join(', '),
  };
};

const createJob = ({ employerId, status, content, days = 3, publishedDaysAgo, extra = {} }) => {
  const id = nextJobId++;
  const job = {
    id,
    publicId: `T${id}`,
    slug: toSlug(content.title || 'tin-tuyen-dung'),
    employerId,
    status,
    content: { ...blankContent(), ...content },
    workingCopy: null,
    pendingRevision: null,
    lastModeration: null,
    closedReason: null,
    publishedAt: publishedDaysAgo !== undefined ? ago(publishedDaysAgo) : null,
    createdAt: ago(days + 1),
    updatedAt: ago(days),
    version: 1,
    history: [],
    ...extra,
  };
  jobs.push(job);
  return job;
};

const addHistory = (job, action, actor, reason = null, at = new Date().toISOString()) => job.history.push({ action, actor, reason, at });

const submitRevision = (job, kind, data, submittedDaysAgo) => {
  job.pendingRevision = { id: nextRevisionId++, kind, data: { ...data }, submittedAt: ago(submittedDaysAgo) };
  addHistory(job, kind === 'new' ? 'submit' : 'submit_revision', employerInfo(job.employerId).name, null, job.pendingRevision.submittedAt);
};

const DESC_CAFE = 'Phục vụ khách tại quán, order và mang đồ uống.\n- Dọn bàn, giữ quầy sạch sẽ\n- Hỗ trợ pha chế khi đông khách';
const REQ_STUDENT = '- Sinh viên, ưu tiên năm 1–3\n- Nhanh nhẹn, giao tiếp tốt';
const BENEFITS = '- Thưởng theo doanh thu\n- Được đào tạo pha chế miễn phí';

const seed = () => {
  const cafe = industryIdByName('Phục vụ');
  const contact = { contactName: 'Trần Thu Hà', contactPhone: '0901234567', contactEmail: 'ntd@demo.vn' };
  const evenings = [1, 3, 6].map((d) => ({ dayOfWeek: d, start: '18:00', end: '22:00' }));
  const weekend = [6, 7].map((d) => ({ dayOfWeek: d, start: '08:00', end: '17:00' }));

  // ----- NTD đang đăng nhập -----
  createJob({
    employerId: 1, status: 'draft', days: 1,
    content: { title: 'Nhân viên pha chế ca sáng', industryId: industryIdByName('Pha chế'), description: 'Pha chế cà phê, trà theo công thức của quán.', ...contact },
  });
  const pending = createJob({
    employerId: 1, status: 'pending_review', days: 0.4,
    content: {
      title: 'Phục vụ bàn cuối tuần', industryId: cafe, jobTypeId: jobTypeIdByCode('cuoi_tuan'), headcount: 3,
      description: DESC_CAFE, requirements: REQ_STUDENT, benefits: BENEFITS,
      skills: skillsByNames([['Giao tiếp'], ['Chăm sóc khách hàng', false]]),
      salaryMin: 25000, salaryMax: 28000, salaryUnit: 'hour', schedules: weekend, applicationDeadline: isoDatePlus(21), ...contact,
    },
  });
  submitRevision(pending, 'new', pending.content, 0.4);

  const changes = createJob({
    employerId: 1, status: 'changes_requested', days: 2,
    content: {
      title: 'Thu ngân ca tối', industryId: industryIdByName('Thu ngân'), headcount: 1,
      description: 'Tính tiền, xuất hoá đơn, kiểm két cuối ca.', salaryNegotiable: true, schedules: evenings,
      applicationDeadline: isoDatePlus(14), ...contact,
    },
  });
  addHistory(changes, 'submit', 'Cà Phê Sáng', null, ago(3));
  changes.lastModeration = { action: 'request_changes', reason: 'Lương không rõ ràng — vui lòng ghi khoảng lương cụ thể.', sections: ['salary'], at: ago(2) };
  addHistory(changes, 'request_changes', ADMIN, changes.lastModeration.reason, ago(2));

  const open1 = createJob({
    employerId: 1, status: 'open', days: 5, publishedDaysAgo: 5,
    content: {
      title: 'Nhân viên phục vụ ca tối – quán cà phê', industryId: cafe, jobTypeId: jobTypeIdByCode('theo_ca'), headcount: 2,
      description: DESC_CAFE, requirements: REQ_STUDENT, benefits: BENEFITS,
      skills: skillsByNames([['Giao tiếp'], ['Pha chế cà phê', false]]),
      salaryMin: 25000, salaryMax: 30000, salaryUnit: 'hour', salaryNote: 'Trả cuối tuần qua chuyển khoản',
      schedules: evenings, scheduleNote: 'Linh hoạt, xếp ca theo tuần', applicationDeadline: isoDatePlus(2), ...contact,
    },
  });
  addHistory(open1, 'submit', 'Cà Phê Sáng', null, ago(6));
  addHistory(open1, 'approve', ADMIN, null, ago(5));
  submitRevision(open1, 'edit', { ...open1.content, title: 'Nhân viên phục vụ ca tối – quán cà phê (tăng lương)', salaryMin: 28000, salaryMax: 32000 }, 1);

  createJob({
    employerId: 1, status: 'open', days: 8, publishedDaysAgo: 8,
    content: {
      title: 'Phụ bếp part-time', industryId: industryIdByName('Phụ bếp'), headcount: 1, description: 'Sơ chế nguyên liệu, rửa dụng cụ.',
      salaryMin: 22000, salaryUnit: 'hour', schedules: evenings, applicationDeadline: isoDatePlus(20), ...contact,
    },
  });
  createJob({
    employerId: 1, status: 'paused', days: 10, publishedDaysAgo: 12,
    content: {
      title: 'Giao hàng nội quận', industryId: industryIdByName('Giao hàng'), headcount: 2, description: 'Giao đồ uống cho khách trong bán kính 3 km.',
      salaryMin: 180000, salaryUnit: 'day', schedules: weekend, applicationDeadline: isoDatePlus(30), ...contact,
    },
  });
  createJob({
    employerId: 1, status: 'closed', days: 30, publishedDaysAgo: 45, extra: { closedReason: 'Đã tuyển đủ' },
    content: {
      title: 'Tuyển CTV phát tờ rơi dịp khai trương', industryId: industryIdByName('Phát tờ rơi'), headcount: 5, description: 'Phát tờ rơi quanh khu vực quán.',
      salaryMin: 150000, salaryUnit: 'day', schedules: weekend, applicationDeadline: isoDatePlus(1), ...contact,
    },
  });
  const rejected = createJob({
    employerId: 1, status: 'rejected', days: 6,
    content: {
      title: 'Nhân viên bán hàng online', industryId: industryIdByName('Bán hàng'), description: 'Bán hàng qua mạng xã hội. Cần đặt cọc 300.000 đ tiền hàng mẫu.',
      salaryNegotiable: true, schedules: evenings, applicationDeadline: isoDatePlus(10), ...contact,
    },
  });
  rejected.lastModeration = { action: 'reject', reason: 'Yêu cầu đặt cọc/phí', sections: [], at: ago(5) };
  addHistory(rejected, 'reject', ADMIN, 'Yêu cầu đặt cọc/phí', ago(5));
  const hidden = createJob({
    employerId: 1, status: 'hidden', days: 9, publishedDaysAgo: 15,
    content: {
      title: 'Tuyển gấp nhân viên kho', industryId: industryIdByName('Kho - kiểm hàng'), description: 'Kiểm đếm hàng nhập.',
      salaryMin: 25000, salaryUnit: 'hour', schedules: weekend, applicationDeadline: isoDatePlus(12), ...contact,
    },
  });
  hidden.lastModeration = { action: 'hide', reason: 'Nội dung không phù hợp', sections: [], at: ago(9) };
  addHistory(hidden, 'hide', ADMIN, 'Nội dung không phù hợp', ago(9));

  // ----- NTD khác (hàng đợi Admin) -----
  const milkTea = createJob({
    employerId: 13, status: 'pending_review', days: 3,
    content: {
      title: 'Nhân viên pha chế trà sữa', industryId: industryIdByName('Pha chế'), headcount: 2,
      description: 'Pha chế trà sữa theo công thức.\n- Nộp phí đồng phục và đặt cọc 500.000 đ khi nhận việc\n- Giữ CCCD trong thời gian thử việc',
      salaryMin: 15000, salaryMax: 18000, salaryUnit: 'hour', schedules: evenings, applicationDeadline: isoDatePlus(15),
      contactName: 'Phạm Minh Tú', contactPhone: '0912345678',
    },
  });
  submitRevision(milkTea, 'new', milkTea.content, 3);

  const tutorOpen = createJob({
    employerId: 12, status: 'open', days: 20, publishedDaysAgo: 20,
    content: {
      title: 'Gia sư Toán lớp 9', industryId: industryIdByName('Gia sư'), description: 'Dạy kèm Toán lớp 9 tại nhà học sinh.',
      salaryMin: 200000, salaryUnit: 'shift', schedules: [{ dayOfWeek: 2, start: '18:00', end: '20:00' }], applicationDeadline: isoDatePlus(25),
      contactName: 'Lê Thị Thu', contactPhone: '0987654321',
    },
  });
  addHistory(tutorOpen, 'approve', ADMIN, null, ago(20));
  const tutorDup = createJob({
    employerId: 12, status: 'pending_review', days: 1,
    content: { ...tutorOpen.content, applicationDeadline: isoDatePlus(30) },
  });
  submitRevision(tutorDup, 'new', tutorDup.content, 1);
  const assistant = createJob({
    employerId: 12, status: 'pending_review', days: 1.5,
    content: {
      title: 'Trợ giảng tiếng Anh thiếu nhi', industryId: industryIdByName('Trợ giảng'), jobTypeId: jobTypeIdByCode('theo_ca'), headcount: 2,
      description: 'Hỗ trợ giáo viên chính trong lớp tiếng Anh thiếu nhi.\n- Chuẩn bị học liệu\n- Theo dõi bài tập về nhà',
      requirements: '- Tiếng Anh giao tiếp tốt', skills: skillsByNames([['Tiếng Anh giao tiếp'], ['Làm việc nhóm', false]]),
      salaryMin: 4000000, salaryMax: 6000000, salaryUnit: 'month', schedules: evenings, applicationDeadline: isoDatePlus(20),
      contactName: 'Lê Thị Thu', contactPhone: '0987654321', contactEmail: 'tuyendung@anhduong.edu.vn',
    },
  });
  submitRevision(assistant, 'new', assistant.content, 1.5);

  const warehouse = createJob({
    employerId: 14, status: 'open', days: 15, publishedDaysAgo: 15,
    content: {
      title: 'Nhân viên kho ca đêm', industryId: industryIdByName('Kho - kiểm hàng'), headcount: 3,
      description: 'Sắp xếp hàng hoá, kiểm kê cuối ngày.', salaryMin: 27000, salaryMax: 30000, salaryUnit: 'hour',
      schedules: [5, 6].map((d) => ({ dayOfWeek: d, start: '22:00', end: '23:00' })), applicationDeadline: isoDatePlus(18),
      contactName: 'Đỗ Quang Huy', contactPhone: '0933333333',
    },
  });
  addHistory(warehouse, 'approve', ADMIN, null, ago(15));
  submitRevision(warehouse, 'edit', {
    ...warehouse.content,
    description: 'Sắp xếp hàng hoá, kiểm kê cuối ngày.\n- Hỗ trợ nhập liệu tồn kho',
    salaryMin: 30000, salaryMax: 35000, salaryNote: 'Trả theo tháng',
  }, 2.5);

  const event = createJob({
    employerId: 17, status: 'open', days: 6, publishedDaysAgo: 6,
    content: {
      title: 'Hỗ trợ sự kiện cuối tuần', industryId: industryIdByName('Hỗ trợ sự kiện'), headcount: 10,
      description: 'Check-in khách, hướng dẫn chỗ ngồi.', salaryMin: 300000, salaryUnit: 'day', schedules: weekend,
      applicationDeadline: isoDatePlus(5), contactName: 'Vũ Hải Nam', contactPhone: '0944444444',
    },
  });
  addHistory(event, 'approve', ADMIN, null, ago(6));
  const pg = createJob({
    employerId: 17, status: 'hidden', days: 4, publishedDaysAgo: 10,
    content: {
      title: 'PG sự kiện ra mắt sản phẩm', industryId: industryIdByName('PG/PB'), headcount: 4,
      description: 'Giới thiệu sản phẩm tại sự kiện.', salaryMin: 400000, salaryUnit: 'day', schedules: weekend,
      applicationDeadline: isoDatePlus(8), contactName: 'Vũ Hải Nam', contactPhone: '0944444444',
    },
  });
  pg.lastModeration = { action: 'hide', reason: 'Nhiều sinh viên báo cáo bị yêu cầu nộp phí', sections: [], at: ago(4) };
  addHistory(pg, 'hide', ADMIN, pg.lastModeration.reason, ago(4));

  seedPublicJobs();
};

// ---------------- Tin công khai (Bước 4): ≥ 40 tin đang tuyển, 3 tỉnh, 8+ ngành ----------------

const weekly = (list, start, end) => list.map((d) => ({ dayOfWeek: d, start, end }));
const SCHEDULES = {
  sang: weekly([1, 2, 3, 4, 5], '07:00', '11:00'),
  chieu: weekly([1, 2, 3, 4, 5], '13:00', '17:00'),
  toi: weekly([1, 3, 5], '18:00', '22:00'),
  toi2: weekly([2, 4, 6], '18:00', '22:00'),
  cuoiTuan: weekly([6, 7], '08:00', '17:00'),
  trua: weekly([1, 2, 3, 4, 5, 6], '10:30', '13:30'),
  linhHoat: [...weekly([2, 4], '14:00', '18:00'), ...weekly([7], '08:00', '12:00')],
};

/** [tiêu đề, ngành, lương từ, lương đến, đơn vị, lịch, loại hình, kỹ năng [tên, bắt buộc], mô tả] */
const TEMPLATES = {
  phucVuToi: ['Nhân viên phục vụ ca tối', 'Phục vụ', 25000, 30000, 'hour', 'toi', 'theo_ca', [['Giao tiếp'], ['Chăm sóc khách hàng', false]], 'Đón khách, ghi order, mang món.\n- Dọn bàn sau khi khách về\n- Hỗ trợ thu ngân giờ cao điểm'],
  phucVuCuoiTuan: ['Phục vụ tiệc cuối tuần', 'Phục vụ', 200000, 250000, 'day', 'cuoiTuan', 'cuoi_tuan', [['Giao tiếp'], ['Làm việc nhóm', false]], 'Phục vụ tiệc cưới, tiệc công ty vào cuối tuần.'],
  phuBep: ['Phụ bếp ca trưa', 'Phụ bếp', 23000, 26000, 'hour', 'trua', 'theo_gio', [['Nấu ăn cơ bản', false]], 'Sơ chế rau củ, chuẩn bị nguyên liệu.\n- Rửa dụng cụ, giữ bếp sạch'],
  thuNganToi: ['Thu ngân ca tối', 'Thu ngân', 24000, 27000, 'hour', 'toi2', 'theo_ca', [['Thu ngân'], ['Tin học văn phòng', false]], 'Tính tiền, xuất hoá đơn, đối chiếu két cuối ca.'],
  thuNganSang: ['Thu ngân ca sáng', 'Thu ngân', 23000, 25000, 'hour', 'sang', 'theo_ca', [['Thu ngân'], ['Đúng giờ']], 'Thu ngân quầy, sắp xếp hàng hoá đầu ngày.'],
  phaChe: ['Nhân viên pha chế trà sữa', 'Pha chế', 22000, 26000, 'hour', 'chieu', 'theo_ca', [['Pha chế trà sữa'], ['Làm việc nhóm', false]], 'Pha chế theo công thức chuẩn của chuỗi.\n- Được đào tạo 3 ngày đầu'],
  phucVuQuay: ['Nhân viên phục vụ quầy', 'Phục vụ', 22000, 25000, 'hour', 'toi', 'theo_ca', [['Giao tiếp']], 'Nhận order tại quầy, giao đồ uống cho khách.'],
  giaoHangTrua: ['Giao hàng ca trưa', 'Giao hàng', 30000, 35000, 'hour', 'trua', 'theo_gio', [['Lái xe máy']], 'Giao hàng trong bán kính 5 km.\n- Có phụ cấp xăng xe'],
  giaoHangToi: ['Giao hàng ca tối', 'Giao hàng', 32000, 38000, 'hour', 'toi', 'theo_gio', [['Lái xe máy'], ['Đúng giờ', false]], 'Giao đơn buổi tối, nhận hàng tại kho.'],
  toRoi: ['Phát tờ rơi khu đại học', 'Phát tờ rơi', 150000, 180000, 'day', 'cuoiTuan', 'thoi_vu', [['Giao tiếp', false]], 'Phát tờ rơi, giới thiệu chương trình khuyến mãi.'],
  kho: ['Nhân viên kiểm kho', 'Kho - kiểm hàng', 26000, 28000, 'hour', 'chieu', 'theo_gio', [['Kiểm kho'], ['Excel', false]], 'Kiểm đếm hàng nhập, sắp xếp kệ.'],
  banHang: ['Nhân viên bán hàng cuối tuần', 'Bán hàng', 200000, 230000, 'day', 'cuoiTuan', 'cuoi_tuan', [['Bán hàng'], ['Chăm sóc khách hàng', false]], 'Tư vấn và bán hàng tại cửa hàng.'],
  nhapLieu: ['Nhập liệu bán thời gian', 'Nhập liệu', 4000000, 5000000, 'month', 'sang', 'theo_gio', [['Nhập liệu nhanh'], ['Excel']], 'Nhập đơn hàng, cập nhật bảng tính hằng ngày.'],
  troGiang: ['Trợ giảng tiếng Anh thiếu nhi', 'Trợ giảng', 120000, 150000, 'shift', 'toi2', 'theo_ca', [['Tiếng Anh giao tiếp'], ['Làm việc nhóm', false]], 'Hỗ trợ giáo viên chính trong lớp.\n- Chấm bài tập về nhà'],
  giaSu: ['Gia sư Tiếng Anh lớp 6', 'Gia sư', 180000, 200000, 'shift', 'toi', 'theo_ca', [['Dạy kèm Tiếng Anh']], 'Dạy kèm tại nhà học sinh, 2 buổi mỗi tuần.'],
  fanpage: ['Cộng tác viên chăm sóc fanpage', 'Chăm sóc fanpage', 3000000, 4000000, 'month', 'linhHoat', 'tu_xa', [['Quản lý fanpage'], ['Viết nội dung', false]], 'Trả lời tin nhắn, đăng bài theo lịch.'],
  noiDung: ['Cộng tác viên viết bài', 'Cộng tác viên nội dung', 80000, 120000, 'task', 'linhHoat', 'tu_xa', [['Viết nội dung'], ['Thiết kế Canva', false]], 'Viết bài blog, mạng xã hội theo brief.'],
  pg: ['PG giới thiệu sản phẩm', 'PG/PB', 400000, 450000, 'day', 'cuoiTuan', 'thoi_vu', [['Giao tiếp'], ['Thuyết trình', false]], 'Giới thiệu sản phẩm tại siêu thị, trung tâm thương mại.'],
  suKien: ['Hỗ trợ sự kiện âm nhạc', 'Hỗ trợ sự kiện', 350000, 400000, 'day', 'cuoiTuan', 'thoi_vu', [['Tổ chức sự kiện', false], ['Chịu được áp lực']], 'Check-in khách, hướng dẫn khu vực.'],
};

/** Mỗi NTD đăng một nhóm tin phù hợp ngành của mình */
const PUBLIC_POSTS = {
  20: ['phucVuToi', 'phucVuCuoiTuan', 'phuBep', 'thuNganToi', 'giaoHangToi'],
  21: ['phaChe', 'phucVuQuay', 'thuNganSang', 'giaoHangTrua', 'toRoi'],
  22: ['thuNganSang', 'thuNganToi', 'kho', 'banHang', 'nhapLieu'],
  23: ['troGiang', 'giaSu', 'nhapLieu', 'fanpage', 'banHang'],
  24: ['banHang', 'fanpage', 'noiDung', 'kho'],
  25: ['giaoHangTrua', 'giaoHangToi', 'kho', 'nhapLieu'],
  26: ['pg', 'suKien', 'noiDung', 'fanpage', 'toRoi'],
  27: ['phucVuToi', 'phuBep', 'giaoHangTrua'],
};

const seedPublicJobs = () => {
  let i = 0;
  for (const [employerId, keys] of Object.entries(PUBLIC_POSTS)) {
    for (const key of keys) {
      const [title, industry, min, max, unit, schedule, jobType, skills, description] = TEMPLATES[key];
      const deadline = i % 9 === 4 ? 2 : 4 + ((i * 7) % 40);
      const publishedDaysAgo = ((i * 3) % 26) + 0.2;
      const job = createJob({
        employerId: Number(employerId), status: 'open', days: publishedDaysAgo, publishedDaysAgo,
        extra: { isFeatured: i % 5 === 0 },
        content: {
          title, industryId: industryIdByName(industry), jobTypeId: jobTypeIdByCode(jobType), headcount: 1 + (i % 4),
          description, requirements: REQ_STUDENT,
          benefits: i % 2 ? BENEFITS : '- Lương trả đúng hạn\n- Được xếp ca linh hoạt theo lịch học',
          skills: skillsByNames(skills), salaryMin: min, salaryMax: i % 4 === 3 ? null : max, salaryUnit: unit,
          schedules: SCHEDULES[schedule], scheduleNote: i % 3 === 0 ? 'Có thể đổi ca khi lịch thi thay đổi' : '',
          applicationDeadline: isoDatePlus(deadline),
          contactName: 'Phòng tuyển dụng', contactPhone: `09${String(10000000 + i * 137).slice(0, 8)}`,
        },
      });
      addHistory(job, 'approve', ADMIN, null, job.publishedAt);
      i += 1;
    }
  }

  // Tin đã hết hạn nhưng NTD chưa đóng → không hiển thị công khai
  const expired = createJob({
    employerId: 22, status: 'open', days: 40, publishedDaysAgo: 40,
    content: {
      title: 'Nhân viên kiểm kê cuối năm', industryId: industryIdByName('Kho - kiểm hàng'), description: 'Kiểm kê hàng hoá cuối năm.',
      salaryMin: 25000, salaryUnit: 'hour', schedules: SCHEDULES.chieu, applicationDeadline: isoDatePlus(-3),
      contactName: 'Phòng tuyển dụng', contactPhone: '0911111111',
    },
  });
  addHistory(expired, 'approve', ADMIN, null, ago(40));
};

let seeded = false;
const ensureSeeded = () => {
  if (!seeded) {
    seeded = true;
    seed();
  }
};

const findJob = (id, employerId) => jobs.find((j) => j.id === Number(id) && (employerId === undefined || j.employerId === employerId));

/** Nội dung NTD đang sửa: bản làm việc (tin đã công khai) hoặc nội dung chính */
const editingContent = (job) => job.workingCopy ?? job.content;

const employerView = (job) => ({
  ...resolveContent(editingContent(job), job.employerId),
  id: job.id,
  publicId: job.publicId,
  slug: job.slug,
  status: job.status,
  version: job.version,
  publishedAt: job.publishedAt,
  createdAt: job.createdAt,
  updatedAt: job.updatedAt,
  closedReason: job.closedReason,
  live: ['open', 'paused'].includes(job.status) ? resolveContent(job.content, job.employerId) : null,
  pendingRevision: job.pendingRevision
    ? { id: job.pendingRevision.id, kind: job.pendingRevision.kind, submittedAt: job.pendingRevision.submittedAt, data: resolveContent(job.pendingRevision.data, job.employerId) }
    : null,
  lastModeration: job.lastModeration,
});

const touch = (job) => {
  job.version += 1;
  job.updatedAt = new Date().toISOString();
};

// ---------------- API của NTD ----------------

const CURRENT = 1;

const overview = () => {
  ensureSeeded();
  const current = getCurrentEmployer();
  const mine = jobs.filter((j) => j.employerId === CURRENT);
  const count = (status) => mine.filter((j) => j.status === status).length;
  return ok({
    verificationStatus: current.status,
    profileComplete: current.profileComplete,
    firstJobPosted: mine.some((j) => j.publishedAt),
    jobCounts: { open: count('open'), pending_review: count('pending_review'), changes_requested: count('changes_requested') },
  });
};

const listMine = ({ query }) => {
  ensureSeeded();
  const mine = jobs.filter((j) => j.employerId === CURRENT);
  const counts = mine.reduce((acc, j) => ({ ...acc, [j.status]: (acc[j.status] ?? 0) + 1 }), {});
  counts.all = mine.length;

  let items = mine;
  if (query.status && query.status !== 'all') items = items.filter((j) => j.status === query.status);
  if (query.q) {
    const q = toSlug(query.q);
    items = items.filter((j) => toSlug(editingContent(j).title).includes(q));
  }
  items = [...items].sort((a, b) => {
    if (query.sort === 'deadline') {
      const da = editingContent(a).applicationDeadline ?? '9999';
      const db = editingContent(b).applicationDeadline ?? '9999';
      return da.localeCompare(db);
    }
    return new Date(b.updatedAt) - new Date(a.updatedAt);
  });

  const pageSize = Math.min(Number(query.pageSize) || 10, 50);
  const page = Math.max(Number(query.page) || 1, 1);
  return ok({
    items: items.slice((page - 1) * pageSize, page * pageSize).map((j) => {
      const content = resolveContent(editingContent(j), j.employerId);
      return {
        id: j.id,
        publicId: j.publicId,
        slug: j.slug,
        title: content.title,
        status: j.status,
        industryId: content.industryId,
        districtName: describeLocation({ districtId: content.location?.districtId }),
        applicationDeadline: (j.status === 'open' || j.status === 'paused' ? j.content : content).applicationDeadline,
        updatedAt: j.updatedAt,
        hasPendingRevision: Boolean(j.pendingRevision && j.pendingRevision.kind === 'edit'),
        reason: ['changes_requested', 'rejected', 'hidden'].includes(j.status) ? j.lastModeration?.reason ?? null : null,
        lastModeration: j.lastModeration,
        newApplications: null,
        totalApplications: null,
      };
    }),
    total: items.length,
    counts,
    page,
    pageSize,
  });
};

const getMine = ({ params }) => {
  ensureSeeded();
  const job = findJob(params.id, CURRENT);
  return job ? ok(employerView(job)) : fail(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
};

const createMine = ({ body }) => {
  ensureSeeded();
  const title = String(body.title ?? '').trim();
  if (title.length > 200) return fail(422, 'VALIDATION_ERROR', 'Tiêu đề tối đa 200 ký tự', { fields: { title: 'Tiêu đề tối đa 200 ký tự' } });
  const job = createJob({ employerId: CURRENT, status: 'draft', days: 0, content: pickContent(body) });
  job.updatedAt = new Date().toISOString();
  return ok(employerView(job), 201);
};

const EDITABLE = ['draft', 'changes_requested', 'rejected', 'open', 'paused'];

const updateMine = ({ params, body }) => {
  ensureSeeded();
  const job = findJob(params.id, CURRENT);
  if (!job) return fail(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
  if (String(body.title ?? '').trim() === 'Thử xung đột' && Number(body.version) === job.version) job.version += 1;
  if (Number(body.version) !== job.version) {
    return fail(409, 'VERSION_CONFLICT', 'Dữ liệu đã được người khác cập nhật', { currentVersion: job.version });
  }
  if (!EDITABLE.includes(job.status)) return fail(409, 'INVALID_STATUS', 'Tin ở trạng thái này không sửa được');
  if (job.pendingRevision?.kind === 'edit') return fail(409, 'PENDING_REVISION_EXISTS', 'Tin đã có bản sửa chờ duyệt');
  if (String(body.title ?? '').trim().length > 200) {
    return fail(422, 'VALIDATION_ERROR', 'Tiêu đề tối đa 200 ký tự', { fields: { title: 'Tiêu đề tối đa 200 ký tự' } });
  }

  const content = { ...editingContent(job), ...pickContent(body) };
  if (['open', 'paused'].includes(job.status)) job.workingCopy = content;
  else job.content = content;
  job.slug = toSlug(content.title || 'tin-tuyen-dung');
  touch(job);
  return ok(employerView(job));
};

const quickUpdate = ({ params, body }) => {
  ensureSeeded();
  const job = findJob(params.id, CURRENT);
  if (!job) return fail(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
  const patch = {};
  const fields = {};
  if (body.headcount !== undefined) {
    const n = Number(body.headcount);
    if (!Number.isInteger(n) || n < 1 || n > JOB_CONFIG.headcountMax) fields.headcount = `Số lượng cần tuyển từ 1 đến ${JOB_CONFIG.headcountMax}`;
    else patch.headcount = n;
  }
  if (body.applicationDeadline !== undefined) {
    const d = body.applicationDeadline;
    if (!d || d <= isoDatePlus(0) || d > isoDatePlus(JOB_CONFIG.deadlineMaxDays)) fields.applicationDeadline = 'Hạn nộp không hợp lệ';
    else patch.applicationDeadline = d;
  }
  if (Object.keys(fields).length) return fail(422, 'VALIDATION_ERROR', Object.values(fields)[0], { fields });
  Object.assign(job.content, patch);
  if (job.workingCopy) Object.assign(job.workingCopy, patch);
  if (job.pendingRevision) Object.assign(job.pendingRevision.data, patch);
  touch(job);
  return ok(employerView(job));
};

const validateForSubmit = (content, employerId) => {
  const employer = employerInfo(employerId);
  return validateJob(content, {
    employerHasAddress: Boolean(employer.location?.wardId && employer.addressLine),
    maxSkills: JOB_CONFIG.maxSkills,
    headcountMax: JOB_CONFIG.headcountMax,
    deadlineMaxDays: JOB_CONFIG.deadlineMaxDays,
  });
};

const submitMine = ({ params }) => {
  ensureSeeded();
  const job = findJob(params.id, CURRENT);
  if (!job) return fail(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
  if (getCurrentEmployer().status !== 'verified') {
    return fail(403, 'EMPLOYER_NOT_VERIFIED', 'Cần xác minh đơn vị trước khi gửi duyệt');
  }
  if (job.pendingRevision) return fail(409, 'PENDING_REVISION_EXISTS', 'Tin đã có bản sửa đang chờ duyệt');

  const published = ['open', 'paused'].includes(job.status);
  if (!published && !['draft', 'changes_requested', 'rejected'].includes(job.status)) {
    return fail(409, 'INVALID_STATUS', 'Tin ở trạng thái này không gửi duyệt được');
  }
  const content = editingContent(job);
  const fields = validateForSubmit(content, job.employerId);
  if (Object.keys(fields).length) return fail(422, 'VALIDATION_ERROR', 'Tin còn thiếu thông tin', { fields });

  job.pendingRevision = { id: nextRevisionId++, kind: published ? 'edit' : 'new', data: { ...content }, submittedAt: new Date().toISOString() };
  if (!published) job.status = 'pending_review';
  addHistory(job, published ? 'submit_revision' : 'submit', employerInfo(job.employerId).name);
  touch(job);
  return ok({ ...job.pendingRevision, job: employerView(job) });
};

const withdrawRevision = ({ params }) => {
  ensureSeeded();
  const job = findJob(params.id, CURRENT);
  if (!job) return fail(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
  if (!job.pendingRevision) return fail(409, 'NO_PENDING_REVISION', 'Không có bản nào đang chờ duyệt');
  if (job.pendingRevision.kind === 'new') job.status = 'draft';
  else job.workingCopy = { ...job.pendingRevision.data };
  job.pendingRevision = null;
  addHistory(job, 'withdraw', employerInfo(job.employerId).name);
  touch(job);
  return ok(employerView(job));
};

const TRANSITIONS = { paused: ['open'], open: ['paused'], closed: ['open', 'paused'] };

const changeStatus = ({ params, body }) => {
  ensureSeeded();
  const job = findJob(params.id, CURRENT);
  if (!job) return fail(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
  const allowedFrom = TRANSITIONS[body.to];
  if (!allowedFrom || !allowedFrom.includes(job.status)) return fail(409, 'INVALID_STATUS', 'Không thể chuyển trạng thái này');
  if (body.to === 'closed') {
    if (!String(body.reason ?? '').trim()) return fail(422, 'VALIDATION_ERROR', 'Vui lòng chọn lý do', { fields: { reason: 'Vui lòng chọn lý do' } });
    job.closedReason = body.reason.trim();
    job.pendingRevision = null;
    job.workingCopy = null;
  }
  job.status = body.to;
  touch(job);
  return ok(employerView(job));
};

const duplicate = ({ params }) => {
  ensureSeeded();
  const job = findJob(params.id, CURRENT);
  if (!job) return fail(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
  const copy = createJob({
    employerId: CURRENT,
    status: 'draft',
    days: 0,
    content: { ...job.content, title: `${job.content.title} (bản sao)`, applicationDeadline: null },
  });
  copy.updatedAt = new Date().toISOString();
  return ok(employerView(copy), 201);
};

const removeDraft = ({ params }) => {
  ensureSeeded();
  const job = findJob(params.id, CURRENT);
  if (!job) return fail(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
  if (job.status !== 'draft') return fail(409, 'INVALID_STATUS', 'Chỉ xoá được tin nháp');
  jobs.splice(jobs.indexOf(job), 1);
  return { status: 204, data: null };
};

// ---------------- API của Admin ----------------

const TABS = {
  new: (j) => j.pendingRevision?.kind === 'new',
  revisions: (j) => j.pendingRevision?.kind === 'edit',
  changes_requested: (j) => j.status === 'changes_requested',
  published: (j) => j.status === 'open' && !j.pendingRevision,
  hidden: (j) => j.status === 'hidden',
};

const sameJson = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const changedFieldsOf = (before, after) =>
  Object.entries(DIFF_GROUPS)
    .filter(([, keys]) => keys.some((key) => !sameJson(before[key], after[key])))
    .map(([group]) => group);

const flagsOf = (job, content) => {
  const flags = [];
  const employer = employerInfo(job.employerId);
  const keywords = findSensitiveKeywords(content);
  if (keywords.length) flags.push({ code: 'sensitive_keywords', keywords });
  const min = Number(content.salaryMin) || 0;
  const max = Number(content.salaryMax) || 0;
  if (!content.salaryNegotiable) {
    const abnormal =
      (content.salaryUnit === 'hour' && (min < JOB_CONFIG.lowHourlyWage || max > 200000)) ||
      (content.salaryUnit === 'month' && max > 30000000) ||
      (max && max > min * 3);
    if (abnormal) flags.push({ code: 'abnormal_salary', salaryMin: min, salaryMax: max, salaryUnit: content.salaryUnit });
  }
  if (!employer.verified) flags.push({ code: 'employer_unverified' });
  if (employer.reportCount > 0) flags.push({ code: 'employer_has_reports', count: employer.reportCount });
  const duplicateOf = jobs.find(
    (other) => other.id !== job.id && other.employerId === job.employerId && toSlug(other.content.title) === toSlug(content.title) && other.status !== 'draft',
  );
  if (duplicateOf) flags.push({ code: 'duplicate_job', title: duplicateOf.content.title, jobId: duplicateOf.id });
  return flags;
};

const moderationContent = (job) => job.pendingRevision?.data ?? job.content;

const employerSummary = (employerId) => {
  const employer = employerInfo(employerId);
  const theirs = jobs.filter((j) => j.employerId === employerId);
  return {
    id: employerId,
    name: employer.name,
    verifiedAt: employer.verified ? employer.verifiedAt : null,
    joinedAt: employer.joinedAt,
    jobsPosted: theirs.filter((j) => j.publishedAt).length,
    jobsRejectedOrHidden: theirs.filter((j) => ['rejected', 'hidden'].includes(j.status)).length,
    reportCount: employer.reportCount,
  };
};

const adminList = ({ query }) => {
  ensureSeeded();
  const tab = TABS[query.tab] ? query.tab : 'new';
  const queue = tab === 'new' || tab === 'revisions';
  const items = jobs
    .filter(TABS[tab])
    .sort((a, b) =>
      queue
        ? new Date(a.pendingRevision.submittedAt) - new Date(b.pendingRevision.submittedAt)
        : new Date(b.updatedAt) - new Date(a.updatedAt),
    );
  const pageSize = Math.min(Number(query.pageSize) || 20, 100);
  const page = Math.max(Number(query.page) || 1, 1);
  return ok({
    items: items.slice((page - 1) * pageSize, page * pageSize).map((j) => {
      const content = moderationContent(j);
      const employer = employerSummary(j.employerId);
      return {
        id: j.id,
        title: content.title,
        status: j.status,
        employerName: employer.name,
        employerVerifiedAt: employer.verifiedAt,
        submittedAt: j.pendingRevision?.submittedAt ?? j.updatedAt,
        revisionKind: j.pendingRevision?.kind ?? null,
        flagsCount: flagsOf(j, content).length,
      };
    }),
    total: items.length,
    page,
    pageSize,
  });
};

const adminDetail = ({ params }) => {
  ensureSeeded();
  const job = findJob(params.id);
  if (!job) return fail(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
  const revision = job.pendingRevision;
  const content = moderationContent(job);
  return ok({
    id: job.id,
    publicId: job.publicId,
    slug: job.slug,
    status: job.status,
    publishedAt: job.publishedAt,
    job: resolveContent(job.content, job.employerId),
    revision: revision
      ? {
          id: revision.id,
          kind: revision.kind,
          submittedAt: revision.submittedAt,
          data: resolveContent(revision.data, job.employerId),
          changedFields: revision.kind === 'edit' ? changedFieldsOf(job.content, revision.data) : [],
        }
      : null,
    previousApproved: revision?.kind === 'edit' ? resolveContent(job.content, job.employerId) : null,
    flags: flagsOf(job, content),
    employerSummary: employerSummary(job.employerId),
    employer: (({ name, verifiedAt, logoUrl }) => ({ name, verifiedAt: verifiedAt ?? null, logoUrl }))(employerInfo(job.employerId)),
    lastModeration: job.lastModeration,
    history: [...job.history].reverse(),
  });
};

const decide = ({ params, body }) => {
  ensureSeeded();
  const job = findJob(params.id);
  if (!job) return fail(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
  const { action } = body;
  const reason = String(body.reason ?? '').trim();
  const needsReason = ['request_changes', 'reject', 'hide'].includes(action);
  if (needsReason && !reason) return fail(422, 'VALIDATION_ERROR', 'Vui lòng nhập lý do', { fields: { reason: 'Vui lòng nhập lý do' } });

  const revision = job.pendingRevision;
  if (['approve', 'request_changes', 'reject'].includes(action)) {
    if (!revision) return fail(409, 'NO_PENDING_REVISION', 'Tin không còn bản chờ duyệt');
    if (body.revisionId && Number(body.revisionId) !== revision.id) {
      return fail(409, 'REVISION_CHANGED', 'Nhà tuyển dụng vừa thay đổi bản chờ duyệt');
    }
  }

  const now = new Date().toISOString();
  if (action === 'approve') {
    job.content = { ...revision.data };
    job.workingCopy = null;
    if (revision.kind === 'new') {
      job.status = 'open';
      job.publishedAt = now;
    }
    job.pendingRevision = null;
  } else if (action === 'request_changes' || action === 'reject') {
    if (revision.kind === 'new') job.status = action === 'reject' ? 'rejected' : 'changes_requested';
    else job.workingCopy = { ...revision.data };
    job.pendingRevision = null;
  } else if (action === 'hide') {
    if (!['open', 'paused'].includes(job.status)) return fail(409, 'INVALID_STATUS', 'Chỉ ẩn được tin đang công khai');
    job.status = 'hidden';
  } else if (action === 'unhide') {
    if (job.status !== 'hidden') return fail(409, 'INVALID_STATUS', 'Tin không ở trạng thái bị ẩn');
    job.status = 'open';
  } else {
    return fail(422, 'VALIDATION_ERROR', 'Quyết định không hợp lệ', { fields: { action: 'Quyết định không hợp lệ' } });
  }

  job.lastModeration = { action, reason: reason || null, sections: body.sections ?? [], at: now };
  addHistory(job, action, ADMIN, reason || null, now);
  touch(job);
  return ok({ id: job.id, status: job.status });
};

export const jobsRoutes = [
  { method: 'GET', path: '/employer/overview', handler: overview },
  { method: 'GET', path: '/employer/jobs', handler: listMine },
  { method: 'POST', path: '/employer/jobs', handler: createMine },
  { method: 'GET', path: '/employer/jobs/:id', handler: getMine },
  { method: 'PUT', path: '/employer/jobs/:id', handler: updateMine },
  { method: 'DELETE', path: '/employer/jobs/:id', handler: removeDraft },
  { method: 'PATCH', path: '/employer/jobs/:id/quick', handler: quickUpdate },
  { method: 'POST', path: '/employer/jobs/:id/submit', handler: submitMine },
  { method: 'POST', path: '/employer/jobs/:id/withdraw-revision', handler: withdrawRevision },
  { method: 'POST', path: '/employer/jobs/:id/status', handler: changeStatus },
  { method: 'POST', path: '/employer/jobs/:id/duplicate', handler: duplicate },
  { method: 'GET', path: '/admin/moderation/jobs', handler: adminList },
  { method: 'GET', path: '/admin/moderation/jobs/:id', handler: adminDetail },
  { method: 'POST', path: '/admin/moderation/jobs/:id/decision', handler: decide },
];

/** Dữ liệu dùng chung cho API công khai (publicMock.js) */
export const publicSource = {
  ensureSeeded: () => ensureSeeded(),
  jobs: () => jobs,
  employerInfo,
  resolveContent,
  employerIds: () => [1, ...Object.keys(OTHER_EMPLOYERS).map(Number)],
};
