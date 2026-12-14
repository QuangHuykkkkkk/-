import prisma from '../../config/prisma.js';
import { toCsv } from '../../utils/csv.js';
import { JOB_STATUS_TO_API } from '../../utils/enums.js';
import { notFound, toBool, toId } from '../../utils/http.js';
import { countByPeriod, inPeriod, inPrevious, parsePeriod, presentPeriod, rate } from '../../utils/period.js';
import { STATUS_LABELS } from '../../config/audit.js';
import { ensureProfile } from '../employers/employer.service.js';
import { employerJobStatus } from '../jobs/job.presenter.js';
import {
  APPLICATION_DEFINITIONS,
  avgFirstResponseHours,
  countSteps,
  FUNNEL_NOTE,
  loadApplications,
  loadRespondedOffers,
  offerAcceptRate,
  reachedAt,
  toFunnel,
} from './applicationStats.js';

/**
 * Thống kê tuyển dụng của NTD (Đợt 5 — Bước 4.2). Phạm vi kết thúc ở "Đã tuyển", không có số liệu sau tuyển dụng.
 */

const cardsOf = (applications, offers, range) => {
  const steps = countSteps(applications, range);
  return {
    total: steps.applied,
    reviewing: steps.reviewing,
    interviewing: steps.interviewing,
    offered: steps.offered,
    hired: steps.hired,
    rejected: steps.rejected,
    withdrawn: steps.withdrawn,
    avgFirstResponseHours: avgFirstResponseHours(applications, range),
    offerAcceptRate: offerAcceptRate(offers, range),
  };
};

/** GET /employer/stats?jobId=&from=&to=&groupBy=&compare=1 */
export const stats = async (user, query = {}) => {
  const profile = await ensureProfile(user.id);
  const period = parsePeriod(query);
  const compare = toBool(query.compare);
  const jobs = await prisma.jobPost.findMany({
    where: { employerProfileId: profile.id, OR: [{ publishedAt: { not: null } }, { applications: { some: {} } }] },
    select: { id: true, title: true, status: true, headcount: true, applicationDeadline: true },
    orderBy: { id: 'desc' },
  });
  const jobId = toId(query.jobId);
  if (jobId && !jobs.some((j) => j.id === jobId)) throw notFound('Không tìm thấy tin tuyển dụng');

  // Bảng theo tin luôn tính trên mọi tin; thẻ / phễu / biểu đồ theo phạm vi đang chọn
  const scope = { jobPost: { employerProfileId: profile.id } };
  const start = compare ? period.previous.start : period.start;
  const all = await loadApplications(scope, start, period.end);
  const offers = await loadRespondedOffers(jobId ? { ...scope, jobPostId: jobId } : scope, start, period.end);
  const scoped = jobId ? all.filter((a) => a.jobPostId === jobId) : all;

  const applied = scoped.map((a) => a.appliedAt);
  const current = countByPeriod(applied.filter((d) => inPeriod(d, period)), period);
  const previous = compare ? countByPeriod(applied.filter((d) => inPrevious(d, period)), period, { previous: true }) : null;

  const hiredTotals = new Map(
    (
      await prisma.application.groupBy({
        by: ['jobPostId'],
        where: { ...scope, status: 'HIRED' },
        _count: { _all: true },
      })
    ).map((r) => [r.jobPostId, r._count._all]),
  );

  return {
    period: presentPeriod(period, compare),
    jobId,
    jobOptions: jobs.map((j) => ({ id: j.id, title: j.title, status: employerJobStatus(j) })),
    cards: cardsOf(scoped, offers, period),
    ...(compare && { previous: cardsOf(scoped, offers, period.previous) }),
    funnel: toFunnel(countSteps(scoped, period)),
    funnelNote: FUNNEL_NOTE,
    series: period.periods.map((key) => ({
      period: key,
      applications: current.get(key),
      ...(previous && { previousApplications: previous.get(key) }),
    })),
    byJob: jobs.map((job) => {
      const rows = all.filter((a) => a.jobPostId === job.id);
      const submitted = rows.filter((a) => inPeriod(a.appliedAt, period));
      return {
        jobId: job.id,
        title: job.title || `Tin #${job.id}`,
        status: employerJobStatus(job),
        total: submitted.length,
        interviewing: rows.filter((a) => reachedAt(a, 'interviewing', period)).length,
        offered: rows.filter((a) => reachedAt(a, 'offered', period)).length,
        /** Tổng số đã tuyển của tin tới hiện tại (so với headcount) */
        hired: hiredTotals.get(job.id) ?? 0,
        headcount: job.headcount,
        hireRate: rate(submitted.filter((a) => a.status === 'HIRED').length, submitted.length),
      };
    }),
    definitions: {
      ...APPLICATION_DEFINITIONS,
      byJobHired: 'Tổng số ứng viên đã tuyển của tin tới hiện tại / Số lượng cần tuyển.',
      byJob: 'Tổng đơn, Phỏng vấn, Đề nghị tính trong kỳ đã chọn.',
    },
  };
};

/** GET /employer/stats/export.csv — bảng theo tin */
export const exportByJob = async (user, query) => {
  const { byJob, jobId } = await stats(user, query);
  return toCsv(
    ['Tin', 'Trạng thái', 'Tổng đơn', 'Phỏng vấn', 'Đề nghị', 'Đã tuyển', 'Cần tuyển', 'Tỷ lệ tuyển (%)'],
    byJob
      .filter((j) => !jobId || j.jobId === jobId)
      .map((j) => [j.title, jobStatusLabel(j.status), j.total, j.interviewing, j.offered, j.hired, j.headcount, j.hireRate]),
  );
};

const API_TO_DB = Object.fromEntries(Object.entries(JOB_STATUS_TO_API).map(([db, api]) => [api, db]));
export const jobStatusLabel = (apiStatus) => (apiStatus === 'expired' ? 'Hết hạn' : STATUS_LABELS.job[API_TO_DB[apiStatus]] ?? apiStatus);
