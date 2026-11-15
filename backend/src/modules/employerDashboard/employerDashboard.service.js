import ApiError from '../../utils/ApiError.js';
import { STATUS_TO_API } from '../applications/application.service.js';
import * as employerDashboardRepository from './employerDashboard.repository.js';

/**
 * Tổng quan + thống kê tuyển dụng của nhà tuyển dụng.
 */

const DAY = 86400000;
const VN_OFFSET = 7 * 3600000;
const vnDate = (date) => new Date(date.getTime() + VN_OFFSET).toISOString().slice(0, 10);
const lower = (v) => v?.toLowerCase() ?? null;
const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : null);

const requireProfile = async (userId) => {
  const profile = await employerDashboardRepository.findProfile(userId);
  if (!profile) throw new ApiError(409, 'PROFILE_REQUIRED', 'Vui lòng hoàn thiện hồ sơ đơn vị');
  return profile;
};

/** GET /employers/me/dashboard/pending — số đếm trên menu */
export const pending = async (userId) => {
  const profile = await employerDashboardRepository.findProfile(userId);
  if (!profile) return { newApplications: 0, rescheduleRequests: 0, pendingOffers: 0 };
  const [apps, requests, offers] = await Promise.all([
    employerDashboardRepository.applicationsByStatus(profile.id),
    employerDashboardRepository.countRescheduleRequests(profile.id),
    employerDashboardRepository.countPendingOffers(profile.id),
  ]);
  return { newApplications: apps.SUBMITTED ?? 0, rescheduleRequests: requests, pendingOffers: offers };
};

/** GET /employers/me/dashboard/overview */
export const overview = async (userId) => {
  const profile = await employerDashboardRepository.findProfile(userId);
  if (!profile) return { profileComplete: false };
  const [jobs, apps, requests, offers, interviews, recent] = await Promise.all([
    employerDashboardRepository.jobsByStatus(profile.id),
    employerDashboardRepository.applicationsByStatus(profile.id),
    employerDashboardRepository.countRescheduleRequests(profile.id),
    employerDashboardRepository.countPendingOffers(profile.id),
    employerDashboardRepository.upcomingInterviews(profile.id),
    employerDashboardRepository.recentApplications(profile.id),
  ]);
  return {
    profileComplete: true,
    companyName: profile.companyName,
    verificationStatus: { UNVERIFIED: 'not_submitted', PENDING: 'pending', VERIFIED: 'verified', REJECTED: 'rejected' }[profile.verificationStatus],
    jobs: {
      open: jobs.PUBLISHED ?? 0,
      pending: jobs.PENDING ?? 0,
      paused: jobs.PAUSED ?? 0,
      draft: jobs.DRAFT ?? 0,
      rejected: jobs.REJECTED ?? 0,
      hidden: jobs.HIDDEN ?? 0,
    },
    applications: {
      total: Object.values(apps).reduce((a, b) => a + b, 0),
      ...Object.fromEntries(Object.entries(STATUS_TO_API).map(([db, api]) => [api, apps[db] ?? 0])),
    },
    rescheduleRequests: requests,
    pendingOffers: offers,
    upcomingInterviews: interviews.map((i) => ({
      id: i.id,
      applicationId: i.application.id,
      scheduledAt: i.scheduledAt,
      mode: lower(i.mode),
      status: lower(i.status),
      candidate: i.application.studentProfile.user.fullName || i.application.studentProfile.user.email,
      job: i.application.jobPost.title,
    })),
    recentApplications: recent.map((a) => ({
      id: a.id,
      status: STATUS_TO_API[a.status],
      appliedAt: a.appliedAt,
      candidate: a.studentProfile.user.fullName || a.studentProfile.user.email,
      school: a.studentProfile.school,
      job: a.jobPost.title,
    })),
  };
};

/** GET /employers/me/dashboard/stats?days=30 */
export const stats = async (userId, query) => {
  const profile = await requireProfile(userId);
  const days = [7, 30, 90].includes(Number(query.days)) ? Number(query.days) : 30;
  const today = vnDate(new Date());
  const start = new Date(new Date(`${today}T00:00:00+07:00`).getTime() - (days - 1) * DAY);

  const [apps, applied, jobs] = await Promise.all([
    employerDashboardRepository.applicationsByStatus(profile.id),
    employerDashboardRepository.appliedSince(profile.id, start),
    employerDashboardRepository.jobPerformance(profile.id),
  ]);

  const buckets = new Map();
  for (let i = 0; i < days; i += 1) buckets.set(vnDate(new Date(start.getTime() + i * DAY)), 0);
  for (const { appliedAt } of applied) {
    const key = vnDate(appliedAt);
    if (buckets.has(key)) buckets.set(key, buckets.get(key) + 1);
  }

  const total = Object.values(apps).reduce((a, b) => a + b, 0);
  // Phễu: mỗi bước gồm các hồ sơ đã đi tới bước đó trở lên
  const reachedInterview = (apps.INTERVIEWING ?? 0) + (apps.OFFERED ?? 0) + (apps.HIRED ?? 0);
  const reachedOffer = (apps.OFFERED ?? 0) + (apps.HIRED ?? 0);
  const views = jobs.reduce((s, j) => s + j.viewCount, 0);

  return {
    days,
    applicationsPerDay: [...buckets.entries()].map(([date, value]) => ({ date, value })),
    funnel: [
      { key: 'views', value: views },
      { key: 'applied', value: total },
      { key: 'interviewing', value: reachedInterview },
      { key: 'offered', value: reachedOffer },
      { key: 'hired', value: apps.HIRED ?? 0 },
    ],
    rates: {
      applyRate: pct(total, views),
      interviewRate: pct(reachedInterview, total),
      hireRate: pct(apps.HIRED ?? 0, total),
    },
    byStatus: Object.fromEntries(Object.entries(STATUS_TO_API).map(([db, api]) => [api, apps[db] ?? 0])),
    jobs: jobs.map((j) => ({
      id: j.id,
      title: j.title,
      status: { PUBLISHED: 'open', PENDING: 'pending_review' }[j.status] ?? lower(j.status),
      views: j.viewCount,
      applications: j._count.applications,
      interviewed: j.interviewed,
      hired: j.hired,
      vacancies: j.vacancies,
      applyRate: pct(j._count.applications, j.viewCount),
    })),
  };
};
