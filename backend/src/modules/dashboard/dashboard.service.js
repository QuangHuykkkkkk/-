import { HIRING_CONFIG } from '../../config/hiring.js';
import { daysUntil, dbToDateOnly, isoDatePlus, todayIso } from '../../utils/date.js';
import { EMPLOYER_STATUS_TO_API, JOB_STATUS_TO_API } from '../../utils/enums.js';
import { toId } from '../../utils/http.js';
import { addDays, addMinutes, formatRangeVn, vnDateTime, vnParts, vnStartOfDay } from '../../utils/vnTime.js';
import { endsAtOf, isExpiringSoon } from '../applications/hiring.js';
import * as studentApplicationService from '../applications/studentApplication.service.js';
import { employerActor } from '../applications/employerApplication.service.js';
import * as interviewService from '../interviews/interview.service.js';
import * as interviewRepo from '../interviews/interview.repository.js';
import * as jobService from '../jobs/job.service.js';
import { jobSlug } from '../jobs/job.presenter.js';
import { expireOverdueOffers } from '../offers/offer.service.js';
import { computeCompleteness, loadFullProfile, presentSlots } from '../students/student.service.js';
import * as repo from './dashboard.repository.js';

/**
 * Trang của tôi (SV) và Tổng quan (NTD) — khối "Cần xử lý" (Đợt 3 — Bước 5).
 * Mỗi mục có linkUrl tới đúng danh sách đã lọc sẵn (tham số query giống API danh sách).
 */

const HOUR = 3_600_000;

// ---------------- Sinh viên ----------------

/** Khung lịch rảnh → tham số slots của /jobs ("1@18:00-22:00,…") */
const slotsParam = (availability) => availability.map((s) => `${s.dayOfWeek}@${s.start}-${s.end}`).join(',');

/**
 * GET /student/dashboard
 * pendingActions.kind: interview_confirm | offer_respond | interview_soon | saved_expiring (sắp theo dueAt gần nhất)
 */
export const studentDashboard = async (user) => {
  const full = await loadFullProfile(user.id);
  const now = new Date();
  await expireOverdueOffers({ application: { studentProfileId: full.id } });

  const [interviews, offers, saved, activeJobIds, apps] = await Promise.all([
    interviewService.studentInterviewsOf(full.id),
    repo.pendingOffersOfStudent(full.id, now),
    repo.savedJobsClosing(full.id, todayIso(), isoDatePlus(HIRING_CONFIG.savedJobClosingDays)),
    repo.activeJobIdsOfStudent(full.id),
    studentApplicationService.list(user, { tab: 'active', pageSize: 3 }),
  ]);

  const pendingActions = [];
  const soonLimit = new Date(now.getTime() + 24 * HOUR);
  interviews.forEach(({ raw, item }) => {
    if (raw.status === 'SCHEDULED' && raw.scheduledAt > now) {
      pendingActions.push({
        kind: 'interview_confirm',
        dueAt: raw.scheduledAt,
        title: 'Xác nhận lịch phỏng vấn',
        subtitle: `${item.job.title} · ${formatRangeVn(raw.scheduledAt, endsAtOf(raw))}`,
        linkUrl: '/sinh-vien/lich-phong-van',
        entityId: raw.id,
        quickAction: { type: 'confirm_interview', method: 'POST', apiPath: `/student/interviews/${raw.id}/confirm` },
        interview: item,
      });
    } else if (['CONFIRMED', 'RESCHEDULE_REQUESTED'].includes(raw.status) && raw.scheduledAt > now && raw.scheduledAt <= soonLimit) {
      pendingActions.push({
        kind: 'interview_soon',
        dueAt: raw.scheduledAt,
        title: 'Phỏng vấn trong 24 giờ tới',
        subtitle: `${item.job.title} · ${formatRangeVn(raw.scheduledAt, endsAtOf(raw))}`,
        linkUrl: '/sinh-vien/lich-phong-van',
        entityId: raw.id,
        quickAction:
          raw.mode === 'ONLINE'
            ? { type: 'join_meeting', url: raw.meetingUrl, opensAt: item.joinWindow?.opensAt, closesAt: item.joinWindow?.closesAt }
            : { type: 'directions', url: item.mapUrl },
        interview: item,
      });
    }
  });
  offers.forEach((o) => {
    pendingActions.push({
      kind: 'offer_respond',
      dueAt: o.expiresAt,
      title: 'Đề nghị nhận việc chờ bạn phản hồi',
      subtitle: `${o.positionTitle || o.application.jobPost.title} · ${o.application.jobPost.employerProfile.companyName}`,
      linkUrl: `/sinh-vien/de-nghi/${o.id}`,
      entityId: o.id,
      expiringSoon: isExpiringSoon(o.expiresAt, now),
      quickAction: { type: 'open', url: `/sinh-vien/de-nghi/${o.id}` },
    });
  });
  saved
    .filter((s) => !activeJobIds.includes(s.jobPostId))
    .forEach((s) => {
      const deadline = dbToDateOnly(s.jobPost.applicationDeadline);
      const url = `/viec-lam/${jobSlug(s.jobPost.title)}-${s.jobPost.id}/ung-tuyen`;
      pendingActions.push({
        kind: 'saved_expiring',
        dueAt: addDays(vnDateTime(deadline), 1),
        title: 'Việc đã lưu sắp hết hạn',
        subtitle: `${s.jobPost.title} · còn ${daysUntil(deadline)} ngày`,
        linkUrl: url,
        entityId: s.jobPost.id,
        quickAction: { type: 'apply', url },
      });
    });
  pendingActions.sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));

  const weekLimit = addDays(now, 7);
  const upcomingInterviews = interviews
    .filter(({ raw }) => raw.status !== 'CANCELLED' && raw.scheduledAt > now && raw.scheduledAt <= weekLimit && !['COMPLETED', 'NO_SHOW'].includes(raw.status))
    .map(({ item }) => item);

  const completeness = computeCompleteness(full);
  const availability = presentSlots(full.availabilities);
  let jobsForSchedule = [];
  if (availability.length) {
    const found = await jobService.search({ slots: slotsParam(availability), pageSize: 12 });
    jobsForSchedule = found.items.filter((j) => !activeJobIds.includes(j.id)).slice(0, 4);
  }

  return {
    greeting: { name: full.user.fullName || '' },
    pendingCount: pendingActions.length,
    pendingActions,
    allDoneMessage: pendingActions.length ? null : 'Bạn đã xử lý hết. Tìm thêm việc?',
    activeApplications: apps.items,
    activeApplicationsTotal: apps.total,
    upcomingInterviews,
    completeness: {
      pct: completeness.pct,
      topMissing: completeness.missing[0] ?? null,
      show: completeness.pct < 80,
    },
    jobsForSchedule,
    jobsForScheduleQuery: availability.length ? { 'khop-lich': 1, 'sap-xep': 'moi' } : null,
  };
};

