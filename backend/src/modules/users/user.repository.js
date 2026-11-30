import prisma from '../../config/prisma.js';

/**
 * Truy vấn người dùng cho khu Admin (Đợt 4 — Bước 2).
 */

export { prisma as db };
export const transaction = (fn, options) => prisma.$transaction(fn, options);

const userInclude = {
  role: { select: { code: true } },
  studentProfile: { include: { avatarFile: true } },
  employerProfile: { include: { logoFile: true } },
};

export const listUsers = (where, orderBy, { skip, take }) =>
  prisma.$transaction([
    prisma.user.findMany({ where, orderBy, skip, take, include: userInclude }),
    prisma.user.count({ where }),
  ]);

export const countUsers = (where) => prisma.user.count({ where });

export const findUser = (id) => prisma.user.findUnique({ where: { id }, include: userInclude });

export const statusHistory = (userId) =>
  prisma.accountStatusHistory.findMany({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });

export const applicationsByStatus = (userId) =>
  prisma.application.groupBy({ by: ['status'], where: { studentProfile: { userId } }, _count: { _all: true } });

export const jobsByStatus = (employerProfileId) =>
  prisma.jobPost.groupBy({ by: ['status'], where: { employerProfileId }, _count: { _all: true } });

export const countReportsSent = (reporterId) => prisma.report.count({ where: { reporterId } });

export const reportsReceived = (employerProfileId) =>
  prisma.report.findMany({
    where: { employerProfileId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, status: true, resolution: true, targetLabel: true, createdAt: true, reasonType: { select: { name: true } } },
  });

export const recentReportsAbout = (employerProfileId) =>
  prisma.report.findMany({
    where: { employerProfileId },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: { id: true, targetLabel: true, reasonType: { select: { name: true } } },
  });

export const findReportAbout = (id, employerProfileId) =>
  prisma.report.findFirst({ where: { id, employerProfileId }, select: { id: true } });

export const latestVerification = (employerProfileId) =>
  prisma.employerVerificationRequest.findFirst({ where: { employerProfileId }, orderBy: { id: 'desc' }, select: { id: true } });
