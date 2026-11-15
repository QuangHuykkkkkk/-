import { JOB_LIMITS, MAX_WEEKLY_HOURS, MIN_WAGE } from '../../config/jobs.js';
import { moderateJob } from '../../services/jobModeration.js';
import ApiError from '../../utils/ApiError.js';
import { removeDiacritics } from '../../utils/vnText.js';
import * as jobRepository from './job.repository.js';
import { normalizeJob, SALARY_TYPES, WORK_ARRANGEMENTS } from './job.validation.js';

/**
 * Nghiệp vụ tin tuyển dụng.
 *
 * Vòng đời:
 *   DRAFT ──gửi đăng──▶ PUBLISHED (nội dung sạch, tự duyệt)  hoặc  PENDING (có dấu hiệu → admin duyệt)
 *   PENDING ──admin──▶ PUBLISHED / REJECTED          REJECTED ──sửa──▶ DRAFT
 *   PUBLISHED ⇄ PAUSED (nhà tuyển dụng)              PUBLISHED/PAUSED ──hết hạn / đóng──▶ CLOSED
 *   PUBLISHED/PAUSED ──admin ẩn──▶ HIDDEN ──admin khôi phục──▶ PUBLISHED
 * Chỉ đơn vị ĐÃ XÁC MINH mới gửi đăng được; tin của đơn vị mất xác minh không hiện công khai.
 */

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const STATUS_TO_API = {
  DRAFT: 'draft',
  PENDING: 'pending_review',
  PUBLISHED: 'open',
  PAUSED: 'paused',
  REJECTED: 'rejected',
  HIDDEN: 'hidden',
  CLOSED: 'closed',
};
const API_TO_STATUS = Object.fromEntries(Object.entries(STATUS_TO_API).map(([k, v]) => [v, k]));
const EDITABLE = ['DRAFT', 'REJECTED', 'PENDING', 'PUBLISHED', 'PAUSED'];

const lower = (value) => value?.toLowerCase() ?? null;
const num = (decimal) => (decimal === null || decimal === undefined ? null : Number(decimal));
const toIsoDate = (date) => (date ? new Date(date.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10) : null);
/** Hạn nộp lưu là cuối ngày theo giờ Việt Nam */
const deadlineOf = (iso) => (iso ? new Date(`${iso}T23:59:59+07:00`) : null);

export const slugOf = (title) =>
  removeDiacritics(title)
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80)
    .replace(/^-|-$/g, '');

const schedulesToApi = (rows) =>
  rows.map((row) => ({ dayOfWeek: DAYS.indexOf(row.dayOfWeek) + 1, start: row.startTime, end: row.endTime }));

/** "T2, T4 18:00–22:00 · T7 08:00–12:00" */
const DAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
export const scheduleSummary = (job) => {
  if (job.isScheduleFlexible) return 'Giờ làm linh hoạt';
  const groups = new Map();
  for (const s of job.schedules) {
    const key = `${s.startTime}–${s.endTime}`;
    groups.set(key, [...(groups.get(key) ?? []), DAYS.indexOf(s.dayOfWeek)]);
  }
  return [...groups.entries()]
    .map(([time, days]) => `${days.sort((a, b) => a - b).map((d) => DAY_SHORT[d]).join(', ')} ${time}`)
    .join(' · ');
};

/** Dữ liệu chung cho thẻ tin (danh sách) */
const toCard = (job) => ({
  id: job.id,
  slug: slugOf(job.title),
  title: job.title,
  status: STATUS_TO_API[job.status],
  industry: job.industry,
  province: job.location?.name ?? null,
  locationId: job.locationId,
  address: job.address,
  workArrangement: lower(job.workArrangement),
  salaryType: lower(job.salaryType),
  salaryMin: num(job.salaryMin),
  salaryMax: num(job.salaryMax),
  vacancies: job.vacancies,
  isScheduleFlexible: job.isScheduleFlexible,
  scheduleSummary: scheduleSummary(job),
  deadline: job.deadline,
  publishedAt: job.publishedAt,
  updatedAt: job.updatedAt,
  viewCount: job.viewCount,
  applicationCount: job._count?.applications ?? 0,
  employerId: job.employerProfile?.id ?? null,
  employerName: job.employerProfile?.companyName ?? null,
  employerVerifiedAt: job.employerProfile?.verificationStatus === 'VERIFIED' ? job.employerProfile.verifiedAt : null,
});

