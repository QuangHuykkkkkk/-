import { notifyUser } from '../../services/notify.js';
import ApiError from '../../utils/ApiError.js';
import { parsePage, searchText } from '../../utils/pagination.js';
import * as applicationRepository from './application.repository.js';

/**
 * Hồ sơ ứng tuyển.
 *
 * Trạng thái (CSDL → API):
 *   SUBMITTED applied · REVIEWING reviewing · SHORTLISTED shortlisted · INTERVIEWING interviewing ·
 *   OFFERED offered · HIRED hired · REJECTED rejected (offer_declined nếu do ứng viên từ chối đề nghị) · WITHDRAWN withdrawn
 *
 * Luồng: applied → reviewing (NTD mở hồ sơ) → shortlisted → interviewing (hẹn phỏng vấn) → offered (gửi đề nghị)
 *        → hired (ứng viên nhận). NTD từ chối được ở mọi bước còn hoạt động; ứng viên rút đơn được trước khi nhận việc.
 */

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const MAX_PER_DAY = 20;

export const STATUS_TO_API = {
  SUBMITTED: 'applied',
  REVIEWING: 'reviewing',
  SHORTLISTED: 'shortlisted',
  INTERVIEWING: 'interviewing',
  OFFERED: 'offered',
  HIRED: 'hired',
  REJECTED: 'rejected',
  WITHDRAWN: 'withdrawn',
};
const API_TO_STATUS = Object.fromEntries(Object.entries(STATUS_TO_API).map(([k, v]) => [v, k]));
export const STATUS_LABEL = {
  SUBMITTED: 'Đã ứng tuyển',
  REVIEWING: 'Đang xem xét',
  SHORTLISTED: 'Vào danh sách ngắn',
  INTERVIEWING: 'Mời phỏng vấn',
  OFFERED: 'Đã gửi đề nghị',
  HIRED: 'Đã tuyển',
  REJECTED: 'Không phù hợp',
  WITHDRAWN: 'Đã rút hồ sơ',
};

const lower = (value) => value?.toLowerCase() ?? null;
const num = (decimal) => (decimal === null || decimal === undefined ? null : Number(decimal));
const slots = (rows) => rows.map((r) => ({ dayOfWeek: DAYS.indexOf(r.dayOfWeek) + 1, start: r.startTime, end: r.endTime }));

/** Trạng thái hiển thị — tách "ứng viên từ chối đề nghị" khỏi "NTD từ chối" */
export const apiStatus = (application) => {
  if (application.status === 'REJECTED' && application.offers?.[0]?.status === 'DECLINED') return 'offer_declined';
  return STATUS_TO_API[application.status];
};

export const toInterview = (interview) =>
  interview && {
    id: interview.id,
    applicationId: interview.applicationId,
    scheduledAt: interview.scheduledAt,
    durationMinutes: interview.durationMinutes,
    mode: lower(interview.mode),
    location: interview.location,
    meetingUrl: interview.meetingUrl,
    note: interview.note,
    status: lower(interview.status),
    confirmedAt: interview.confirmedAt,
    rescheduleRequests: (interview.rescheduleRequests ?? []).map((r) => ({
      id: r.id,
      proposedAt: r.proposedAt,
      reason: r.reason,
      status: lower(r.status),
      responseNote: r.responseNote,
      respondedAt: r.respondedAt,
      createdAt: r.createdAt,
    })),
  };

export const toOffer = (offer) =>
  offer && {
    id: offer.id,
    applicationId: offer.applicationId,
    startDate: offer.startDate,
    salaryType: lower(offer.salaryType),
    offeredSalary: num(offer.offeredSalary),
    workSchedule: offer.workSchedule,
    message: offer.message,
    expiresAt: offer.expiresAt,
    status: lower(offer.status),
    responseNote: offer.responseNote,
    respondedAt: offer.respondedAt,
    createdAt: offer.createdAt,
  };

const candidateOf = (studentProfile) => ({
  userId: studentProfile.user.id,
  studentProfileId: studentProfile.id,
  name: studentProfile.user.fullName || studentProfile.user.email,
  email: studentProfile.user.email,
  phone: studentProfile.user.phone,
  school: studentProfile.school ?? null,
  major: studentProfile.major ?? null,
  yearOfStudy: studentProfile.yearOfStudy ?? null,
});

