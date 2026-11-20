import prisma from '../../config/prisma.js';
import { STUDENT_CONFIG } from '../../config/students.js';
import { getCatalogLookup } from '../../services/catalogLookup.js';
import ApiError from '../../utils/ApiError.js';
import { daysUntil } from '../../utils/date.js';
import { applicationStatusToApi } from '../../utils/enums.js';
import { notFound, paginate, parsePaging, toIdList, validationError } from '../../utils/http.js';
import { idFromSlug, normalizeText } from '../../utils/text.js';
import { jobStateOf } from '../applications/application.presenter.js';
import { toJobCard } from '../jobs/job.presenter.js';
import { ensureStudentProfile } from './student.service.js';

/**
 * Việc đã lưu (Đợt 2 — Bước 4). Lưu / bỏ lưu là thao tác idempotent (gọi lại không lỗi).
 * jobState: open | closed | expired | hidden | paused
 */

const FILTERS = ['all', 'open', 'expiring', 'closed'];

const savedInclude = {
  jobPost: {
    include: {
      schedules: true,
      employerProfile: {
        select: { id: true, companyName: true, verifiedAt: true, verificationStatus: true, logoFile: true, user: { select: { status: true } } },
      },
    },
  },
};

const isExpiring = (row) => row.jobState === 'open' && row.daysLeft !== null && row.daysLeft <= STUDENT_CONFIG.expiringDays;

/** GET /student/saved-jobs/ids → [jobId] */
export const ids = async (user) => {
  const profile = await ensureStudentProfile(user.id);
  const rows = await prisma.savedJob.findMany({ where: { studentProfileId: profile.id }, select: { jobPostId: true }, orderBy: { createdAt: 'desc' } });
  return rows.map((r) => r.jobPostId);
};

/**
 * GET /student/saved-jobs?q=&filter=all|open|expiring|closed&sort=saved|deadline&page=&pageSize=
 * → { items: [{ savedAt, job, jobState, daysLeft, applied, applicationId, applicationStatus }], total, totalAll, expiringCount, closedCount, page, pageSize }
 * Tin bị ẩn chỉ trả tiêu đề + tên NTD (không mở chi tiết được).
 */
export const list = async (user, query) => {
  const profile = await ensureStudentProfile(user.id);
  const lookup = await getCatalogLookup();
  const [saved, active] = await Promise.all([
    prisma.savedJob.findMany({ where: { studentProfileId: profile.id }, include: savedInclude }),
    prisma.application.findMany({ where: { studentProfileId: profile.id, activeSlot: 1 }, select: { id: true, jobPostId: true, status: true } }),
  ]);
  const applied = new Map(active.map((a) => [a.jobPostId, a]));

  const rows = saved.map((s) => {
    const job = s.jobPost;
    const jobState = jobStateOf(job) ?? 'hidden';
    const card = toJobCard(job, lookup);
    const application = applied.get(job.id);
    return {
      savedAt: s.createdAt,
      jobState,
      daysLeft: jobState === 'open' ? daysUntil(card.deadline) : null,
      applied: Boolean(application),
      applicationId: application?.id ?? null,
      applicationStatus: application ? applicationStatusToApi(application.status) : null,
      job:
        jobState === 'hidden'
          ? { id: job.id, title: job.title, employerName: job.employerProfile.companyName, slug: null, hidden: true }
          : { ...card, applied: Boolean(application), saved: true },
      search: normalizeText(`${job.title} ${job.employerProfile.companyName}`),
    };
  });

  const filter = FILTERS.includes(query.filter) ? query.filter : 'all';
  const q = normalizeText(query.q ?? '').slice(0, 100);
  const sort = query.sort === 'deadline' ? 'deadline' : 'saved';

  const filtered = rows
    .filter((r) => {
      if (filter === 'open') return r.jobState === 'open';
      if (filter === 'expiring') return isExpiring(r);
      if (filter === 'closed') return r.jobState !== 'open';
      return true;
    })
    .filter((r) => !q || q.split(' ').every((w) => r.search.includes(w)))
    .sort((a, b) => {
      if (sort === 'deadline') {
        // Tin còn nhận hồ sơ, hạn gần nhất trước; tin đã đóng xuống cuối
        const da = a.daysLeft ?? Number.POSITIVE_INFINITY;
        const db = b.daysLeft ?? Number.POSITIVE_INFINITY;
        if (da !== db) return da - db;
      }
      return b.savedAt - a.savedAt;
    })
    .map(({ search, ...rest }) => rest);

  const paging = parsePaging(query, { defaultSize: 12, maxSize: 50 });
  return {
    ...paginate(filtered, paging),
    filter,
    sort,
    totalAll: rows.length,
    expiringCount: rows.filter(isExpiring).length,
    closedCount: rows.filter((r) => r.jobState !== 'open').length,
  };
};