// ---------------- Nhà tuyển dụng ----------------

const STEP_ORDER = ['SUBMITTED', 'REVIEWING', 'INTERVIEWING', 'OFFERED', 'HIRED'];

/** Phễu: số đơn đã TỪNG đạt từng bước (theo lịch sử) */
const buildFunnel = (applications) => {
  const reached = { applied: 0, reviewing: 0, interviewing: 0, offered: 0, hired: 0 };
  let rejected = 0;
  let withdrawn = 0;
  applications.forEach((a) => {
    const seen = new Set([...a.histories.map((h) => (h.toStatus === 'SHORTLISTED' ? 'REVIEWING' : h.toStatus)), a.status, 'SUBMITTED']);
    if (seen.has('OFFER_DECLINED')) seen.add('OFFERED');
    const maxIndex = Math.max(...[...seen].map((s) => STEP_ORDER.indexOf(s)));
    reached.applied += 1;
    if (maxIndex >= 1) reached.reviewing += 1;
    if (seen.has('INTERVIEWING')) reached.interviewing += 1;
    if (maxIndex >= 3) reached.offered += 1;
    if (seen.has('HIRED')) reached.hired += 1;
    if (a.status === 'REJECTED') rejected += 1;
    if (a.status === 'WITHDRAWN') withdrawn += 1;
  });
  const keys = Object.keys(reached);
  const rate = (from, to) => (from ? Math.round((to / from) * 1000) / 10 : null);
  return {
    ...reached,
    rejected,
    withdrawn,
    steps: keys.map((key, i) => ({
      key,
      count: reached[key],
      pctOfApplied: rate(reached.applied, reached[key]),
      /** Tỷ lệ chuyển sang bước sau */
      conversionToNext: i < keys.length - 1 ? rate(reached[key], reached[keys[i + 1]]) : null,
    })),
    note: 'Tỷ lệ = số đơn đã từng đạt bước sau / số đơn đã từng đạt bước này',
  };
};

/**
 * GET /employer/dashboard?jobId=
 * todo.kind: new_applications | reschedule_requests | interviews_today | missing_results | offers_expiring | jobs_need_changes | jobs_expiring
 */
