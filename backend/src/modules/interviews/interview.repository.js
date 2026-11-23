import prisma from '../../config/prisma.js';
import { presentSlots } from '../students/student.service.js';

/**
 * Truy vấn lịch phỏng vấn (Đợt 3 — Bước 2).
 */

export const transaction = (fn) => prisma.$transaction(fn);

const APPLICATION_SELECT = {
  id: true,
  status: true,
  version: true,
  studentProfileId: true,
  profileSnapshot: true,
  jobPostId: true,
  jobPost: {
    select: {
      id: true,
      title: true,
      employerProfileId: true,
      employerProfile: {
        select: { id: true, userId: true, companyName: true, verifiedAt: true, verificationStatus: true, logoFile: true },
      },
    },
  },
  studentProfile: { select: { userId: true } },
};

export const INTERVIEW_INCLUDE = Object.freeze({
  rescheduleRequests: { orderBy: { createdAt: 'desc' } },
  application: { select: APPLICATION_SELECT },
});

export const findEmployerInterview = (id, employerProfileId) =>
  prisma.interview.findFirst({ where: { id, application: { jobPost: { employerProfileId } } }, include: INTERVIEW_INCLUDE });

export const findStudentInterview = (id, studentProfileId) =>
  prisma.interview.findFirst({ where: { id, application: { studentProfileId } }, include: INTERVIEW_INCLUDE });

export const findInterview = (id, db = prisma) => db.interview.findUnique({ where: { id }, include: INTERVIEW_INCLUDE });

export const listEmployerInterviews = (where) =>
  prisma.interview.findMany({ where, include: INTERVIEW_INCLUDE, orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }], take: 500 });

export const listStudentInterviews = (studentProfileId) =>
  prisma.interview.findMany({
    where: { application: { studentProfileId } },
    include: INTERVIEW_INCLUDE,
    orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
    take: 300,
  });

/** Lịch chưa huỷ trong khoảng thời gian của NTD (employerProfileId) hoặc của SV (studentProfileId) */
export const busyInterviews = ({ employerProfileId, studentProfileId, from, to }) =>
  prisma.interview.findMany({
    where: {
      status: { notIn: ['CANCELLED'] },
      scheduledAt: { gte: new Date(from.getTime() - 8 * 3_600_000), lt: to },
      application: employerProfileId ? { jobPost: { employerProfileId } } : { studentProfileId },
    },
    select: { id: true, scheduledAt: true, durationMinutes: true, application: { select: { profileSnapshot: true } } },
  });

/** Lịch rảnh hiện tại của sinh viên (định dạng API) */
export const studentAvailability = async (studentProfileId) =>
  presentSlots(await prisma.studentAvailability.findMany({ where: { studentProfileId } }));

export const pendingRescheduleRequests = (employerProfileId) =>
  prisma.interviewRescheduleRequest.findMany({
    where: { status: 'PENDING', interview: { application: { jobPost: { employerProfileId } } } },
    include: { interview: { include: INTERVIEW_INCLUDE } },
    orderBy: { createdAt: 'asc' },
  });
