import prisma from '../../config/prisma.js';

/**
 * Truy vấn lịch phỏng vấn.
 */

export const ACTIVE = ['SCHEDULED', 'CONFIRMED', 'RESCHEDULE_REQUESTED'];

const include = {
  rescheduleRequests: { orderBy: { createdAt: 'desc' } },
  application: {
    select: {
      id: true,
      status: true,
      studentProfile: { select: { user: { select: { id: true, email: true, fullName: true, phone: true } } } },
      jobPost: { select: { id: true, title: true, employerProfileId: true, employerProfile: { select: { userId: true, companyName: true } } } },
    },
  },
};

export const findById = (id) => prisma.interview.findUnique({ where: { id }, include });

export const findActiveForApplication = (applicationId) =>
  prisma.interview.findFirst({ where: { applicationId, status: { in: ACTIVE } } });

/** Các buổi phỏng vấn đang hiệu lực của NTD trong khoảng ±1 ngày (để kiểm tra trùng giờ) */
export const findNearby = (employerProfileId, at, excludeId) =>
  prisma.interview.findMany({
    where: {
      status: { in: ACTIVE },
      ...(excludeId && { id: { not: excludeId } }),
      scheduledAt: { gte: new Date(at.getTime() - 86400000), lte: new Date(at.getTime() + 86400000) },
      application: { jobPost: { employerProfileId } },
    },
    include,
  });

/**
 * scope: upcoming — sắp tới (chưa qua quá 2 giờ) · requests — sinh viên xin đổi lịch · past — đã qua / đã huỷ / đã xong
 */
export const listForEmployer = (employerProfileId, scope) => {
  const twoHoursAgo = new Date(Date.now() - 2 * 3600000);
  const base = { application: { jobPost: { employerProfileId } } };
  const where = {
    upcoming: { ...base, status: { in: ['SCHEDULED', 'CONFIRMED'] }, scheduledAt: { gte: twoHoursAgo } },
    requests: { ...base, status: 'RESCHEDULE_REQUESTED' },
    past: { ...base, OR: [{ status: { in: ['COMPLETED', 'CANCELLED'] } }, { status: { in: ['SCHEDULED', 'CONFIRMED'] }, scheduledAt: { lt: twoHoursAgo } }] },
  }[scope];
  return prisma.interview.findMany({ where, include, orderBy: { scheduledAt: scope === 'past' ? 'desc' : 'asc' }, take: 100 });
};

export const countByScope = async (employerProfileId) => {
  const twoHoursAgo = new Date(Date.now() - 2 * 3600000);
  const base = { application: { jobPost: { employerProfileId } } };
  const [upcoming, requests] = await Promise.all([
    prisma.interview.count({ where: { ...base, status: { in: ['SCHEDULED', 'CONFIRMED'] }, scheduledAt: { gte: twoHoursAgo } } }),
    prisma.interview.count({ where: { ...base, status: 'RESCHEDULE_REQUESTED' } }),
  ]);
  return { upcoming, requests };
};

export const create = (data) => prisma.interview.create({ data });

/** Cập nhật chỉ khi đang ở một trong các trạng thái cho phép */
export const transition = async (id, from, data) => {
  const { count } = await prisma.interview.updateMany({ where: { id, status: { in: from } }, data });
  return count > 0;
};

export const closePendingRequests = (interviewId, status, responseNote = null) =>
  prisma.interviewRescheduleRequest.updateMany({
    where: { interviewId, status: 'PENDING' },
    data: { status, responseNote, respondedAt: new Date() },
  });

export const createRequest = (data) => prisma.interviewRescheduleRequest.create({ data });

export const countActiveForApplication = (applicationId) =>
  prisma.interview.count({ where: { applicationId, status: { in: ACTIVE } } });
