import prisma from '../../config/prisma.js';

/**
 * Số liệu cho trang Tổng quan / Thống kê của nhà tuyển dụng.
 */

const ofEmployer = (employerProfileId) => ({ jobPost: { employerProfileId } });

export const findProfile = (userId) =>
  prisma.employerProfile.findUnique({ where: { userId }, select: { id: true, companyName: true, verificationStatus: true, verifiedAt: true } });

export const jobsByStatus = async (employerProfileId) => {
  const rows = await prisma.jobPost.groupBy({ by: ['status'], where: { employerProfileId }, _count: { _all: true } });
  return Object.fromEntries(rows.map((r) => [r.status, r._count._all]));
};

export const applicationsByStatus = async (employerProfileId) => {
  const rows = await prisma.application.groupBy({ by: ['status'], where: ofEmployer(employerProfileId), _count: { _all: true } });
  return Object.fromEntries(rows.map((r) => [r.status, r._count._all]));
};

export const countPendingOffers = (employerProfileId) =>
  prisma.jobOffer.count({ where: { status: 'PENDING', application: ofEmployer(employerProfileId) } });

export const countRescheduleRequests = (employerProfileId) =>
  prisma.interview.count({ where: { status: 'RESCHEDULE_REQUESTED', application: ofEmployer(employerProfileId) } });

export const upcomingInterviews = (employerProfileId, days = 7) =>
  prisma.interview.findMany({
    where: {
      status: { in: ['SCHEDULED', 'CONFIRMED'] },
      scheduledAt: { gte: new Date(), lte: new Date(Date.now() + days * 86400000) },
      application: ofEmployer(employerProfileId),
    },
    include: {
      application: {
        select: {
          id: true,
          studentProfile: { select: { user: { select: { fullName: true, email: true } } } },
          jobPost: { select: { title: true } },
        },
      },
    },
    orderBy: { scheduledAt: 'asc' },
    take: 5,
  });

export const recentApplications = (employerProfileId) =>
  prisma.application.findMany({
    where: ofEmployer(employerProfileId),
    include: {
      studentProfile: { select: { school: true, user: { select: { fullName: true, email: true } } } },
      jobPost: { select: { title: true } },
    },
    orderBy: { appliedAt: 'desc' },
    take: 5,
  });

export const appliedSince = (employerProfileId, since) =>
  prisma.application.findMany({ where: { ...ofEmployer(employerProfileId), appliedAt: { gte: since } }, select: { appliedAt: true } });

/** Hiệu quả từng tin: lượt xem, số hồ sơ, đã phỏng vấn, đã tuyển */
export const jobPerformance = async (employerProfileId) => {
  const jobs = await prisma.jobPost.findMany({
    where: { employerProfileId, status: { not: 'DRAFT' } },
    select: { id: true, title: true, status: true, viewCount: true, vacancies: true, publishedAt: true, _count: { select: { applications: true } } },
    orderBy: { publishedAt: { sort: 'desc', nulls: 'last' } },
  });
  const ids = jobs.map((j) => j.id);
  const [interviewed, hired] = await Promise.all([
    prisma.application.groupBy({
      by: ['jobPostId'],
      where: { jobPostId: { in: ids }, interviews: { some: { status: { in: ['CONFIRMED', 'COMPLETED', 'SCHEDULED'] } } } },
      _count: { _all: true },
    }),
    prisma.application.groupBy({ by: ['jobPostId'], where: { jobPostId: { in: ids }, status: 'HIRED' }, _count: { _all: true } }),
  ]);
  const map = (rows) => Object.fromEntries(rows.map((r) => [r.jobPostId, r._count._all]));
  const interviewedOf = map(interviewed);
  const hiredOf = map(hired);
  return jobs.map((j) => ({ ...j, interviewed: interviewedOf[j.id] ?? 0, hired: hiredOf[j.id] ?? 0 }));
};
