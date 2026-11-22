import prisma from '../config/prisma.js';
import { HIRING_CONFIG } from '../config/hiring.js';
import { DIGEST_HOUR } from '../config/notifications.js';
import { dateOnlyToDb, isoDatePlus, todayIso } from '../utils/date.js';
import { formatDateVn, formatRangeVn, addMinutes, vnParts, vnStartOfDay } from '../utils/vnTime.js';
import { jobSlug } from '../modules/jobs/job.presenter.js';
import { expireOverdueOffers } from '../modules/offers/offer.service.js';
import { sendEmail } from './emailService.js';
import { escapeHtml, renderEmail } from './emailTemplates.js';
import { purgeIdempotencyRecords } from './idempotency.js';
import { createNotification, notificationEmailsEnabled, sendEmailJobs } from './notifier.js';

/**
 * Tác vụ định kỳ (Đợt 3): hết hạn đề nghị, nhắc đề nghị sắp hết hạn, nhắc phỏng vấn 24 giờ trước,
 * việc đã lưu sắp hết hạn / đã đóng, email "đơn mới" gộp theo ngày cho NTD.
 * Mỗi nhắc nhở có dedupeKey → chạy lại nhiều lần không gửi trùng.
 */

const HOUR = 3_600_000;

const notify = async (input) => {
  const result = await createNotification(prisma, input);
  if (result?.emailJob) await sendEmailJobs([result.emailJob]);
  return Boolean(result);
};

/** Đề nghị còn dưới 24 giờ → nhắc SV */
export const remindExpiringOffers = async (now = new Date()) => {
  const offers = await prisma.jobOffer.findMany({
    where: { status: 'PENDING', expiresAt: { gt: now, lte: new Date(now.getTime() + HIRING_CONFIG.expiringHours * HOUR) } },
    include: { application: { select: { studentProfile: { select: { userId: true } }, jobPost: { select: { employerProfile: { select: { companyName: true } } } } } } },
  });
  let sent = 0;
  for (const o of offers) {
    const ok = await notify({
      userId: o.application.studentProfile.userId,
      type: 'offer.expiring',
      title: `Đề nghị sắp hết hạn phản hồi: ${o.positionTitle}`,
      body: `Đề nghị từ ${o.application.jobPost.employerProfile.companyName} hết hạn lúc ${vnParts(o.expiresAt).hhmm} ngày ${formatDateVn(o.expiresAt)}.`,
      linkUrl: `/sinh-vien/de-nghi/${o.id}`,
      dedupeKey: `offer.expiring:${o.id}`,
    });
    if (ok) sent += 1;
  }
  return sent;
};

/** Phỏng vấn trong 24 giờ tới → nhắc SV + NTD (khoá theo giờ hẹn: đổi giờ thì nhắc lại) */
export const remindInterviews = async (now = new Date()) => {
  const rows = await prisma.interview.findMany({
    where: { status: { in: ['SCHEDULED', 'CONFIRMED'] }, scheduledAt: { gt: now, lte: new Date(now.getTime() + 24 * HOUR) } },
    include: {
      application: {
        select: {
          id: true,
          profileSnapshot: true,
          studentProfile: { select: { userId: true } },
          jobPost: { select: { title: true, employerProfile: { select: { userId: true, companyName: true } } } },
        },
      },
    },
  });
  let sent = 0;
  for (const i of rows) {
    const when = formatRangeVn(i.scheduledAt, addMinutes(i.scheduledAt, i.durationMinutes));
    const key = `interview.reminder:${i.id}:${i.scheduledAt.getTime()}`;
    const name = i.application.profileSnapshot?.fullName || 'ứng viên';
    if (
      await notify({
        userId: i.application.studentProfile.userId,
        type: 'interview.reminder',
        title: `Nhắc lịch phỏng vấn: ${i.application.jobPost.title}`,
        body: `Bạn có lịch phỏng vấn với ${i.application.jobPost.employerProfile.companyName} lúc ${when}.`,
        linkUrl: '/sinh-vien/lich-phong-van',
        dedupeKey: key,
      })
    ) sent += 1;
    if (
      await notify({
        userId: i.application.jobPost.employerProfile.userId,
        type: 'interview.reminder',
        title: `Nhắc lịch phỏng vấn với ${name}`,
        body: `"${i.application.jobPost.title}" — ${when}.`,
        linkUrl: `/ntd/ung-vien/${i.application.id}`,
        dedupeKey: key,
      })
    ) sent += 1;
  }
  return sent;
};

