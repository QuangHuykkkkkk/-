import prisma from '../../config/prisma.js';

/**
 * Truy vấn CSDL cho báo cáo vi phạm.
 */

export const OPEN_STATUSES = ['PENDING', 'REVIEWING'];

const include = {
  reporter: { select: { id: true, email: true, fullName: true } },
  handledBy: { select: { id: true, email: true, fullName: true } },
  jobPost: { select: { id: true, title: true, status: true, employerProfileId: true } },
  employerProfile: {
    select: { id: true, companyName: true, verificationStatus: true, userId: true, user: { select: { id: true, email: true, status: true } } },
  },
};

export const findJobTarget = (id) =>
  prisma.jobPost.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      status: true,
      moderationFlags: true,
      employerProfileId: true,
      employerProfile: { select: { userId: true, companyName: true } },
    },
  });

export const findEmployerTarget = (id) =>
  prisma.employerProfile.findUnique({ where: { id }, select: { id: true, userId: true, companyName: true } });

export const findOpenDuplicate = ({ reporterId, jobPostId, employerProfileId }) =>
  prisma.report.findFirst({
    where: { reporterId, status: { in: OPEN_STATUSES }, ...(jobPostId ? { jobPostId } : { employerProfileId, jobPostId: null }) },
  });

export const countReportsSince = (reporterId, since) => prisma.report.count({ where: { reporterId, createdAt: { gte: since } } });

export const createReport = (data) => prisma.report.create({ data, include });

/** Số người khác nhau đang có báo cáo chưa xử lý về một tin */
export const countOpenReporters = async (jobPostId) => {
  const rows = await prisma.report.findMany({
    where: { jobPostId, status: { in: OPEN_STATUSES } },
    distinct: ['reporterId'],
    select: { reporterId: true },
  });
  return rows.length;
};

/** Tạm gỡ tin bị nhiều người báo cáo → chờ admin kiểm duyệt lại */
export const escalateJob = (jobId, flags) =>
  prisma.jobPost.updateMany({
    where: { id: jobId, status: { in: ['PUBLISHED', 'PAUSED'] } },
    data: { status: 'PENDING', moderationFlags: flags, riskLevel: 'HIGH', autoApproved: false, submittedAt: new Date() },
  });

export const listMine = (reporterId) =>
  prisma.report.findMany({ where: { reporterId }, include, orderBy: { createdAt: 'desc' }, take: 50 });

export const listForAdmin = async ({ status, targetType, reason }, { skip, take }) => {
  const where = {
    ...(status ? { status } : {}),
    ...(targetType && { targetType }),
    ...(reason && { reason }),
  };
  const [items, total] = await prisma.$transaction([
    prisma.report.findMany({
      where,
      include,
      orderBy: status && OPEN_STATUSES.includes(status) ? { createdAt: 'asc' } : { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.report.count({ where }),
  ]);
  return { items, total };
};

export const findById = (id) => prisma.report.findUnique({ where: { id }, include });

/** Các báo cáo khác về cùng đối tượng (để admin thấy mức độ) */
export const findRelated = (report) =>
  prisma.report.findMany({
    where: {
      id: { not: report.id },
      ...(report.jobPostId ? { jobPostId: report.jobPostId } : { employerProfileId: report.employerProfileId }),
    },
    include: { reporter: { select: { email: true } } },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

export const transition = async (id, from, data) => {
  const { count } = await prisma.report.updateMany({ where: { id, status: { in: from } }, data });
  return count > 0;
};

export const hideJob = (jobId, reason, adminId) =>
  prisma.jobPost.updateMany({
    where: { id: jobId, status: { in: ['PUBLISHED', 'PAUSED', 'PENDING'] } },
    data: { status: 'HIDDEN', rejectionReason: reason, reviewedById: adminId, reviewedAt: new Date() },
  });

export const lockUser = (userId, reason) =>
  prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { status: 'LOCKED', lockedReason: reason, lockedAt: new Date() } }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);

export const notify = (userId, type, { title, content, link }) =>
  prisma.notification.create({ data: { userId, type, title, content, link } });

export const notifyAdmins = async ({ title, content, link }) => {
  const admins = await prisma.user.findMany({ where: { role: { code: 'ADMIN' }, status: 'ACTIVE' }, select: { id: true } });
  if (admins.length) {
    await prisma.notification.createMany({ data: admins.map((a) => ({ userId: a.id, type: 'REPORT_UPDATED', title, content, link })) });
  }
};