/** Hồ sơ đầy đủ cho nhà tuyển dụng */
const toEmployerDetail = (app) => {
  const sp = app.studentProfile;
  const job = app.jobPost;
  const jobSkillIds = new Set(job.skills.map((s) => s.skillId));
  return {
    id: app.id,
    status: apiStatus(app),
    appliedAt: app.appliedAt,
    updatedAt: app.updatedAt,
    coverLetter: app.coverLetter,
    job: {
      id: job.id,
      title: job.title,
      status: lower(job.status),
      vacancies: job.vacancies,
      salaryType: lower(job.salaryType),
      salaryMin: num(job.salaryMin),
      salaryMax: num(job.salaryMax),
      isScheduleFlexible: job.isScheduleFlexible,
      schedules: slots(job.schedules),
      skills: job.skills.map((s) => ({ skillId: s.skillId, name: s.skill.name, isRequired: s.isRequired })),
    },
    candidate: {
      ...candidateOf(sp),
      dateOfBirth: sp.dateOfBirth,
      gender: lower(sp.gender),
      bio: sp.bio,
      cvUrl: sp.cvUrl,
      skills: sp.skills.map((s) => ({ skillId: s.skillId, name: s.skill.name, level: lower(s.level), matchesJob: jobSkillIds.has(s.skillId) })),
      availability: slots(sp.availabilities),
      preferredAreas: sp.preferredAreas.map((a) => a.location.name),
    },
    history: app.histories.map((h) => ({
      id: h.id,
      from: h.fromStatus ? STATUS_TO_API[h.fromStatus] : null,
      to: STATUS_TO_API[h.toStatus],
      note: h.note,
      by: h.changedBy ? { name: h.changedBy.fullName || h.changedBy.email, role: lower(h.changedBy.role.code) } : null,
      at: h.createdAt,
    })),
    interviews: app.interviews.map(toInterview),
    offers: app.offers.map(toOffer),
  };
};

const toEmployerItem = (app) => ({
  id: app.id,
  status: apiStatus(app),
  appliedAt: app.appliedAt,
  updatedAt: app.updatedAt,
  job: { id: app.jobPost.id, title: app.jobPost.title, status: lower(app.jobPost.status) },
  candidate: candidateOf(app.studentProfile),
  nextInterview: toInterview(app.interviews[0]) ?? null,
  latestOffer: toOffer(app.offers[0]) ?? null,
});

// ==================================================================
// Dùng chung cho module phỏng vấn / đề nghị
// ==================================================================

export const requireEmployerProfile = async (userId) => {
  const profile = await applicationRepository.findEmployerProfile(userId);
  if (!profile) throw new ApiError(409, 'PROFILE_REQUIRED', 'Vui lòng hoàn thiện hồ sơ đơn vị');
  return profile;
};

/** Hồ sơ ứng tuyển thuộc tin của nhà tuyển dụng này */
export const loadEmployerApplication = async (userId, id) => {
  const profile = await requireEmployerProfile(userId);
  const app = await applicationRepository.findById(Number(id));
  if (!app || app.jobPost.employerProfileId !== profile.id) throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ ứng tuyển');
  return { profile, app };
};

/** Hồ sơ ứng tuyển của sinh viên này */
export const loadStudentApplication = async (userId, id) => {
  const profile = await applicationRepository.findStudentProfile(userId);
  const app = profile && (await applicationRepository.findById(Number(id)));
  if (!app || app.studentProfileId !== profile.id) throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ ứng tuyển');
  return { profile, app };
};

export const reloadForEmployer = async (id) => toEmployerDetail(await applicationRepository.findById(id));

// ==================================================================
// Sinh viên
// ==================================================================

const clean = (value) => (typeof value === 'string' ? value.trim() : '');