/** Chi tiết đầy đủ (form sửa, trang chi tiết) */
const toDetail = (job, { forOwner = false, forAdmin = false } = {}) => ({
  ...toCard(job),
  industryId: job.industryId,
  description: job.description,
  requirements: job.requirements,
  benefits: job.benefits,
  schedules: schedulesToApi(job.schedules),
  skills: job.skills.map((s) => ({ skillId: s.skillId, name: s.skill.name, isRequired: s.isRequired })),
  deadlineDate: toIsoDate(job.deadline),
  closedAt: job.closedAt,
  employer: {
    id: job.employerProfile.id,
    name: job.employerProfile.companyName,
    type: lower(job.employerProfile.employerType),
    website: job.employerProfile.website,
    size: job.employerProfile.companySize,
    description: job.employerProfile.description,
    address: job.employerProfile.address,
    verifiedAt: job.employerProfile.verificationStatus === 'VERIFIED' ? job.employerProfile.verifiedAt : null,
  },
  ...((forOwner || forAdmin) && {
    rejectionReason: job.rejectionReason,
    moderationFlags: job.moderationFlags ?? [],
    riskLevel: lower(job.riskLevel),
    autoApproved: job.autoApproved,
    submittedAt: job.submittedAt,
    reviewedAt: job.reviewedAt,
    createdAt: job.createdAt,
  }),
  ...(forAdmin && {
    reviewedBy: job.reviewedBy,
    employerEmail: job.employerProfile.user?.email ?? null,
    employerVerificationStatus: lower(job.employerProfile.verificationStatus),
  }),
});

/** Dữ liệu đã chuẩn hoá → các cột CSDL */
const toFields = (data) => ({
  title: data.title,
  industryId: data.industryId,
  vacancies: data.vacancies,
  workArrangement: data.workArrangement.toUpperCase(),
  locationId: data.locationId,
  address: data.address,
  salaryType: data.salaryType.toUpperCase(),
  salaryMin: data.salaryMin,
  salaryMax: data.salaryMax,
  isScheduleFlexible: data.isScheduleFlexible,
  description: data.description,
  requirements: data.requirements,
  benefits: data.benefits,
  deadline: deadlineOf(data.deadline),
});
const toScheduleRows = (data) =>
  data.schedules.map((s) => ({ dayOfWeek: DAYS[s.dayOfWeek - 1], startTime: s.start, endTime: s.end }));

/** Dữ liệu tin đang lưu → dạng đầu vào API (để kiểm tra lại khi gửi đăng) */
const toInput = (job) => ({
  title: job.title,
  industryId: job.industryId,
  vacancies: job.vacancies,
  workArrangement: lower(job.workArrangement),
  locationId: job.locationId,
  address: job.address ?? '',
  salaryType: lower(job.salaryType),
  salaryMin: num(job.salaryMin),
  salaryMax: num(job.salaryMax),
  isScheduleFlexible: job.isScheduleFlexible,
  schedules: schedulesToApi(job.schedules),
  description: job.description ?? '',
  requirements: job.requirements ?? '',
  benefits: job.benefits ?? '',
  skills: job.skills.map((s) => ({ skillId: s.skillId, isRequired: s.isRequired })),
  deadline: toIsoDate(job.deadline) ?? '',
});

const validationError = (errors) => new ApiError(400, 'VALIDATION_ERROR', Object.values(errors)[0], {}, errors);

