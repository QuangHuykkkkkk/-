import prisma from '../../config/prisma.js';
import { dateOnlyToDb } from '../../utils/date.js';

/**
 * Truy vấn trang tổng quan (Đợt 3 — Bước 5).
 */

export const pendingOffersOfStudent = (studentProfileId, now) =>
  prisma.jobOffer.findMany({
    where: { status: 'PENDING', expiresAt: { gt: now }, application: { studentProfileId, status: 'OFFERED' } },
    include: { application: { select: { id: true, jobPost: { select: { id: true, title: true, employerProfile: { select: { companyName: true } } } } } } },
    orderBy: { expiresAt: 'asc' },
  });

/** Việc đã lưu còn mở, hạn nộp trong khoảng [fromDate, toDate] */
export const savedJobsClosing = (studentProfileId, fromDate, toDate) =>
  prisma.savedJob.findMany({
    where: {
      studentProfileId,
      jobPost: { status: 'PUBLISHED', applicationDeadline: { gte: dateOnlyToDb(fromDate), lte: dateOnlyToDb(toDate) } },
    },
    include: { jobPost: { select: { id: true, title: true, applicationDeadline: true, employerProfile: { select: { companyName: true } } } } },
  });

export const activeJobIdsOfStudent = async (studentProfileId) =>
  (await prisma.application.findMany({ where: { studentProfileId, activeSlot: 1 }, select: { jobPostId: true } })).map((a) => a.jobPostId);

export const employerJobs = (employerProfileId) =>
  prisma.jobPost.findMany({
    where: { employerProfileId },
    select: { id: true, title: true, status: true, headcount: true, applicationDeadline: true, publishedAt: true },
    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
  });

/** Đơn của các tin (để đếm phễu + đơn mới) */
export const applicationsOfJobs = (jobIds) =>
  prisma.application.findMany({
    where: { jobPostId: { in: jobIds } },
    select: {
      id: true,
      jobPostId: true,
      status: true,
      employerSeenAt: true,
      histories: { select: { toStatus: true } },
    },
  });

export const offersExpiringOfEmployer = (employerProfileId, now, until) =>
  prisma.jobOffer.count({
    where: { status: 'PENDING', expiresAt: { gt: now, lte: until }, application: { jobPost: { employerProfileId } } },
  });