/** PUT /student/saved-jobs/:jobId → 204. Tin phải đã từng công khai và không bị ẩn. */
export const save = async (user, jobIdParam) => {
  const profile = await ensureStudentProfile(user.id);
  const jobId = idFromSlug(jobIdParam);
  const job = jobId
    ? await prisma.jobPost.findUnique({ where: { id: jobId }, include: { employerProfile: { select: { user: { select: { status: true } } } } } })
    : null;
  const state = jobStateOf(job);
  if (!state || state === 'hidden') throw notFound('Không tìm thấy tin tuyển dụng');

  const exists = await prisma.savedJob.findUnique({ where: { studentProfileId_jobPostId: { studentProfileId: profile.id, jobPostId: jobId } } });
  if (exists) return;
  if ((await prisma.savedJob.count({ where: { studentProfileId: profile.id } })) >= STUDENT_CONFIG.maxSavedJobs) {
    throw new ApiError(422, 'MAX_SAVED', `Bạn chỉ lưu được tối đa ${STUDENT_CONFIG.maxSavedJobs} việc. Hãy bỏ lưu bớt tin đã đóng.`);
  }
  await prisma.savedJob.createMany({ data: [{ studentProfileId: profile.id, jobPostId: jobId }], skipDuplicates: true });
};

/** DELETE /student/saved-jobs/:jobId → 204 (không có cũng không lỗi) */
export const unsave = async (user, jobIdParam) => {
  const profile = await ensureStudentProfile(user.id);
  const jobId = idFromSlug(jobIdParam);
  if (jobId) await prisma.savedJob.deleteMany({ where: { studentProfileId: profile.id, jobPostId: jobId } });
};

/**
 * POST /student/saved-jobs/bulk-delete { jobIds: [] } | { filter: 'closed' } → { removed }
 * filter = closed: bỏ lưu mọi tin đã đóng / hết hạn / bị ẩn / tạm dừng.
 */
export const bulkDelete = async (user, body) => {
  const profile = await ensureStudentProfile(user.id);
  let jobIds;
  if (body.filter === 'closed') {
    const saved = await prisma.savedJob.findMany({
      where: { studentProfileId: profile.id },
      include: { jobPost: { select: { id: true, status: true, publishedAt: true, applicationDeadline: true, employerProfile: { select: { user: { select: { status: true } } } } } } },
    });
    jobIds = saved.filter((s) => jobStateOf(s.jobPost) !== 'open').map((s) => s.jobPostId);
  } else {
    jobIds = toIdList(body.jobIds ?? []);
    if (!jobIds.length) throw validationError({ jobIds: 'Chọn ít nhất một tin' });
    if (jobIds.length > STUDENT_CONFIG.maxSavedJobs) throw validationError({ jobIds: 'Quá nhiều tin' });
  }
  if (!jobIds.length) return { removed: 0, jobIds: [] };
  const { count } = await prisma.savedJob.deleteMany({ where: { studentProfileId: profile.id, jobPostId: { in: jobIds } } });
  return { removed: count, jobIds };
};