/** Kiểm tra các id tham chiếu có tồn tại */
const checkReferences = async (data) => {
  const errors = {};
  if (data.industryId && !(await jobRepository.countIndustry(data.industryId))) errors.industryId = 'Ngành nghề không tồn tại';
  if (data.locationId && !(await jobRepository.countProvince(data.locationId))) errors.locationId = 'Tỉnh/thành không tồn tại';
  if (data.skills.length) {
    const ids = data.skills.map((s) => s.skillId);
    if ((await jobRepository.countSkills(ids)) !== ids.length) errors.skills = 'Có kỹ năng không tồn tại';
  }
  if (Object.keys(errors).length) throw validationError(errors);
};

const requireProfile = async (userId) => {
  const profile = await jobRepository.findEmployerProfile(userId);
  if (!profile) throw new ApiError(409, 'PROFILE_REQUIRED', 'Vui lòng hoàn thiện hồ sơ đơn vị trước khi đăng tin');
  return profile;
};

const requireVerified = (profile) => {
  if (profile.verificationStatus !== 'VERIFIED') {
    throw new ApiError(
      403,
      'EMPLOYER_NOT_VERIFIED',
      'Đơn vị cần được xác minh (giấy phép kinh doanh + danh tính người đại diện) trước khi đăng tin. Bạn vẫn có thể lưu nháp.',
    );
  }
};

const loadOwnJob = async (userId, id) => {
  const profile = await requireProfile(userId);
  const job = await jobRepository.findById(Number(id));
  if (!job || job.employerProfileId !== profile.id) throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
  return { profile, job };
};

/**
 * Quyết định trạng thái khi tin được gửi đăng / sửa lúc đang hiển thị:
 * nội dung sạch → đăng ngay; có dấu hiệu → chờ admin, báo cho admin.
 */
const moderationDecision = (data) => {
  const { flags, riskLevel } = moderateJob(data);
  return { flags, riskLevel, autoApprove: flags.length === 0 };
};

const pendingNotice = (profile, title, id) =>
  jobRepository.notifyAdmins({
    title: 'Tin tuyển dụng cần kiểm duyệt',
    content: `${profile.companyName}: "${title}" có dấu hiệu cần xem xét.`,
    link: `/admin/kiem-duyet-tin/${id}`,
  });

// ==================================================================
// Danh mục
// ==================================================================

/** GET /jobs/meta */
export const getMeta = async () => {
  const [provinces, industries, skills] = await Promise.all([
    jobRepository.findProvinces(),
    jobRepository.findIndustries(),
    jobRepository.findSkills(),
  ]);
  return {
    provinces,
    industries,
    skills,
    workArrangements: WORK_ARRANGEMENTS,
    salaryTypes: SALARY_TYPES,
    limits: { ...JOB_LIMITS, minWage: MIN_WAGE, maxWeeklyHours: MAX_WEEKLY_HOURS },
  };
};

// ==================================================================
// Nhà tuyển dụng
// ==================================================================

/** GET /employers/me/jobs?status=open */
export const listMine = async (userId, { status } = {}) => {
  const profile = await requireProfile(userId);
  await jobRepository.closeExpired();
  const dbStatus = API_TO_STATUS[status] ?? null;
  const [items, counts] = await Promise.all([
    jobRepository.listByEmployer(profile.id, dbStatus),
    jobRepository.countByStatus(profile.id),
  ]);
  return {
    items: items.map(toCard),
    counts: Object.fromEntries(Object.entries(STATUS_TO_API).map(([db, api]) => [api, counts[db] ?? 0])),
    canPublish: profile.verificationStatus === 'VERIFIED',
    verificationStatus: lower(profile.verificationStatus),
  };
};

/** GET /employers/me/jobs/:id */
export const getMine = async (userId, id) => {
  await jobRepository.closeExpired();
  const { job } = await loadOwnJob(userId, id);
  return toDetail(job, { forOwner: true });
};

