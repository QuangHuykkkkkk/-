import * as dashboardRepository from './dashboard.repository.js';

/**
 * Số liệu cho trang Dashboard / Thống kê của admin.
 * Ngày được gom theo giờ Việt Nam (UTC+7).
 */

const VN_OFFSET = 7 * 3600 * 1000;
const DAY = 86400000;
const vnDate = (date) => new Date(date.getTime() + VN_OFFSET).toISOString().slice(0, 10);
const lowerKeys = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k.toLowerCase(), v]));
const sum = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);

/** GET /admin/dashboard/pending — số việc cần xử lý (badge trên menu) */
export const pending = async () => {
  const [verifications, jobs, reports] = await Promise.all([
    dashboardRepository.verificationRequestsByStatus(),
    dashboardRepository.jobsByStatus(),
    dashboardRepository.reportsByStatus(),
  ]);
  return {
    verifications: verifications.PENDING ?? 0,
    jobs: jobs.PENDING ?? 0,
    reports: (reports.PENDING ?? 0) + (reports.REVIEWING ?? 0),
  };
};

/** GET /admin/dashboard/overview */
export const overview = async () => {
  const since7d = new Date(Date.now() - 7 * DAY);
  const [byRole, byStatus, employers, jobs, reports, verifications, applications, newUsers, recent] = await Promise.all([
    dashboardRepository.usersByRole(),
    dashboardRepository.usersByStatus(),
    dashboardRepository.employersByVerification(),
    dashboardRepository.jobsByStatus(),
    dashboardRepository.reportsByStatus(),
    dashboardRepository.verificationRequestsByStatus(),
    dashboardRepository.countApplications(),
    dashboardRepository.countUsersSince(since7d),
    dashboardRepository.recentAudit(),
  ]);
  return {
    users: {
      total: sum(byRole),
      students: byRole.STUDENT ?? 0,
      employers: byRole.EMPLOYER ?? 0,
      admins: byRole.ADMIN ?? 0,
      locked: byStatus.LOCKED ?? 0,
      unverified: byStatus.UNVERIFIED ?? 0,
      new7d: newUsers,
    },
    employers: {
      verified: employers.VERIFIED ?? 0,
      pending: employers.PENDING ?? 0,
      rejected: employers.REJECTED ?? 0,
      unverified: employers.UNVERIFIED ?? 0,
    },
    jobs: { total: sum(jobs), ...lowerKeys(jobs) },
    reports: { total: sum(reports), ...lowerKeys(reports) },
    verifications: { total: sum(verifications), ...lowerKeys(verifications) },
    applications,
    pending: {
      verifications: verifications.PENDING ?? 0,
      jobs: jobs.PENDING ?? 0,
      reports: (reports.PENDING ?? 0) + (reports.REVIEWING ?? 0),
    },
    recentActivity: recent.map((log) => ({
      id: log.id,
      action: log.action,
      summary: log.summary,
      actor: log.actor ? log.actor.fullName || log.actor.email : 'Hệ thống',
      createdAt: log.createdAt,
    })),
  };
};

/**
 * GET /admin/dashboard/timeseries?days=30
 * @returns {{ days: number, series: { date: string, users: number, jobs: number, reports: number, verifications: number }[] }}
 */
export const timeseries = async (query) => {
  const days = [7, 30, 90].includes(Number(query.days)) ? Number(query.days) : 30;
  const today = vnDate(new Date());
  const start = new Date(new Date(`${today}T00:00:00+07:00`).getTime() - (days - 1) * DAY);
  const stamps = await dashboardRepository.timestampsSince(start);

  const buckets = new Map();
  for (let i = 0; i < days; i += 1) {
    const date = vnDate(new Date(start.getTime() + i * DAY));
    buckets.set(date, { date, users: 0, jobs: 0, reports: 0, verifications: 0 });
  }
  for (const [key, list] of Object.entries(stamps)) {
    for (const stamp of list) {
      const bucket = buckets.get(vnDate(stamp));
      if (bucket) bucket[key] += 1;
    }
  }
  return { days, series: [...buckets.values()] };
};

/** GET /admin/dashboard/breakdown — phân bổ cho trang Thống kê */
export const breakdown = async () => {
  const [byIndustry, byProvince, reasons, verifications, moderation] = await Promise.all([
    dashboardRepository.openJobsBy('industryId'),
    dashboardRepository.openJobsBy('locationId'),
    dashboardRepository.reportsByReason(),
    dashboardRepository.verificationRequestsByStatus(),
    dashboardRepository.jobModerationSplit(),
  ]);
  const decided = (verifications.APPROVED ?? 0) + (verifications.REJECTED ?? 0);
  return {
    openJobsByIndustry: byIndustry,
    openJobsByProvince: byProvince,
    reportsByReason: lowerKeys(reasons),
    verification: {
      approved: verifications.APPROVED ?? 0,
      rejected: verifications.REJECTED ?? 0,
      pending: verifications.PENDING ?? 0,
      approvalRate: decided ? Math.round(((verifications.APPROVED ?? 0) / decided) * 100) : null,
    },
    moderation: {
      ...moderation,
      autoRate: moderation.auto + moderation.manual ? Math.round((moderation.auto / (moderation.auto + moderation.manual)) * 100) : null,
    },
  };
};
