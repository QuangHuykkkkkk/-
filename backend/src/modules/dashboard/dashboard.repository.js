import prisma from '../../config/prisma.js';

/**
 * Truy vấn số liệu tổng hợp cho dashboard / thống kê của admin.
 */

const groupCount = async (model, by, where = {}) => {
  const rows = await prisma[model].groupBy({ by: [by], where, _count: { _all: true } });
  return Object.fromEntries(rows.map((row) => [row[by], row._count._all]));
};

export const usersByRole = async () => {
  const rows = await prisma.user.groupBy({ by: ['roleId'], _count: { _all: true } });
  const roles = await prisma.role.findMany({ select: { id: true, code: true } });
  const code = Object.fromEntries(roles.map((r) => [r.id, r.code]));
  return Object.fromEntries(rows.map((row) => [code[row.roleId], row._count._all]));
};

export const usersByStatus = () => groupCount('user', 'status');
export const employersByVerification = () => groupCount('employerProfile', 'verificationStatus');
export const jobsByStatus = () => groupCount('jobPost', 'status');
export const reportsByStatus = () => groupCount('report', 'status');
export const reportsByReason = () => groupCount('report', 'reason');
export const verificationRequestsByStatus = () => groupCount('employerVerificationRequest', 'status');
export const countApplications = () => prisma.application.count();
export const countUsersSince = (since) => prisma.user.count({ where: { createdAt: { gte: since } } });

/** Mốc thời gian của các sự kiện trong khoảng — gom theo ngày ở tầng service */
export const timestampsSince = async (since) => {
  const [users, jobs, reports, verifications] = await Promise.all([
    prisma.user.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
    prisma.jobPost.findMany({ where: { publishedAt: { gte: since } }, select: { publishedAt: true } }),
    prisma.report.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
    prisma.employerVerificationRequest.findMany({ where: { submittedAt: { gte: since } }, select: { submittedAt: true } }),
  ]);
  return {
    users: users.map((r) => r.createdAt),
    jobs: jobs.map((r) => r.publishedAt),
    reports: reports.map((r) => r.createdAt),
    verifications: verifications.map((r) => r.submittedAt),
  };
};

/** Tin đang tuyển theo ngành nghề / tỉnh thành */
export const openJobsBy = async (field) => {
  const rows = await prisma.jobPost.groupBy({
    by: [field],
    where: { status: 'PUBLISHED', [field]: { not: null } },
    _count: { _all: true },
  });
  const ids = rows.map((r) => r[field]);
  const names =
    field === 'industryId'
      ? await prisma.industry.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })
      : await prisma.location.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  const nameOf = Object.fromEntries(names.map((n) => [n.id, n.name]));
  return rows
    .map((r) => ({ id: r[field], name: nameOf[r[field]] ?? '—', count: r._count._all }))
    .sort((a, b) => b.count - a.count);
};

/** Tin chờ duyệt / tin tự duyệt (đánh giá bộ lọc nội dung) */
export const jobModerationSplit = async () => {
  const [auto, manual] = await Promise.all([
    prisma.jobPost.count({ where: { autoApproved: true, publishedAt: { not: null } } }),
    prisma.jobPost.count({ where: { autoApproved: false, publishedAt: { not: null } } }),
  ]);
  return { auto, manual };
};

export const recentAudit = () =>
  prisma.adminAuditLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 8,
    include: { actor: { select: { email: true, fullName: true } } },
  });
