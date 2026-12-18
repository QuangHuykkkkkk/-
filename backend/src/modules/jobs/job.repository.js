import { Prisma } from '@prisma/client';
import prisma from '../../config/prisma.js';
import { statusChange, writeAudit } from '../../services/audit.js';
import { JOB_CARD_INCLUDE } from './job.presenter.js';

/**
 * Truy vấn tin tuyển dụng: NTD, Admin kiểm duyệt, trang công khai.
 */

/** Giá trị NULL cho cột JSON (Prisma không nhận null trực tiếp) */
export const JSON_NULL = Prisma.DbNull;

/** Hành động của Admin (dùng để lấy "lần kiểm duyệt gần nhất") */
export const ADMIN_ACTIONS = ['approve', 'request_changes', 'reject', 'hide', 'unhide', 'lock_hide', 'unlock_resubmit'];

export const jobInclude = {
  jobTypes: { select: { jobTypeId: true }, orderBy: { jobTypeId: 'asc' } },
  skills: { include: { skill: { select: { id: true, name: true } } }, orderBy: { skillId: 'asc' } },
  schedules: true,
  revisions: { where: { status: 'PENDING' }, orderBy: { submittedAt: 'desc' }, take: 1 },
  moderationLogs: { where: { action: { in: ADMIN_ACTIONS } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
};

const employerInclude = {
  employerProfile: { include: { logoFile: true, user: { select: { status: true } } } },
};

export const transaction = (fn) => prisma.$transaction(fn);

// ---------------- Đọc ----------------

export const findJob = (id, employerProfileId) =>
  prisma.jobPost.findFirst({
    where: { id, ...(employerProfileId && { employerProfileId }) },
    include: { ...jobInclude, ...employerInclude },
  });

/** Mọi tin của NTD (không kèm kỹ năng / khung giờ) — lọc, sắp xếp ở service */
export const listEmployerJobs = (employerProfileId) =>
  prisma.jobPost.findMany({
    where: { employerProfileId },
    include: { revisions: jobInclude.revisions, moderationLogs: jobInclude.moderationLogs },
  });

/** Số đơn theo tin: jobPostId → { total, fresh }; fresh = đơn mới nộp NTD chưa mở (cùng cách đếm với trang Tổng quan) */
export const applicationCounts = async (jobIds) => {
  const where = { jobPostId: { in: jobIds } };
  const [totals, fresh] = await Promise.all([
    prisma.application.groupBy({ by: ['jobPostId'], where, _count: { _all: true } }),
    prisma.application.groupBy({ by: ['jobPostId'], where: { ...where, status: 'SUBMITTED', employerSeenAt: null }, _count: { _all: true } }),
  ]);
  const freshByJob = new Map(fresh.map((r) => [r.jobPostId, r._count._all]));
  return new Map(totals.map((r) => [r.jobPostId, { total: r._count._all, fresh: freshByJob.get(r.jobPostId) ?? 0 }]));
};

export const findSkills = (ids) => prisma.skill.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });

export const findUserName = (id) => prisma.user.findUnique({ where: { id }, select: { fullName: true, email: true } });

// ---------------- Ghi (dùng trong transaction) ----------------

export const createJob = (data) =>
  prisma.$transaction(async (tx) => {
    const job = await tx.jobPost.create({ data, include: { ...jobInclude, ...employerInclude } });
    await auditJob(tx, job.id, 'job_post.created');
    return job;
  });

/**
 * Cập nhật tin + tăng version. expectedVersion = null → không kiểm tra version.
 * @returns {Promise<number>} số bản ghi đã cập nhật (0 = xung đột version)
 */
export const bumpJob = async (tx, id, expectedVersion, data) => {
  const result = await tx.jobPost.updateMany({
    where: { id, ...(expectedVersion !== null && { version: expectedVersion }) },
    data: { ...data, version: { increment: 1 } },
  });
  return result.count;
};

