import prisma from '../../config/prisma.js';
import { todayIso, isoDatePlus } from '../../utils/date.js';
import { buildPeriod, countByPeriod, deltaPct } from '../../utils/period.js';
import { recentModeration } from '../audit/audit.service.js';
import { displayNameOf } from '../reports/report.service.js';

/**
 * Tổng quan Admin (Đợt 4 — Bước 3). Badge ở thanh bên dùng chung số đếm với các thẻ "Việc cần xử lý".
 */

const HOUR = 3_600_000;
const RANGES = [7, 30, 90];
const SPARK_DAYS = 30;
const OPEN_REPORT = { status: { in: ['PENDING', 'REVIEWING'] } };

const hoursSince = (date) => (date ? Math.floor((Date.now() - date) / HOUR) : null);

const loadQueues = async () => {
  const [verifications, jobs, reports] = await Promise.all([
    prisma.employerVerificationRequest.findMany({ where: { status: 'PENDING' }, select: { submittedAt: true, attempt: true } }),
    prisma.jobPostRevision.findMany({ where: { status: 'PENDING' }, select: { submittedAt: true, kind: true } }),
    prisma.report.findMany({ where: OPEN_REPORT, select: { createdAt: true, severity: true, status: true } }),
  ]);
  const oldest = (rows, key) => hoursSince(rows.reduce((min, r) => (!min || r[key] < min ? r[key] : min), null));
  const resubmitted = verifications.filter((v) => v.attempt > 1);
  return {
    verificationsPending: { count: verifications.length, oldestHours: oldest(verifications, 'submittedAt') },
    jobsPending: {
      count: jobs.length,
      newJobs: jobs.filter((j) => j.kind === 'NEW').length,
      revisions: jobs.filter((j) => j.kind === 'EDIT').length,
      oldestHours: oldest(jobs, 'submittedAt'),
    },
    reportsOpen: {
      count: reports.length,
      pending: reports.filter((r) => r.status === 'PENDING').length,
      severe: reports.filter((r) => r.severity === 3).length,
      oldestHours: oldest(reports, 'createdAt'),
    },
    verificationsResubmitted: { count: resubmitted.length, oldestHours: oldest(resubmitted, 'submittedAt') },
  };
};

const toCounts = (queues) => ({
  verifications: queues.verificationsPending.count,
  jobs: queues.jobsPending.count,
  reports: queues.reportsOpen.count,
});

/** GET /admin/queue-counts */
export const queueCounts = async () => toCounts(await loadQueues());

/** 8 thẻ số liệu: giá trị hiện tại + số phát sinh mỗi ngày trong 30 ngày + so với 30 ngày trước đó */
const buildStats = async (queues) => {
  const spark = buildPeriod(isoDatePlus(-(SPARK_DAYS - 1)), todayIso(), 'day');
  const since = { gte: spark.previous.start };
  const [users, jobs, applications, totalUsers, students, employers, totalJobs, totalApplications, requests, revisions, reports] =
    await Promise.all([
      prisma.user.findMany({ where: { createdAt: since }, select: { createdAt: true, role: { select: { code: true } } } }),
      prisma.jobPost.findMany({ where: { createdAt: since }, select: { createdAt: true } }),
      prisma.application.findMany({ where: { appliedAt: since }, select: { appliedAt: true } }),
      prisma.user.count(),
      prisma.user.count({ where: { role: { code: 'STUDENT' } } }),
      prisma.user.count({ where: { role: { code: 'EMPLOYER' } } }),
      prisma.jobPost.count(),
      prisma.application.count(),
      prisma.employerVerificationRequest.findMany({ where: { submittedAt: since }, select: { submittedAt: true } }),
      prisma.jobPostRevision.findMany({ where: { submittedAt: since }, select: { submittedAt: true } }),
      prisma.report.findMany({ where: { createdAt: since }, select: { createdAt: true } }),
    ]);

  const userDates = (role) => users.filter((u) => !role || u.role.code === role).map((u) => u.createdAt);
  const stat = (key, label, value, dates, url) => {
    const current = dates.filter((d) => d >= spark.start);
    return {
      key,
      label,
      value,
      deltaPct: deltaPct(current.length, dates.length - current.length),
      recent: current.length,
      spark: [...countByPeriod(current, spark).values()],
      url,
    };
  };
  return [
    stat('users', 'Tổng tài khoản', totalUsers, userDates(), '/admin/nguoi-dung'),
    stat('students', 'Sinh viên', students, userDates('STUDENT'), '/admin/nguoi-dung?vai-tro=student'),
    stat('employers', 'Nhà tuyển dụng', employers, userDates('EMPLOYER'), '/admin/nguoi-dung?vai-tro=employer'),
    stat('verificationsPending', 'NTD chờ xác minh', queues.verificationsPending.count, requests.map((r) => r.submittedAt), '/admin/xac-minh'),
    stat('jobs', 'Tổng tin', totalJobs, jobs.map((j) => j.createdAt), '/admin/thong-ke?tab=tin'),
    stat('jobsPending', 'Tin chờ duyệt', queues.jobsPending.count, revisions.map((r) => r.submittedAt), '/admin/kiem-duyet-tin'),
    stat('applications', 'Tổng đơn', totalApplications, applications.map((a) => a.appliedAt), '/admin/thong-ke?tab=ung-tuyen'),
    stat('reportsOpen', 'Báo cáo chưa xử lý', queues.reportsOpen.count, reports.map((r) => r.createdAt), '/admin/bao-cao'),
  ];
};

