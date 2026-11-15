import prisma from '../../config/prisma.js';

/**
 * Truy vấn đề nghị nhận việc.
 */

const include = {
  application: {
    select: {
      id: true,
      status: true,
      studentProfile: { select: { user: { select: { id: true, email: true, fullName: true, phone: true } } } },
      jobPost: {
        select: { id: true, title: true, vacancies: true, employerProfileId: true, employerProfile: { select: { userId: true, companyName: true } } },
      },
    },
  },
};

export const findById = (id) => prisma.jobOffer.findUnique({ where: { id }, include });

export const findPendingForApplication = (applicationId) => prisma.jobOffer.findFirst({ where: { applicationId, status: 'PENDING' } });

export const listForEmployer = (employerProfileId, status) =>
  prisma.jobOffer.findMany({
    where: { application: { jobPost: { employerProfileId } }, ...(status && { status }) },
    include,
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

export const countByStatus = async (employerProfileId) => {
  const rows = await prisma.jobOffer.groupBy({
    by: ['status'],
    where: { application: { jobPost: { employerProfileId } } },
    _count: { _all: true },
  });
  return Object.fromEntries(rows.map((r) => [r.status, r._count._all]));
};

export const create = (data) => prisma.jobOffer.create({ data });

export const transition = async (id, from, data) => {
  const { count } = await prisma.jobOffer.updateMany({ where: { id, status: { in: from } }, data });
  return count > 0;
};

export const countHired = (jobPostId) => prisma.application.count({ where: { jobPostId, status: 'HIRED' } });
