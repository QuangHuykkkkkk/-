import prisma from '../config/prisma.js';
import { NOTIFICATION_TYPES, typeConfigFor } from '../config/notifications.js';
import { isUniqueViolation } from '../utils/http.js';
import { sendEmail } from './emailService.js';
import { renderEmail } from './emailTemplates.js';

/**
 * Tạo thông báo trong hệ thống + gửi email theo cài đặt của người nhận (Đợt 3 — Bước 4).
 *
 * Dùng trong transaction:
 *   const outbox = createOutbox();
 *   await prisma.$transaction(async (tx) => { ...; await outbox.notify(tx, {...}); });
 *   outbox.flush(); // gửi email SAU khi transaction thành công (không chặn response)
 */

const ROLE_OF = { STUDENT: 'student', EMPLOYER: 'employer', ADMIN: 'admin' };

/** Người nhận có bật email loại này không (bắt buộc → luôn bật) */
export const emailEnabledFor = (type, role, pref) => {
  const cfg = typeConfigFor(type, role);
  if (!cfg) return false;
  if (cfg.locked) return true;
  return pref ? pref.emailEnabled : cfg.email;
};

const clip = (text, max) => (text ? String(text).slice(0, max) : null);

/**
 * Ghi 1 thông báo.
 * @param {object} db     prisma hoặc tx
 * @param {object} input  { userId, type, title, body, linkUrl, dedupeKey?, email?: { template?, vars? } }
 * @returns {Promise<{ notification, emailJob } | null>} null khi trùng dedupeKey
 */
export const createNotification = async (db, input) => {
  const user = await db.user.findUnique({
    where: { id: input.userId },
    select: { id: true, email: true, fullName: true, status: true, role: { select: { code: true } } },
  });
  if (!user) return null;
  const role = ROLE_OF[user.role.code];
  const cfg = typeConfigFor(input.type, role);
  const pref = cfg
    ? await db.notificationPreference.findUnique({ where: { userId_type: { userId: user.id, type: input.type } } })
    : null;
  const wantsEmail = user.status !== 'LOCKED' && emailEnabledFor(input.type, role, pref);
  const digest = wantsEmail && Boolean(cfg?.digest);

  if (input.dedupeKey) {
    const existing = await db.notification.findUnique({ where: { userId_dedupeKey: { userId: user.id, dedupeKey: input.dedupeKey } } });
    if (existing) return null;
  }

  let notification;
  try {
    notification = await db.notification.create({
      data: {
        userId: user.id,
        type: input.type,
        title: clip(input.title, 200) ?? '',
        content: clip(input.body, 1000),
        link: clip(input.linkUrl, 500),
        dedupeKey: input.dedupeKey ?? null,
        digestPending: digest,
      },
    });
  } catch (error) {
    if (input.dedupeKey && isUniqueViolation(error)) return null;
    throw error;
  }

  const emailJob =
    wantsEmail && !digest && user.email
      ? {
          notificationId: notification.id,
          to: user.email,
          subject: input.email?.subject ?? input.title,
          template: input.email?.template ?? NOTIFICATION_TYPES[input.type]?.template ?? 'generic',
          vars: {
            title: input.title,
            tenNguoiNhan: user.fullName || '',
            noiDung: input.body ?? '',
            ...(input.email?.vars ?? {}),
            linkUrl: input.linkUrl,
            role,
          },
        }
      : null;
  return { notification, emailJob };
};

/** NOTIFICATION_EMAILS=false → chỉ tạo thông báo trong hệ thống, không gửi email (dùng khi chạy test) */
export const notificationEmailsEnabled = () => process.env.NOTIFICATION_EMAILS !== 'false';

/** Gửi email đã xếp hàng; lỗi chỉ ghi log, không ảnh hưởng thao tác chính */
export const sendEmailJobs = async (jobs) => {
  if (!notificationEmailsEnabled()) return;
  for (const job of jobs) {
    try {
      await sendEmail({ to: job.to, subject: job.subject, html: renderEmail(job.template, job.vars), devPreview: job.template });
      if (job.notificationId) {
        await prisma.notification.update({ where: { id: job.notificationId }, data: { emailedAt: new Date() } }).catch(() => {});
      }
    } catch (error) {
      console.error(`❌ Gửi email thông báo thất bại (${job.template} → ${job.to}): ${error.message}`);
    }
  }
};

export const createOutbox = () => {
  const jobs = [];
  return {
    /** Ghi thông báo trong transaction, email để gửi sau */
    notify: async (db, input) => {
      const result = await createNotification(db, input);
      if (result?.emailJob) jobs.push(result.emailJob);
      return result?.notification ?? null;
    },
    /** Gửi email (không chờ). Trả Promise để test có thể await */
    flush: () => {
      const pending = jobs.splice(0);
      if (!pending.length) return Promise.resolve();
      return sendEmailJobs(pending);
    },
  };
};

/** Gửi ngay một thông báo (ngoài transaction) */
export const notifyNow = async (input) => {
  const outbox = createOutbox();
  const notification = await outbox.notify(prisma, input);
  outbox.flush();
  return notification;
};
