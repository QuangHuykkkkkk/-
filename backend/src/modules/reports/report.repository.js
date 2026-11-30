import prisma from '../../config/prisma.js';
import { REPORT_CONFIG } from '../../config/reports.js';

/**
 * Truy vấn báo cáo vi phạm (Đợt 4 — Bước 1).
 */

export const transaction = (fn, options) => prisma.$transaction(fn, options);
export { prisma as db };

const userSelect = { id: true, fullName: true, email: true, role: { select: { code: true } }, employerProfile: { select: { companyName: true } } };

// ---------------- Người báo cáo ----------------

export const findReason = (id) => prisma.reportReasonType.findFirst({ where: { id, isActive: true } });

export const findReportableJob = (id) =>
  prisma.jobPost.findFirst({
    where: { id, publishedAt: { not: null } },
    select: { id: true, title: true, employerProfile: { select: { id: true, userId: true, companyName: true } } },
  });

export const findReportableEmployer = (id) =>
  prisma.employerProfile.findUnique({ where: { id }, select: { id: true, userId: true, companyName: true } });

export const findByOpenKey = (openKey) => prisma.report.findUnique({ where: { openKey }, select: { id: true } });

export const countSince = (reporterId, since) => prisma.report.count({ where: { reporterId, createdAt: { gte: since } } });

export const listMine = (reporterId, { skip, take }) =>
  prisma.$transaction([
    prisma.report.findMany({
      where: { reporterId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
      include: {
        reasonType: { select: { name: true } },
        jobPost: { select: { id: true, title: true, status: true } },
        employerProfile: { select: { id: true, companyName: true, user: { select: { status: true } } } },
      },
    }),
    prisma.report.count({ where: { reporterId } }),
  ]);

// ---------------- Admin ----------------

const LIST_INCLUDE = {
  reasonType: { select: { id: true, name: true } },
  handledBy: { select: userSelect },
  jobPost: { select: { id: true, title: true } },
  employerProfile: { select: { id: true, companyName: true } },
};

export const listQueue = (where, orderBy) =>
  prisma.report.findMany({ where, orderBy, include: LIST_INCLUDE, take: REPORT_CONFIG.maxQueue });

export const OPEN_STATUSES = ['PENDING', 'REVIEWING'];

export const countByTab = async (adminId) => {
  const [pending, reviewingMine, reviewingAll, resolved] = await prisma.$transaction([
    prisma.report.count({ where: { status: 'PENDING' } }),
    prisma.report.count({ where: { status: 'REVIEWING', handledById: adminId } }),
    prisma.report.count({ where: { status: 'REVIEWING' } }),
    prisma.report.count({ where: { status: { in: ['RESOLVED', 'REJECTED'] } } }),
  ]);
  return { pending, reviewingMine, reviewingAll, resolved };
};

/** Các báo cáo đang mở (để đếm "+n báo cáo khác" cùng đối tượng) */
export const openTargets = () =>
  prisma.report.findMany({
    where: { status: { in: OPEN_STATUSES } },
    select: { id: true, targetType: true, jobPostId: true, employerProfileId: true },
  });

export const findReport = (id, db = prisma) =>
  db.report.findUnique({
    where: { id },
    include: {
      ...LIST_INCLUDE,
      reporter: { select: userSelect },
      evidences: { include: { file: true }, orderBy: { fileId: 'asc' } },
      actions: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      employerProfile: {
        include: { logoFile: true, user: { include: { role: { select: { code: true } } } } },
      },
    },
  });

/** Điều kiện "cùng đối tượng" */
export const sameTargetWhere = (report) =>
  report.targetType === 'JOB_POST'
    ? { targetType: 'JOB_POST', jobPostId: report.jobPostId }
    : { targetType: 'EMPLOYER', employerProfileId: report.employerProfileId };

const hasTarget = (report) => Boolean(report.targetType === 'JOB_POST' ? report.jobPostId : report.employerProfileId);

export const findRelated = (report) =>
  hasTarget(report)
    ? prisma.report.findMany({
        where: { ...sameTargetWhere(report), id: { not: report.id } },
        orderBy: [{ createdAt: 'desc' }],
        include: { reasonType: { select: { name: true } }, reporter: { select: userSelect }, handledBy: { select: userSelect } },
        take: 50,
      })
    : Promise.resolve([]);

export const findReporterOthers = (report) =>
  prisma.$transaction([
    prisma.report.findMany({
      where: { reporterId: report.reporterId, id: { not: report.id } },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: { reasonType: { select: { name: true } } },
    }),
    prisma.report.count({ where: { reporterId: report.reporterId, id: { not: report.id } } }),
  ]);

export const findPastByEmployer = (employerProfileId, excludeId) =>
  prisma.$transaction([
    prisma.report.findMany({
      where: { employerProfileId, id: { not: excludeId }, status: { in: ['RESOLVED', 'REJECTED'] } },
      orderBy: { handledAt: 'desc' },
      take: 10,
      include: { reasonType: { select: { name: true } } },
    }),
    prisma.report.count({ where: { employerProfileId, id: { not: excludeId } } }),
  ]);

export const findUserSummary = (id, db = prisma) => db.user.findUnique({ where: { id }, select: userSelect });