/** POST /employers/me/jobs/check — kiểm tra trước khi gửi (không lưu) */
export const checkDraft = async (userId, body) => {
  const profile = await requireProfile(userId);
  const { data, errors } = normalizeJob(body, 'publish');
  const { flags, riskLevel } = moderateJob(data);
  return {
    errors,
    flags,
    riskLevel: lower(riskLevel),
    canPublish: profile.verificationStatus === 'VERIFIED',
    willAutoPublish: Object.keys(errors).length === 0 && flags.length === 0,
  };
};

const assertSubmitLimits = async (profile, { excludeActive = false } = {}) => {
  const active = await jobRepository.countActive(profile.id);
  if (!excludeActive && active >= JOB_LIMITS.maxActivePosts) {
    throw new ApiError(409, 'TOO_MANY_ACTIVE_JOBS', `Mỗi đơn vị tối đa ${JOB_LIMITS.maxActivePosts} tin đang hoạt động. Hãy đóng bớt tin cũ.`);
  }
  const recent = await jobRepository.countSubmittedSince(profile.id, new Date(Date.now() - 24 * 3600 * 1000));
  if (recent >= JOB_LIMITS.maxSubmissionsPerDay) {
    throw new ApiError(429, 'TOO_MANY_SUBMISSIONS', `Tối đa ${JOB_LIMITS.maxSubmissionsPerDay} lần gửi đăng tin mỗi ngày.`);
  }
};

/** Trường trạng thái khi gửi đăng */
const submitFields = (decision) => ({
  status: decision.autoApprove ? 'PUBLISHED' : 'PENDING',
  moderationFlags: decision.flags,
  riskLevel: decision.riskLevel,
  autoApproved: decision.autoApprove,
  submittedAt: new Date(),
  publishedAt: decision.autoApprove ? new Date() : null,
  rejectionReason: null,
  reviewedAt: null,
  reviewedById: null,
});

const resultMessage = (status) =>
  ({
    DRAFT: 'Đã lưu nháp',
    PENDING: 'Tin đang chờ kiểm duyệt — chúng tôi sẽ xem trong vòng 24 giờ',
    PUBLISHED: 'Tin đã được đăng',
    PAUSED: 'Đã lưu thay đổi',
  })[status] ?? 'Đã lưu';

/**
 * POST /employers/me/jobs — tạo tin. body.submit = true → gửi đăng luôn.
 * @returns {{ job, message }}
 */
export const createJob = async (userId, body) => {
  const profile = await requireProfile(userId);
  const submit = body.submit === true;
  const { data, errors } = normalizeJob(body, submit ? 'publish' : 'draft');
  if (Object.keys(errors).length) throw validationError(errors);
  await checkReferences(data);

  let fields = { ...toFields(data), status: 'DRAFT' };
  let decision = null;
  if (submit) {
    requireVerified(profile);
    await assertSubmitLimits(profile);
    decision = moderationDecision(data);
    fields = { ...fields, ...submitFields(decision) };
  }

  const id = await jobRepository.createJob({
    employerProfileId: profile.id,
    fields,
    schedules: toScheduleRows(data),
    skills: data.skills,
  });
  if (decision && !decision.autoApprove) await pendingNotice(profile, data.title, id);
  return { job: toDetail(await jobRepository.findById(id), { forOwner: true }), message: resultMessage(fields.status) };
};

/**
 * PUT /employers/me/jobs/:id — sửa tin.
 * - Nháp / bị từ chối: lưu như nháp (bị từ chối → về nháp); body.submit = true → gửi đăng.
 * - Đang tuyển / tạm dừng / chờ duyệt: phải đủ thông tin; kiểm tra nội dung lại —
 *   có dấu hiệu → chuyển sang chờ duyệt (ẩn khỏi trang tìm việc cho tới khi admin duyệt).
 */