/** POST /jobs/:id/apply */
export const apply = async (userId, jobId, body) => {
  const profile = await applicationRepository.findStudentProfile(userId);
  if (!profile) throw new ApiError(403, 'FORBIDDEN', 'Chỉ tài khoản sinh viên mới ứng tuyển được');

  const job = await applicationRepository.findJobForApply(Number(jobId));
  const open =
    job &&
    job.status === 'PUBLISHED' &&
    (!job.deadline || job.deadline > new Date()) &&
    job.employerProfile.verificationStatus === 'VERIFIED' &&
    job.employerProfile.user.status === 'ACTIVE';
  if (!open) throw new ApiError(409, 'JOB_NOT_OPEN', 'Tin này hiện không nhận hồ sơ');

  const existing = await applicationRepository.findApplication(job.id, profile.id);
  if (existing && existing.status !== 'WITHDRAWN') {
    throw new ApiError(409, 'ALREADY_APPLIED', 'Bạn đã ứng tuyển tin này');
  }
  if ((await applicationRepository.countAppliedSince(profile.id, new Date(Date.now() - 24 * 3600 * 1000))) >= MAX_PER_DAY) {
    throw new ApiError(429, 'TOO_MANY_APPLICATIONS', `Tối đa ${MAX_PER_DAY} lần ứng tuyển mỗi ngày`);
  }

  const year = body.yearOfStudy === undefined || body.yearOfStudy === null || body.yearOfStudy === '' ? undefined : Number(body.yearOfStudy);
  let id;
  try {
    id = await applicationRepository.apply({
      existingId: existing?.id,
      jobPostId: job.id,
      profile,
      userData: { fullName: clean(body.fullName), phone: clean(body.phone).replace(/[\s.]/g, '') },
      profileData: {
        ...(clean(body.school) && { school: clean(body.school) }),
        ...(clean(body.major) && { major: clean(body.major) }),
        ...(year !== undefined && { yearOfStudy: year }),
      },
      coverLetter: clean(body.coverLetter) || null,
    });
  } catch (error) {
    if (error.code === 'P2002') {
      throw new ApiError(409, 'PHONE_TAKEN', 'Số điện thoại đã được tài khoản khác sử dụng', {}, { phone: 'Số điện thoại đã được tài khoản khác sử dụng' });
    }
    throw error;
  }

  await notifyUser(job.employerProfile.userId, 'NEW_APPLICATION', {
    title: 'Có hồ sơ ứng tuyển mới',
    content: `${clean(body.fullName)} vừa ứng tuyển "${job.title}".`,
    link: `/ntd/ung-vien/${id}`,
  });
  return { id, status: 'applied' };
};

/** GET /applications/mine */
export const listMine = async (userId) => {
  await applicationRepository.expireOffers();
  const profile = await applicationRepository.findStudentProfile(userId);
  if (!profile) return [];
  const rows = await applicationRepository.listForStudent(profile.id);
  return rows.map((app) => ({
    id: app.id,
    status: apiStatus(app),
    appliedAt: app.appliedAt,
    updatedAt: app.updatedAt,
    coverLetter: app.coverLetter,
    job: {
      id: app.jobPost.id,
      title: app.jobPost.title,
      status: lower(app.jobPost.status),
      deadline: app.jobPost.deadline,
      salaryType: lower(app.jobPost.salaryType),
      salaryMin: num(app.jobPost.salaryMin),
      salaryMax: num(app.jobPost.salaryMax),
      province: app.jobPost.location?.name ?? null,
      employerName: app.jobPost.employerProfile.companyName,
    },
    interviews: app.interviews.map(toInterview),
    offers: app.offers.map(toOffer),
  }));
};

/** POST /applications/:id/withdraw { reason? } */
export const withdraw = async (userId, id, reason) => {
  const { app } = await loadStudentApplication(userId, id);
  const ok = await applicationRepository.changeStatus({
    id: app.id,
    from: applicationRepository.ACTIVE_STATUSES,
    to: 'WITHDRAWN',
    actorId: userId,
    note: clean(reason) || null,
  });
  if (!ok) throw new ApiError(409, 'INVALID_STATUS', 'Hồ sơ này không rút được nữa');
  await applicationRepository.cancelOpenItems(app.id);
  await notifyUser(app.jobPost.employerProfile.userId, 'APPLICATION_STATUS_CHANGED', {
    title: 'Ứng viên rút hồ sơ',
    content: `${app.studentProfile.user.fullName || app.studentProfile.user.email} đã rút hồ sơ ứng tuyển "${app.jobPost.title}".`,
    link: `/ntd/ung-vien/${app.id}`,
  });
  return { id: app.id, status: 'withdrawn' };
};

