import client from './client';
import unwrap from './unwrap';

/** Trang của tôi (SV) và Tổng quan (NTD) — Đợt 3 — Bước 5 */

/**
 * → { greeting, pendingCount, pendingActions: [{ kind, dueAt, title, subtitle, linkUrl, entityId, quickAction?, interview?, expiringSoon? }],
 *     allDoneMessage, activeApplications, activeApplicationsTotal, upcomingInterviews, completeness: { pct, topMissing, show },
 *     jobsForSchedule, jobsForScheduleQuery }
 */
export const getStudentDashboard = () => client.get('/student/dashboard').then(unwrap);

/**
 * { jobId? } → { verificationStatus, showVerificationBanner, todo: [{ kind, count, label, linkUrl, filter }], emptyTodoMessage,
 *               todayInterviews, funnel: { steps, rejected, withdrawn, note, jobId }, funnelJobOptions, openJobs }
 */
export const getEmployerDashboard = (jobId) => client.get('/employer/dashboard', { params: jobId ? { jobId } : undefined }).then(unwrap);