export const updateJob = async (userId, id, body) => {
  const { profile, job } = await loadOwnJob(userId, id);
  if (!EDITABLE.includes(job.status)) {
    throw new ApiError(409, 'JOB_NOT_EDITABLE', 'Tin đã đóng hoặc bị ẩn không sửa được. Hãy nhân bản để đăng tin mới.');
  }

  const live = ['PUBLISHED', 'PAUSED', 'PENDING'].includes(job.status);
  const submit = body.submit === true || live;
  const { data, errors } = normalizeJob(body, submit ? 'publish' : 'draft');
  if (Object.keys(errors).length) throw validationError(errors);
  await checkReferences(data);

  let fields = { ...toFields(data) };
  let decision = null;

  if (!live) {
    fields.status = 'DRAFT';
    if (body.submit === true) {
      requireVerified(profile);
      await assertSubmitLimits(profile);
      decision = moderationDecision(data);
      fields = { ...fields, ...submitFields(decision) };
    }
  } else {
    requireVerified(profile);
    decision = moderationDecision(data);
    fields.moderationFlags = decision.flags;
    fields.riskLevel = decision.riskLevel;
    if (!decision.autoApprove) {
      // Nội dung mới có dấu hiệu → tạm gỡ khỏi trang tìm việc, chờ admin
      Object.assign(fields, { status: 'PENDING', autoApproved: false, submittedAt: new Date() });
    } else if (job.status === 'PENDING') {
      Object.assign(fields, { status: 'PUBLISHED', autoApproved: true, publishedAt: job.publishedAt ?? new Date() });
    }
  }

  await jobRepository.updateJob(job.id, { fields, schedules: toScheduleRows(data), skills: data.skills });
  if (decision && !decision.autoApprove && job.status !== 'PENDING') await pendingNotice(profile, data.title, job.id);
  const saved = await jobRepository.findById(job.id);
  return { job: toDetail(saved, { forOwner: true }), message: resultMessage(saved.status) };
};

/** POST /employers/me/jobs/:id/submit — gửi đăng tin nháp đã lưu */
export const submitJob = async (userId, id) => {
  const { profile, job } = await loadOwnJob(userId, id);
  if (!['DRAFT', 'REJECTED'].includes(job.status)) {
    throw new ApiError(409, 'INVALID_STATUS', 'Chỉ gửi đăng được tin nháp hoặc tin bị từ chối đã sửa');
  }
  requireVerified(profile);
  const { data, errors } = normalizeJob(toInput(job), 'publish');
  if (Object.keys(errors).length) throw validationError(errors);
  await assertSubmitLimits(profile);

  const decision = moderationDecision(data);
  const fields = submitFields(decision);
  if (!(await jobRepository.transition(job.id, ['DRAFT', 'REJECTED'], fields))) {
    throw new ApiError(409, 'INVALID_STATUS', 'Trạng thái tin đã thay đổi, vui lòng tải lại');
  }
  if (!decision.autoApprove) await pendingNotice(profile, job.title, job.id);
  return { job: toDetail(await jobRepository.findById(job.id), { forOwner: true }), message: resultMessage(fields.status) };
};

const simpleTransition = async (userId, id, { from, data, error, requireVerifiedEmployer = false, check }) => {
  const { profile, job } = await loadOwnJob(userId, id);
  if (requireVerifiedEmployer) requireVerified(profile);
  if (check) check(job);
  if (!(await jobRepository.transition(job.id, from, data))) throw new ApiError(409, 'INVALID_STATUS', error);
  return toDetail(await jobRepository.findById(job.id), { forOwner: true });
};

/** POST /:id/pause — tạm dừng nhận hồ sơ */
export const pauseJob = (userId, id) =>
  simpleTransition(userId, id, { from: ['PUBLISHED'], data: { status: 'PAUSED' }, error: 'Chỉ tạm dừng được tin đang tuyển' });