/** Thay toàn bộ kỹ năng và khung giờ của tin */
export const replaceJobChildren = async (tx, jobPostId, { jobTypes, skills, schedules }) => {
  await tx.jobPostJobType.deleteMany({ where: { jobPostId } });
  await tx.jobPostSkill.deleteMany({ where: { jobPostId } });
  await tx.jobPostSchedule.deleteMany({ where: { jobPostId } });
  if (jobTypes.length) await tx.jobPostJobType.createMany({ data: jobTypes.map((t) => ({ ...t, jobPostId })) });
  if (skills.length) await tx.jobPostSkill.createMany({ data: skills.map((s) => ({ ...s, jobPostId })) });
  if (schedules.length) await tx.jobPostSchedule.createMany({ data: schedules.map((s) => ({ ...s, jobPostId })) });
};

export const createRevision = (tx, data) => tx.jobPostRevision.create({ data });

/** Chỉ cập nhật khi bản còn PENDING. @returns số bản ghi đã cập nhật */
export const settleRevision = async (tx, id, data) => (await tx.jobPostRevision.updateMany({ where: { id, status: 'PENDING' }, data })).count;

/** Cập nhật nội dung bản chờ duyệt chỉ khi bản đó vẫn đang chờ → số dòng đã cập nhật */
export const updatePendingRevisionData = async (tx, id, data) =>
  (await tx.jobPostRevision.updateMany({ where: { id, status: 'PENDING' }, data: { data } })).count;

const LOG_TO_AUDIT = {
  submit: 'job_post.submitted',
  submit_revision: 'job_post.revision_submitted',
  withdraw: 'job_post.revision_withdrawn',
  approve: 'job_post.approved',
  request_changes: 'job_post.changes_requested',
  reject: 'job_post.rejected',
  hide: 'job_post.hidden',
  unhide: 'job_post.unhidden',
  lock_hide: 'job_post.hidden_by_lock',
  unlock_resubmit: 'job_post.reopened_by_unlock',
};

/**
 * Ghi nhật ký hoạt động cho tin. Gọi SAU khi cập nhật tin (đọc trạng thái mới từ CSDL).
 * @param {{ from?: string, changes?: object[], metadata?: object }} options  from = trạng thái trước thao tác
 */
export const auditJob = async (tx, jobPostId, action, { from, changes = [], metadata, actor } = {}) => {
  const job = await tx.jobPost.findUnique({ where: { id: jobPostId }, select: { title: true, status: true } });
  await writeAudit(tx, {
    action,
    entity: { type: 'job_post', id: jobPostId, label: job?.title || `Tin #${jobPostId}` },
    changes: [from && job ? statusChange('job', from, job.status) : null, ...changes],
    metadata,
    actor,
  });
};

/** Lịch sử kiểm duyệt của tin + nhật ký hoạt động (cùng transaction) */
export const addLog = async (tx, data, audit = {}) => {
  const log = await tx.jobModerationLog.create({ data });
  await auditJob(tx, data.jobPostId, LOG_TO_AUDIT[data.action], {
    ...audit,
    metadata: { reason: data.reason, sections: data.sections?.length ? data.sections : null, ...audit.metadata },
  });
  return log;
};

export const notify = (tx, data) => tx.notification.create({ data });

export const deleteJob = (tx, id) => tx.jobPost.delete({ where: { id } });

// ---------------- Admin kiểm duyệt ----------------

const queueJobInclude = { ...employerInclude, schedules: true, jobTypes: jobInclude.jobTypes, skills: jobInclude.skills };

export const listPendingRevisions = (kind, { skip, take }) =>
  prisma.$transaction([
    prisma.jobPostRevision.findMany({
      where: { status: 'PENDING', kind },
      orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
      skip,
      take,
      include: { jobPost: { include: queueJobInclude } },
    }),
    prisma.jobPostRevision.count({ where: { status: 'PENDING', kind } }),
  ]);

