import prisma from '../../config/prisma.js';

/**
 * Truy vấn đề nghị nhận việc (Đợt 3 — Bước 3).
 */

export const transaction = (fn) => prisma.$transaction(fn);

export const OFFER_INCLUDE = Object.freeze({
  application: {
    select: {
      id: true,
      status: true,
      version: true,
      studentProfileId: true,
      profileSnapshot: true,
      jobSnapshot: true,
      jobPostId: true,
      studentProfile: { select: { userId: true } },
      jobPost: {
        include: {
          jobTypes: { select: { jobTypeId: true }, orderBy: { jobTypeId: 'asc' } },
          skills: { include: { skill: { select: { id: true, name: true } } } },
          schedules: true,
          employerProfile: { include: { logoFile: true, user: { select: { id: true, status: true } } } },
        },
      },
      offers: { select: { id: true, versionNo: true, status: true }, orderBy: { versionNo: 'desc' } },
    },
  },
});

export const findOffer = (id, db = prisma) => db.jobOffer.findUnique({ where: { id }, include: OFFER_INCLUDE });

export const findEmployerOffer = (id, employerProfileId) =>
  prisma.jobOffer.findFirst({ where: { id, application: { jobPost: { employerProfileId } } }, include: OFFER_INCLUDE });

export const findStudentOffer = (id, studentProfileId) =>
  prisma.jobOffer.findFirst({ where: { id, application: { studentProfileId } }, include: OFFER_INCLUDE });

export const listApplicationOffers = (applicationId) =>
  prisma.jobOffer.findMany({ where: { applicationId }, orderBy: { versionNo: 'asc' } });

export const listEmployerOffers = (employerProfileId, statuses) =>
  prisma.jobOffer.findMany({
    where: { application: { jobPost: { employerProfileId } }, status: { in: statuses } },
    include: { application: { select: { id: true, profileSnapshot: true, jobPost: { select: { id: true, title: true } } } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

export const countEmployerOffersByStatus = async (employerProfileId) => {
  const rows = await prisma.jobOffer.groupBy({
    by: ['status'],
    where: { application: { jobPost: { employerProfileId } } },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.status, r._count._all]));
};

/** Đề nghị đang chờ nhưng đã quá hạn */
export const findOverdueOffers = (now, where = {}) =>
  prisma.jobOffer.findMany({ where: { status: 'PENDING', expiresAt: { lte: now }, ...where }, include: OFFER_INCLUDE, take: 200 });