/** POST /:id/resume — mở lại tin đang tạm dừng (còn hạn) */
export const resumeJob = (userId, id) =>
  simpleTransition(userId, id, {
    from: ['PAUSED'],
    data: { status: 'PUBLISHED' },
    error: 'Chỉ mở lại được tin đang tạm dừng',
    requireVerifiedEmployer: true,
    check: (job) => {
      if (job.deadline && job.deadline < new Date()) {
        throw new ApiError(409, 'JOB_EXPIRED', 'Tin đã quá hạn nộp hồ sơ. Hãy sửa hạn nộp trước khi mở lại.');
      }
    },
  });

/** POST /:id/close — đóng tin (dừng tuyển hẳn) */
export const closeJob = (userId, id) =>
  simpleTransition(userId, id, {
    from: ['PUBLISHED', 'PAUSED', 'PENDING'],
    data: { status: 'CLOSED', closedAt: new Date() },
    error: 'Tin này không đóng được',
  });

/** POST /:id/duplicate — tạo bản nháp mới từ tin có sẵn */
export const duplicateJob = async (userId, id) => {
  const { profile, job } = await loadOwnJob(userId, id);
  const input = { ...toInput(job), deadline: '' };
  const { data } = normalizeJob(input, 'draft');
  const title = `${data.title} (bản sao)`.slice(0, JOB_LIMITS.titleMax);
  const newId = await jobRepository.createJob({
    employerProfileId: profile.id,
    fields: { ...toFields({ ...data, title }), status: 'DRAFT' },
    schedules: toScheduleRows(data),
    skills: data.skills,
  });
  return toDetail(await jobRepository.findById(newId), { forOwner: true });
};

/** DELETE /:id — chỉ xoá được tin nháp / bị từ chối chưa có hồ sơ ứng tuyển */
export const deleteJob = async (userId, id) => {
  const { job } = await loadOwnJob(userId, id);
  if (!['DRAFT', 'REJECTED'].includes(job.status) || job._count.applications > 0) {
    throw new ApiError(409, 'JOB_NOT_DELETABLE', 'Chỉ xoá được tin nháp hoặc bị từ chối. Tin đã đăng hãy dùng "Đóng tin".');
  }
  await jobRepository.deleteJob(job.id);
};

// ==================================================================
// Công khai
// ==================================================================

const parseList = (value) =>
  String(value ?? '')
    .split(',')
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);

/** GET /jobs?q=&locationId=&industryId=&salaryType=&workArrangement=&days=1,6,7&sort=newest&page=1 */
export const listPublic = async (query) => {
  await jobRepository.closeExpired();
  const pageSize = Math.min(Math.max(Number(query.pageSize) || 12, 1), 50);
  const page = Math.max(Number(query.page) || 1, 1);
  const filters = {
    q: String(query.q ?? '').trim().slice(0, 100) || null,
    locationId: Number(query.locationId) || null,
    industryId: Number(query.industryId) || null,
    employerId: Number(query.employerId) || null,
    salaryType: SALARY_TYPES.includes(query.salaryType) ? query.salaryType.toUpperCase() : null,
    workArrangement: WORK_ARRANGEMENTS.includes(query.workArrangement) ? query.workArrangement.toUpperCase() : null,
    days: parseList(query.days).map((d) => DAYS[d - 1]),
    sort: ['newest', 'deadline', 'salary'].includes(query.sort) ? query.sort : 'newest',
  };
  const { items, total } = await jobRepository.listPublic(filters, { skip: (page - 1) * pageSize, take: pageSize });
  return { items: items.map(toCard), total, page, pageSize };
};

/** GET /jobs/:slugId — "phuc-vu-quan-ca-phe-12" hoặc "12" */
export const getPublic = async (slugId) => {
  const id = Number(String(slugId).split('-').pop());
  if (!Number.isInteger(id)) throw new ApiError(404, 'JOB_NOT_FOUND', 'Tin tuyển dụng không tồn tại');
  const job = await jobRepository.findPublicById(id);
  if (!job) throw new ApiError(404, 'JOB_NOT_FOUND', 'Tin tuyển dụng không tồn tại hoặc đã bị gỡ');
  if (job.status === 'PUBLISHED') await jobRepository.incrementView(job.id);
  return toDetail(job);
};