const buildSeries = async (range) => {
  const period = buildPeriod(isoDatePlus(-(range - 1)), todayIso(), 'day');
  const within = { gte: period.start, lt: period.end };
  const [applications, hired, approvals] = await Promise.all([
    prisma.application.findMany({ where: { appliedAt: within }, select: { appliedAt: true } }),
    prisma.applicationHistory.findMany({ where: { toStatus: 'HIRED', createdAt: within }, select: { createdAt: true } }),
    prisma.jobModerationLog.findMany({ where: { action: 'approve', createdAt: within }, select: { createdAt: true } }),
  ]);
  const a = countByPeriod(applications.map((x) => x.appliedAt), period);
  const h = countByPeriod(hired.map((x) => x.createdAt), period);
  const j = countByPeriod(approvals.map((x) => x.createdAt), period);
  return {
    applicationsDaily: period.periods.map((date) => ({ date, applications: a.get(date), hired: h.get(date) })),
    jobsApprovedDaily: period.periods.map((date) => ({ date, count: j.get(date) })),
  };
};

const buildWorkload = async () => {
  const rows = await prisma.report.groupBy({ by: ['handledById'], where: OPEN_REPORT, _count: { _all: true } });
  const ids = rows.map((r) => r.handledById).filter(Boolean);
  const admins = new Map(
    (
      await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true, email: true } })
    ).map((u) => [u.id, displayNameOf(u)]),
  );
  return rows
    .map((r) => ({
      /** null = chưa có người nhận */
      admin: r.handledById ? { id: r.handledById, name: admins.get(r.handledById) ?? 'Quản trị viên' } : null,
      openReports: r._count._all,
    }))
    .sort((x, y) => Number(Boolean(x.admin)) - Number(Boolean(y.admin)) || y.openReports - x.openReports);
};

/** GET /admin/dashboard?range=7|30|90 */
export const dashboard = async (query = {}) => {
  const range = RANGES.includes(Number(query.range)) ? Number(query.range) : 30;
  const queues = await loadQueues();
  const [stats, series, moderation, adminWorkload] = await Promise.all([
    buildStats(queues),
    buildSeries(range),
    recentModeration(10),
    buildWorkload(),
  ]);
  return {
    range,
    queues,
    queueCounts: toCounts(queues),
    stats,
    statsNote: 'Đường nhỏ: số phát sinh mỗi ngày trong 30 ngày. ▲/▼: số phát sinh trong 30 ngày gần nhất so với 30 ngày trước đó.',
    series,
    recentModeration: moderation,
    adminWorkload,
    updatedAt: new Date().toISOString(),
  };
};