/** Việc đã lưu sắp hết hạn (≤ 3 ngày, chưa ứng tuyển) và việc đã lưu vừa đóng */
export const remindSavedJobs = async (now = new Date()) => {
  const today = todayIso();
  const closing = await prisma.savedJob.findMany({
    where: {
      jobPost: {
        status: 'PUBLISHED',
        applicationDeadline: { gte: dateOnlyToDb(today), lte: dateOnlyToDb(isoDatePlus(HIRING_CONFIG.savedJobClosingDays)) },
      },
    },
    include: { studentProfile: { select: { userId: true } }, jobPost: { select: { id: true, title: true, applicationDeadline: true } } },
    take: 2000,
  });
  const closed = await prisma.savedJob.findMany({
    where: {
      OR: [
        { jobPost: { status: { in: ['CLOSED', 'HIDDEN'] }, closedAt: { gte: new Date(now.getTime() - 3 * 24 * HOUR) } } },
        { jobPost: { status: 'PUBLISHED', applicationDeadline: { lt: dateOnlyToDb(today), gte: dateOnlyToDb(isoDatePlus(-2)) } } },
      ],
    },
    include: { studentProfile: { select: { userId: true } }, jobPost: { select: { id: true, title: true } } },
    take: 2000,
  });
  const applied = new Set(
    (
      await prisma.application.findMany({
        where: { activeSlot: 1, jobPostId: { in: closing.map((s) => s.jobPostId) } },
        select: { jobPostId: true, studentProfileId: true },
      })
    ).map((a) => `${a.studentProfileId}:${a.jobPostId}`),
  );
  let sent = 0;
  for (const s of closing) {
    if (applied.has(`${s.studentProfileId}:${s.jobPostId}`)) continue;
    const ok = await notify({
      userId: s.studentProfile.userId,
      type: 'saved_job.closing',
      title: `Việc đã lưu sắp hết hạn: ${s.jobPost.title}`,
      body: `Hạn nộp hồ sơ: ${formatDateVn(s.jobPost.applicationDeadline.toISOString().slice(0, 10))}. Ứng tuyển ngay kẻo lỡ!`,
      linkUrl: `/viec-lam/${jobSlug(s.jobPost.title)}-${s.jobPost.id}`,
      dedupeKey: `saved_job.closing:${s.jobPost.id}`,
    });
    if (ok) sent += 1;
  }
  for (const s of closed) {
    const ok = await notify({
      userId: s.studentProfile.userId,
      type: 'saved_job.closed',
      title: `Việc đã lưu đã ngừng nhận hồ sơ: ${s.jobPost.title}`,
      body: 'Tin này không còn nhận hồ sơ. Xem các việc tương tự trên trang Tìm việc.',
      linkUrl: '/sinh-vien/viec-da-luu',
      dedupeKey: `saved_job.closed:${s.jobPost.id}`,
    });
    if (ok) sent += 1;
  }
  return sent;
};

/** Email "đơn ứng tuyển mới" gộp theo ngày: gửi từ DIGEST_HOUR giờ VN cho các đơn của những ngày trước */
export const sendDailyDigests = async (now = new Date()) => {
  if (vnParts(now).hour < DIGEST_HOUR) return 0;
  const pending = await prisma.notification.findMany({
    where: { digestPending: true, createdAt: { lt: vnStartOfDay(now) } },
    include: { user: { select: { email: true, status: true, employerProfile: { select: { companyName: true } } } } },
    orderBy: { createdAt: 'asc' },
    take: 2000,
  });
  const byUser = new Map();
  pending.forEach((n) => {
    if (!byUser.has(n.userId)) byUser.set(n.userId, []);
    byUser.get(n.userId).push(n);
  });
  let sent = 0;
  for (const [userId, items] of byUser) {
    const user = items[0].user;
    const ids = items.map((n) => n.id);
    // Đánh dấu trước để hai tiến trình không gửi trùng
    const { count } = await prisma.notification.updateMany({ where: { id: { in: ids }, digestPending: true }, data: { digestPending: false } });
    if (!count || !user.email || user.status === 'LOCKED' || !notificationEmailsEnabled()) continue;
    const rows = items
      .map((n) => `<tr><td style="padding:10px 16px;border-bottom:1px solid #e5e7eb;font-family:Arial,sans-serif;font-size:14px;color:#374151;">${escapeHtml(n.content || n.title)}</td></tr>`)
      .join('');
    try {
      await sendEmail({
        to: user.email,
        subject: `${items.length} đơn ứng tuyển mới`,
        html: renderEmail('digest', {
          title: 'Đơn ứng tuyển mới',
          tenNTD: user.employerProfile?.companyName || '',
          ngay: formatDateVn(items[0].createdAt),
          soDon: items.length,
          danhSach: rows,
          linkUrl: '/ntd',
          role: 'employer',
        }),
        devPreview: `digest ${items.length} đơn`,
      });
      await prisma.notification.updateMany({ where: { id: { in: ids } }, data: { emailedAt: new Date() } });
      sent += 1;
    } catch (error) {
      console.error(`❌ Gửi email gộp thất bại (user ${userId}): ${error.message}`);
    }
  }
  return sent;
};

/** Chạy tất cả tác vụ một lượt (lỗi một tác vụ không chặn tác vụ khác) */
export const runMaintenance = async (now = new Date()) => {
  const tasks = {
    expiredOffers: () => expireOverdueOffers(),
    expiringOffers: () => remindExpiringOffers(now),
    interviewReminders: () => remindInterviews(now),
    savedJobs: () => remindSavedJobs(now),
    digests: () => sendDailyDigests(now),
    idempotency: async () => (await purgeIdempotencyRecords()).count,
  };
  const result = {};
  for (const [name, task] of Object.entries(tasks)) {
    try {
      result[name] = await task();
    } catch (error) {
      result[name] = null;
      console.error(`❌ Tác vụ định kỳ "${name}" lỗi: ${error.message}`);
    }
  }
  return result;
};

/** Bắt đầu chạy định kỳ (mặc định mỗi 60 giây). Tắt bằng SCHEDULER_ENABLED=false */
export const startScheduler = ({ intervalMs = Number(process.env.SCHEDULER_INTERVAL_MS) || 60_000 } = {}) => {
  if (process.env.SCHEDULER_ENABLED === 'false') return null;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runMaintenance();
    } finally {
      running = false;
    }
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  setTimeout(tick, 5_000).unref?.();
  return timer;
};