// ==================================================================
// Admin kiểm duyệt
// ==================================================================

/** GET /admin/jobs?status=pending_review&q=&page= */
export const listForAdmin = async (query) => {
  await jobRepository.closeExpired();
  const pageSize = Math.min(Math.max(Number(query.pageSize) || 10, 1), 50);
  const page = Math.max(Number(query.page) || 1, 1);
  const status = query.status === 'all' ? null : (API_TO_STATUS[query.status] ?? 'PENDING');
  const { items, total } = await jobRepository.listForAdmin(
    { status, q: String(query.q ?? '').trim() || null },
    { skip: (page - 1) * pageSize, take: pageSize },
  );
  return {
    items: items.map((job) => ({ ...toCard(job), riskLevel: lower(job.riskLevel), flagCount: job.moderationFlags?.length ?? 0, submittedAt: job.submittedAt })),
    total,
    page,
    pageSize,
  };
};

const loadForAdmin = async (id) => {
  const job = await jobRepository.findById(Number(id));
  if (!job || job.status === 'DRAFT') throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
  return job;
};

/** GET /admin/jobs/:id */
export const getForAdmin = async (id) => toDetail(await loadForAdmin(id), { forAdmin: true });

const adminTransition = async (adminId, id, { from, data, error, notice }) => {
  const job = await loadForAdmin(id);
  const ok = await jobRepository.transition(job.id, from, { ...data, reviewedById: adminId, reviewedAt: new Date() });
  if (!ok) throw new ApiError(409, 'INVALID_STATUS', error);
  await jobRepository.notifyUser(job.employerProfile.userId, { ...notice(job), link: `/ntd/tin-tuyen-dung/${job.id}` });
  return toDetail(await jobRepository.findById(job.id), { forAdmin: true });
};

/** POST /admin/jobs/:id/approve */
export const approve = (adminId, id) =>
  adminTransition(adminId, id, {
    from: ['PENDING'],
    data: { status: 'PUBLISHED', publishedAt: new Date(), rejectionReason: null },
    error: 'Chỉ duyệt được tin đang chờ duyệt',
    notice: (job) => ({ title: 'Tin tuyển dụng đã được duyệt', content: `"${job.title}" đã hiển thị trên trang tìm việc.` }),
  });

/** POST /admin/jobs/:id/reject { reason } */
export const reject = (adminId, id, reason) =>
  adminTransition(adminId, id, {
    from: ['PENDING'],
    data: { status: 'REJECTED', rejectionReason: reason.trim() },
    error: 'Chỉ từ chối được tin đang chờ duyệt',
    notice: (job) => ({ title: 'Tin tuyển dụng bị từ chối', content: `"${job.title}": ${reason.trim()}` }),
  });

/** POST /admin/jobs/:id/hide { reason } — gỡ tin vi phạm đang hiển thị */
export const hide = (adminId, id, reason) =>
  adminTransition(adminId, id, {
    from: ['PUBLISHED', 'PAUSED'],
    data: { status: 'HIDDEN', rejectionReason: reason.trim() },
    error: 'Chỉ ẩn được tin đang tuyển hoặc tạm dừng',
    notice: (job) => ({ title: 'Tin tuyển dụng bị ẩn do vi phạm', content: `"${job.title}": ${reason.trim()}` }),
  });

/** POST /admin/jobs/:id/restore — khôi phục tin bị ẩn */
export const restore = (adminId, id) =>
  adminTransition(adminId, id, {
    from: ['HIDDEN'],
    data: { status: 'PUBLISHED', rejectionReason: null },
    error: 'Chỉ khôi phục được tin đang bị ẩn',
    notice: (job) => ({ title: 'Tin tuyển dụng đã được khôi phục', content: `"${job.title}" hiển thị lại trên trang tìm việc.` }),
  });