// ==================================================================
// Nhà tuyển dụng
// ==================================================================

/** GET /employers/me/applications?status=&jobId=&q=&page= */
export const listForEmployer = async (userId, query) => {
  const profile = await requireEmployerProfile(userId);
  await applicationRepository.expireOffers();
  const paging = parsePage(query, { defaultSize: 15 });
  const filters = {
    status: API_TO_STATUS[query.status] ?? null,
    jobPostId: Number(query.jobId) || null,
    q: searchText(query.q),
  };
  const [{ items, total, counts }, jobs] = await Promise.all([
    applicationRepository.listForEmployer(profile.id, filters, paging),
    applicationRepository.listEmployerJobs(profile.id),
  ]);
  return {
    items: items.map(toEmployerItem),
    total,
    page: paging.page,
    pageSize: paging.pageSize,
    counts: Object.fromEntries(Object.entries(STATUS_TO_API).map(([db, api]) => [api, counts[db] ?? 0])),
    jobs: jobs.map((j) => ({ id: j.id, title: j.title, status: lower(j.status), applications: j._count.applications })),
  };
};

/** GET /employers/me/applications/:id — mở hồ sơ mới lần đầu → tự chuyển "Đang xem xét" */
export const getForEmployer = async (userId, id) => {
  await applicationRepository.expireOffers();
  const { app } = await loadEmployerApplication(userId, id);
  if (app.status === 'SUBMITTED') {
    await applicationRepository.changeStatus({ id: app.id, from: ['SUBMITTED'], to: 'REVIEWING', actorId: userId });
    await notifyUser(app.studentProfile.user.id, 'APPLICATION_STATUS_CHANGED', {
      title: 'Hồ sơ của bạn đang được xem xét',
      content: `Nhà tuyển dụng đã xem hồ sơ ứng tuyển "${app.jobPost.title}".`,
      link: '/sinh-vien/don-ung-tuyen',
    });
    return reloadForEmployer(app.id);
  }
  return toEmployerDetail(app);
};

/** Chuyển trạng thái do NTD chọn: reviewing (bỏ khỏi danh sách ngắn) | shortlisted | rejected */
const TRANSITIONS = {
  reviewing: { to: 'REVIEWING', from: ['SHORTLISTED'] },
  shortlisted: { to: 'SHORTLISTED', from: ['SUBMITTED', 'REVIEWING', 'INTERVIEWING'] },
  rejected: { to: 'REJECTED', from: ['SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED'] },
};

/** POST /employers/me/applications/:id/status { status, note } */
export const updateStatus = async (userId, id, { status, note }) => {
  const { app } = await loadEmployerApplication(userId, id);
  const rule = TRANSITIONS[status];
  const text = clean(note) || null;
  const ok = await applicationRepository.changeStatus({ id: app.id, from: rule.from, to: rule.to, actorId: userId, note: text });
  if (!ok) throw new ApiError(409, 'INVALID_STATUS', `Không thể chuyển hồ sơ đang "${STATUS_LABEL[app.status]}" sang trạng thái này`);

  if (rule.to === 'REJECTED') {
    // Huỷ lịch phỏng vấn / đề nghị còn hiệu lực
    await applicationRepository.cancelOpenItems(app.id);
    await notifyUser(app.studentProfile.user.id, 'APPLICATION_STATUS_CHANGED', {
      title: 'Kết quả ứng tuyển',
      content: `Rất tiếc, hồ sơ ứng tuyển "${app.jobPost.title}" chưa phù hợp. ${text ?? ''}`.trim(),
      link: '/sinh-vien/don-ung-tuyen',
    });
  } else if (rule.to === 'SHORTLISTED') {
    await notifyUser(app.studentProfile.user.id, 'APPLICATION_STATUS_CHANGED', {
      title: 'Hồ sơ của bạn được quan tâm',
      content: `Hồ sơ ứng tuyển "${app.jobPost.title}" đã vào danh sách ngắn của nhà tuyển dụng.`,
      link: '/sinh-vien/don-ung-tuyen',
    });
  }
  return reloadForEmployer(app.id);
};
