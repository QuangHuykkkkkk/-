import { Prisma } from '@prisma/client';
import prisma from '../../config/prisma.js';
import { JOB_CARD_INCLUDE } from './job.presenter.js';

/**
 * Truy vấn tin tuyển dụng: NTD, Admin kiểm duyệt, trang công khai.
 */

/** Giá trị NULL cho cột JSON (Prisma không nhận null trực tiếp) */
export const JSON_NULL = Prisma.DbNull;

/** Hành động của Admin (dùng để lấy "lần kiểm duyệt gần nhất") */
export const ADMIN_ACTIONS = ['approve', 'request_changes', 'reject', 'hide', 'unhide'];

export const jobInclude = {
  skills: { include: { skill: { select: { id: true, name: true } } }, orderBy: { skillId: 'asc' } },
  schedules: true,
  revisions: { where: { status: 'PENDING' }, orderBy: { submittedAt: 'desc' }, take: 1 },
  moderationLogs: { where: { action: { in: ADMIN_ACTIONS } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
};

const employerInclude = {
  employerProfile: { include: { logoFile: true } },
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

export const findSkills = (ids) => prisma.skill.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });

export const findUserName = (id) => prisma.user.findUnique({ where: { id }, select: { fullName: true, email: true } });

// ---------------- Ghi (dùng trong transaction) ----------------

export const createJob = (data) => prisma.jobPost.create({ data, include: { ...jobInclude, ...employerInclude } });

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
export const replaceSkillsAndSchedules = async (tx, jobPostId, { skills, schedules }) => {
  await tx.jobPostSkill.deleteMany({ where: { jobPostId } });
  await tx.jobPostSchedule.deleteMany({ where: { jobPostId } });
  if (skills.length) await tx.jobPostSkill.createMany({ data: skills.map((s) => ({ ...s, jobPostId })) });
  if (schedules.length) await tx.jobPostSchedule.createMany({ data: schedules.map((s) => ({ ...s, jobPostId })) });
};

export const createRevision = (tx, data) => tx.jobPostRevision.create({ data });

/** Chỉ cập nhật khi bản còn PENDING. @returns số bản ghi đã cập nhật */
export const settleRevision = async (tx, id, data) => (await tx.jobPostRevision.updateMany({ where: { id, status: 'PENDING' }, data })).count;

export const updateRevisionData = (tx, id, data) => tx.jobPostRevision.update({ where: { id }, data: { data } });

export const addLog = (tx, data) => tx.jobModerationLog.create({ data });

export const notify = (tx, data) => tx.notification.create({ data });

export const deleteJob = (id) => prisma.jobPost.delete({ where: { id } });

// ---------------- Admin kiểm duyệt ----------------

const queueJobInclude = { ...employerInclude, schedules: true, skills: jobInclude.skills };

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
  const [direct, viaJobs] = await Promise.all([
    prisma.report.groupBy({ by: ['employerProfileId'], where: { employerProfileId: { in: employerIds } }, _count: { _all: true } }),
    prisma.report.findMany({
      where: { jobPost: { employerProfileId: { in: employerIds } } },
      select: { jobPost: { select: { employerProfileId: true } } },
    }),
  ]);
  const counts = new Map(direct.map((r) => [r.employerProfileId, r._count._all]));
  viaJobs.forEach((r) => {
    const id = r.jobPost.employerProfileId;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  });
  return counts;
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
      skills: jobInclude.skills,
      schedules: true,
      employerProfile: { include: { logoFile: true, user: { select: { status: true } } } },
    },
  });

export const incrementViews = (id) => prisma.jobPost.update({ where: { id }, data: { viewCount: { increment: 1 } } });

export const findPublicEmployer = (id) =>
  prisma.employerProfile.findUnique({ where: { id }, include: { logoFile: true, user: { select: { status: true } } } });

export const findVerifiedEmployers = (where, take) =>
  prisma.employerProfile.findMany({
    where,
    orderBy: { verifiedAt: 'desc' },
    take,
    include: { logoFile: true },
  });

export const countEmployers = (where) => prisma.employerProfile.count({ where });
