import prisma from '../../config/prisma.js';
import { HIRING_CONFIG } from '../../config/hiring.js';

/**
 * Truy vấn đơn ứng tuyển phía nhà tuyển dụng (Đợt 3 — Bước 1).
 * Luôn giới hạn theo employerProfileId của NTD đang đăng nhập.
 */

export const transaction = (fn) => prisma.$transaction(fn);

export const findEmployerJob = (id, employerProfileId) =>
  prisma.jobPost.findFirst({
    where: { id, employerProfileId },
    include: {
      jobTypes: { select: { jobTypeId: true }, orderBy: { jobTypeId: 'asc' } },
      skills: { include: { skill: { select: { id: true, name: true } } }, orderBy: { skillId: 'asc' } },
      schedules: true,
    },
  });

/** Mọi đơn của một tin (lọc / sắp xếp ở service; giới hạn để an toàn) */
export const listJobApplications = (jobPostId) =>
  prisma.application.findMany({
    where: { jobPostId },
    orderBy: [{ appliedAt: 'desc' }, { id: 'desc' }],
    take: HIRING_CONFIG.maxApplicationsPerJob,
    select: {
      id: true,
      status: true,
      appliedAt: true,
      statusChangedAt: true,
      matchScore: true,
      employerSeenAt: true,
      profileSnapshot: true,
      version: true,
      studentProfile: { select: { isDiscoverable: true, preferredAreas: { select: { locationId: true } } } },
      interviews: { select: { id: true, status: true, scheduledAt: true, durationMinutes: true } },
      offers: { select: { id: true, status: true, expiresAt: true, versionNo: true } },
    },
  });

export const DETAIL_INCLUDE = Object.freeze({
  jobPost: {
    include: {
      jobTypes: { select: { jobTypeId: true }, orderBy: { jobTypeId: 'asc' } },
      skills: { include: { skill: { select: { id: true, name: true } } }, orderBy: { skillId: 'asc' } },
      schedules: true,
      employerProfile: { include: { logoFile: true, user: { select: { id: true, status: true } } } },
    },
  },
  studentProfile: { select: { id: true, userId: true, isDiscoverable: true, preferredAreas: { select: { locationId: true } } } },
  cv: { include: { file: true } },
  histories: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] },
  interviews: { include: { rescheduleRequests: { orderBy: { createdAt: 'desc' } } }, orderBy: [{ roundNo: 'asc' }, { id: 'asc' }] },
  offers: { orderBy: { versionNo: 'asc' } },
});

export const findEmployerApplication = (id, employerProfileId, db = prisma) =>
  db.application.findFirst({ where: { id, jobPost: { employerProfileId } }, include: DETAIL_INCLUDE });

export const markSeen = (id, employerProfileId) =>
  prisma.application.updateMany({ where: { id, employerSeenAt: null, jobPost: { employerProfileId } }, data: { employerSeenAt: new Date() } });

export const saveNote = (id, text) =>
  prisma.application.update({ where: { id }, data: { internalNote: text, internalNoteUpdatedAt: new Date() }, select: { internalNoteUpdatedAt: true } });

/** Số đơn đã tuyển của tin */
export const countHired = (jobPostId) => prisma.application.count({ where: { jobPostId, status: 'HIRED' } });