export const listJobsWhere = (where, { skip, take }) =>
  prisma.$transaction([
    prisma.jobPost.findMany({
      where,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
      include: { ...queueJobInclude, revisions: jobInclude.revisions },
    }),
    prisma.jobPost.count({ where }),
  ]);

export const findModerationHistory = (jobPostId) =>
  prisma.jobModerationLog.findMany({ where: { jobPostId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });

/** Số báo cáo vi phạm liên quan tới từng NTD (báo cáo NTD + báo cáo tin của NTD) */
export const reportCountsByEmployer = async (employerIds) => {
  if (!employerIds.length) return new Map();
  // Báo cáo tin cũng lưu employer_profile_id (chủ của tin)
  const rows = await prisma.report.groupBy({
    by: ['employerProfileId'],
    where: { employerProfileId: { in: employerIds } },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.employerProfileId, r._count._all]));
};

/** Tiêu đề các tin của từng NTD (phát hiện tin trùng lặp) */
export const jobTitlesByEmployer = async (employerIds) => {
  if (!employerIds.length) return new Map();
  const rows = await prisma.jobPost.findMany({
    where: { employerProfileId: { in: employerIds }, status: { not: 'DRAFT' } },
    select: { id: true, title: true, employerProfileId: true },
  });
  const map = new Map();
  rows.forEach((r) => map.set(r.employerProfileId, [...(map.get(r.employerProfileId) ?? []), r]));
  return map;
};

export const employerJobSummary = async (employerProfileId) => {
  const [posted, rejectedOrHidden] = await Promise.all([
    prisma.jobPost.count({ where: { employerProfileId, publishedAt: { not: null } } }),
    prisma.jobPost.count({ where: { employerProfileId, status: { in: ['REJECTED', 'HIDDEN'] } } }),
  ]);
  return { posted, rejectedOrHidden };
};

// ---------------- Công khai ----------------

export const searchJobs = (where, { orderBy, skip, take }) =>
  prisma.$transaction([
    prisma.jobPost.findMany({ where, orderBy, skip, take, include: JOB_CARD_INCLUDE }),
    prisma.jobPost.count({ where }),
  ]);

export const countJobs = (where) => prisma.jobPost.count({ where });

/** Ứng viên cho sắp xếp "Phù hợp nhất": chỉ lấy tiêu đề để chấm điểm */
export const relevanceCandidates = (where, limit = 1000) =>
  prisma.jobPost.findMany({ where, select: { id: true, title: true, publishedAt: true }, orderBy: { publishedAt: 'desc' }, take: limit });

export const findJobCardsByIds = (ids) => prisma.jobPost.findMany({ where: { id: { in: ids } }, include: JOB_CARD_INCLUDE });

export const findJobCards = (where, { orderBy = [{ publishedAt: 'desc' }, { id: 'desc' }], take, skip } = {}) =>
  prisma.jobPost.findMany({ where, orderBy, take, skip, include: JOB_CARD_INCLUDE });

export const findPublicJob = (id) =>
  prisma.jobPost.findUnique({
    where: { id },
    include: {
      jobTypes: jobInclude.jobTypes,
      skills: jobInclude.skills,
      schedules: true,
      employerProfile: { include: { logoFile: true, user: { select: { status: true } } } },
    },
  });

export const incrementViews = (id) => prisma.jobPost.update({ where: { id }, data: { viewCount: { increment: 1 } } });

export const findPublicEmployer = (id) =>
  prisma.employerProfile.findUnique({
    where: { id },
    include: { logoFile: true, industries: { orderBy: { createdAt: 'asc' } }, user: { select: { status: true } } },
  });

export const findVerifiedEmployers = (where, { take, jobWhere }) =>
  prisma.employerProfile.findMany({
    where,
    orderBy: { verifiedAt: 'desc' },
    take,
    include: { logoFile: true, _count: { select: { jobPosts: { where: jobWhere } } } },
  });

export const countEmployers = (where) => prisma.employerProfile.count({ where });
