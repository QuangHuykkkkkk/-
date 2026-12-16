import prisma from '../../config/prisma.js';

/**
 * Truy vấn đơn ứng tuyển (Đợt 2): ứng tuyển, danh sách / chi tiết đơn của sinh viên, rút đơn.
 */

export const transaction = (fn) => prisma.$transaction(fn);

/** Tin + dữ liệu cần để kiểm tra điều kiện, chụp nội dung và tính độ khớp */
export const findJobForApply = (id) =>
  prisma.jobPost.findUnique({
    where: { id },
    include: {
      jobTypes: { select: { jobTypeId: true }, orderBy: { jobTypeId: 'asc' } },
      skills: { include: { skill: { select: { id: true, name: true } } }, orderBy: { skillId: 'asc' } },
      schedules: true,
      employerProfile: { include: { logoFile: true, user: { select: { id: true, status: true } } } },
    },
  });

/** Đơn còn hiệu lực của sinh viên với tin này */
export const findActiveApplication = (studentProfileId, jobPostId) =>
  prisma.application.findFirst({
    where: { studentProfileId, jobPostId, activeSlot: 1 },
    select: { id: true, status: true },
  });

/** Đơn đã kết thúc gần nhất (để hiện "Ứng tuyển lại") */
export const findLastClosedApplication = (studentProfileId, jobPostId) =>
  prisma.application.findFirst({
    where: { studentProfileId, jobPostId, activeSlot: null },
    orderBy: [{ statusChangedAt: 'desc' }, { id: 'desc' }],
    select: { id: true, status: true, withdrawnAt: true, statusChangedAt: true },
  });

export const findByIdempotencyKey = (studentProfileId, idempotencyKey) =>
  prisma.application.findFirst({
    where: { studentProfileId, idempotencyKey },
    select: { id: true, jobPostId: true, status: true },
  });

const LIST_INCLUDE = {
  jobPost: {
    select: {
      id: true,
      title: true,
      status: true,
      publishedAt: true,
      applicationDeadline: true,
      employerProfile: {
        select: {
          id: true,
          companyName: true,
          verifiedAt: true,
          verificationStatus: true,
          logoFile: true,
          user: { select: { status: true } },
        },
      },
    },
  },
  histories: { select: { toStatus: true, actorRole: true, createdAt: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  interviews: { select: { status: true, createdAt: true } },
  offers: { select: { status: true, expiresAt: true, createdAt: true } },
};

/** Mọi đơn của sinh viên (lọc / sắp xếp / phân trang ở service — mỗi sinh viên không có quá nhiều đơn) */
export const listStudentApplications = (studentProfileId) =>
  prisma.application.findMany({
    where: { studentProfileId },
    select: {
      id: true,
      status: true,
      appliedAt: true,
      statusChangedAt: true,
      studentSeenAt: true,
      ...LIST_INCLUDE,
    },
  });

export const findStudentApplication = (id, studentProfileId) =>
  prisma.application.findFirst({
    where: { id, studentProfileId },
    include: {
      jobPost: {
        include: {
          jobTypes: { select: { jobTypeId: true }, orderBy: { jobTypeId: 'asc' } },
          skills: { include: { skill: { select: { id: true, name: true } } }, orderBy: { skillId: 'asc' } },
          schedules: true,
          employerProfile: { include: { logoFile: true, user: { select: { id: true, status: true } } } },
        },
      },
      cv: { include: { file: true } },
      histories: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] },
      interviews: { include: { rescheduleRequests: { orderBy: { createdAt: 'desc' } } }, orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }] },
      offers: { orderBy: { versionNo: 'asc' } },
    },
  });

/** Sinh viên còn đơn hiệu lực khác với tin này (khi xem một đơn đã kết thúc) */
export const hasOtherActive = async (studentProfileId, jobPostId, excludeId) =>
  (await prisma.application.count({ where: { studentProfileId, jobPostId, activeSlot: 1, id: { not: excludeId } } })) > 0;

export const markSeen = (id, studentProfileId) =>
  prisma.application.updateMany({ where: { id, studentProfileId }, data: { studentSeenAt: new Date() } });