export const employerDashboard = async (user, query = {}) => {
  const { profile } = await employerActor(user);
  const now = new Date();
  await expireOverdueOffers({ application: { jobPost: { employerProfileId: profile.id } } });
  const jobs = await repo.employerJobs(profile.id);
  const openJobs = jobs.filter((j) => j.status === 'PUBLISHED');
  const applications = jobs.length ? await repo.applicationsOfJobs(jobs.map((j) => j.id)) : [];
  const byJob = new Map(jobs.map((j) => [j.id, []]));
  applications.forEach((a) => byJob.get(a.jobPostId)?.push(a));

  const [needs, offersExpiring, upcoming] = await Promise.all([
    interviewService.needsActionFor(profile.id, now),
    repo.offersExpiringOfEmployer(profile.id, now, new Date(now.getTime() + HIRING_CONFIG.expiringHours * HOUR)),
    interviewRepo.listEmployerInterviews({
      status: { not: 'CANCELLED' },
      scheduledAt: { gte: vnStartOfDay(now), lt: vnStartOfDay(now, 2) },
      application: { jobPost: { employerProfileId: profile.id } },
    }),
  ]);

  const todo = [];
  jobs.forEach((job) => {
    const unseen = byJob.get(job.id).filter((a) => !a.employerSeenAt && a.status === 'SUBMITTED').length;
    if (unseen) {
      todo.push({
        kind: 'new_applications',
        count: unseen,
        label: `${job.title}: ${unseen} đơn mới`,
        linkUrl: `/ntd/tin/${job.id}/ung-vien?status=applied&unseen=1`,
        filter: { jobId: job.id, status: 'applied', unseen: true },
      });
    }
  });
  const push = (kind, count, label, linkUrl, filter) => count && todo.push({ kind, count, label, linkUrl, filter });
  const todayIsoVn = vnParts(now).isoDate;
  const todayCount = upcoming.filter((i) => vnParts(i.scheduledAt).isoDate === todayIsoVn).length;
  push('reschedule_requests', needs.rescheduleRequests.length, `${needs.rescheduleRequests.length} yêu cầu đổi giờ phỏng vấn`, '/ntd/lich-phong-van?needsAction=reschedule', { needsAction: 'reschedule' });
  push('interviews_today', todayCount, `${todayCount} buổi phỏng vấn hôm nay`, `/ntd/lich-phong-van?from=${todayIsoVn}&to=${todayIsoVn}`, { from: todayIsoVn, to: todayIsoVn });
  push('missing_results', needs.missingResults.length, `${needs.missingResults.length} buổi phỏng vấn chưa ghi kết quả`, '/ntd/lich-phong-van?needsAction=result', { needsAction: 'result' });
  push('offers_expiring', offersExpiring, `${offersExpiring} đề nghị sắp hết hạn (dưới ${HIRING_CONFIG.expiringHours} giờ)`, '/ntd/de-nghi?tab=pending', { tab: 'pending' });
  const needChanges = jobs.filter((j) => ['CHANGES_REQUESTED', 'REJECTED'].includes(j.status));
  push('jobs_need_changes', needChanges.length, `${needChanges.length} tin cần chỉnh sửa hoặc bị từ chối`, '/ntd/tin?status=changes_requested,rejected', { status: ['changes_requested', 'rejected'] });
  const lastDay = isoDatePlus(HIRING_CONFIG.jobExpiringDays);
  const expiring = openJobs.filter((j) => {
    const d = dbToDateOnly(j.applicationDeadline);
    return d && d >= todayIso() && d <= lastDay;
  });
  push('jobs_expiring', expiring.length, `${expiring.length} tin sắp hết hạn nhận hồ sơ (≤ ${HIRING_CONFIG.jobExpiringDays} ngày)`, '/ntd/tin?status=open&expiring=1', { status: 'open', expiring: true });

  // Phễu: mặc định tất cả tin đang tuyển
  const jobId = toId(query.jobId);
  const funnelJobIds = jobId && byJob.has(jobId) ? [jobId] : openJobs.map((j) => j.id);
  const funnelApps = funnelJobIds.flatMap((id) => byJob.get(id) ?? []);

  return {
    verificationStatus: EMPLOYER_STATUS_TO_API[profile.verificationStatus],
    showVerificationBanner: profile.verificationStatus !== 'VERIFIED',
    todo,
    emptyTodoMessage: todo.length ? null : 'Không có việc tồn đọng',
    todayInterviews: upcoming.map((i) => ({
      id: i.id,
      applicationId: i.applicationId,
      day: vnParts(i.scheduledAt).isoDate === todayIsoVn ? 'today' : 'tomorrow',
      startsAt: i.scheduledAt,
      endsAt: addMinutes(i.scheduledAt, i.durationMinutes),
      status: i.status.toLowerCase(),
      mode: i.mode === 'ONLINE' ? 'online' : 'onsite',
      meetingUrl: i.meetingUrl,
      locationAddress: i.location,
      roundNo: i.roundNo,
      candidate: { applicationId: i.application.id, name: i.application.profileSnapshot?.fullName || '' },
      job: { id: i.application.jobPost.id, title: i.application.jobPost.title },
      needsResult: endsAtOf(i) <= now && ['SCHEDULED', 'CONFIRMED', 'RESCHEDULE_REQUESTED'].includes(i.status),
    })),
    funnel: { jobId: funnelJobIds.length === 1 && jobId ? jobId : null, ...buildFunnel(funnelApps) },
    funnelJobOptions: openJobs.map((j) => ({ id: j.id, title: j.title })),
    openJobs: openJobs.map((j) => {
      const apps = byJob.get(j.id);
      const deadline = dbToDateOnly(j.applicationDeadline);
      return {
        id: j.id,
        title: j.title,
        status: JOB_STATUS_TO_API[j.status],
        newCount: apps.filter((a) => !a.employerSeenAt && a.status === 'SUBMITTED').length,
        totalCount: apps.length,
        hiredCount: apps.filter((a) => a.status === 'HIRED').length,
        headcount: j.headcount,
        deadline,
        daysLeft: deadline ? daysUntil(deadline) : null,
      };
    }),
  };
};
