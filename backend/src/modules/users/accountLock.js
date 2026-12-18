import { EMPLOYER_INACTIVE_REASON, LOCK_CONFIG } from '../../config/reports.js';
import { statusChange, writeAudit } from '../../services/audit.js';
import ApiError from '../../utils/ApiError.js';
import { OPEN_INTERVIEW_STATUSES } from '../../utils/enums.js';
import { trimText } from '../../utils/text.js';
import { cancelUpcomingInterviews, revokeOpenOffers } from '../applications/hiringShutdown.js';
import * as jobRepo from '../jobs/job.repository.js';
import { hideJob, LIVE_STATUSES } from '../jobs/takedown.js';

/**
 * Khoá / mở khoá tài khoản (Đợt 4 — Bước 2.3) — dùng chung cho trang Người dùng và kết luận báo cáo.
 * Không xoá dữ liệu: lịch sử ứng tuyển, kiểm duyệt, nhật ký đều giữ nguyên.
 */

export const LOCK_FIXED_NOTE = 'Lịch sử ứng tuyển và dữ liệu kiểm duyệt được giữ nguyên';
/** Đơn còn trong quá trình xử lý (chưa có kết quả) */
const IN_PROGRESS = ['SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED'];
/** Khoá NTD có thể ẩn nhiều tin, báo nhiều sinh viên → cho transaction nhiều thời gian hơn mặc định (5 giây) */
export const LOCK_TX_OPTIONS = Object.freeze({ maxWait: 5000, timeout: 60_000 });

const applicationScope = (user) =>
  user.role === 'EMPLOYER'
    ? { jobPost: { employerProfile: { userId: user.id } } }
    : { studentProfile: { userId: user.id } };

/** Ảnh hưởng khi khoá (xem trước) */
export const lockImpactOf = async (db, user, now = new Date()) => {
  const employer = user.role === 'EMPLOYER';
  const scope = applicationScope(user);
  const [liveJobs, pendingJobs, activeApplications, upcomingInterviews, openOffers] = await Promise.all([
    employer ? db.jobPost.count({ where: { employerProfile: { userId: user.id }, status: { in: LIVE_STATUSES } } }) : 0,
    employer ? db.jobPost.count({ where: { employerProfile: { userId: user.id }, status: 'PENDING' } }) : 0,
    db.application.count({ where: { ...scope, status: { in: IN_PROGRESS } } }),
    db.interview.count({ where: { status: { in: OPEN_INTERVIEW_STATUSES }, scheduledAt: { gt: now }, application: scope } }),
    db.jobOffer.count({ where: { status: 'PENDING', expiresAt: { gt: now }, application: scope } }),
  ]);
  const notes = employer
    ? [
        ...(pendingJobs ? [`${pendingJobs} tin đang chờ duyệt sẽ không được duyệt cho tới khi mở khoá`] : []),
        'Đơn ứng tuyển được giữ nguyên, sinh viên vẫn xem được đơn của mình',
        LOCK_FIXED_NOTE,
      ]
    : ['Đơn ứng tuyển, lịch phỏng vấn và đề nghị được giữ nguyên nhưng sinh viên không đăng nhập được', LOCK_FIXED_NOTE];
  return { role: user.role.toLowerCase(), hiddenJobs: liveJobs, pendingJobs, activeApplications, upcomingInterviews, openOffers, notes };
};

export const lockTargetError = (target, adminId) => {
  if (target.id === adminId) return new ApiError(403, 'FORBIDDEN', 'Bạn không thể khoá tài khoản của chính mình');
  if (target.role === 'ADMIN') return new ApiError(403, 'FORBIDDEN', 'Không thể khoá tài khoản quản trị viên');
  return null;
};

/** Kiểm tra dữ liệu khoá. @returns {{ data?: { reason, publicMessage }, fields, emailMismatch }} */
export const parseLockInput = (body, target) => {
  const fields = {};
  const reason = trimText(body?.reason);
  const publicMessage = trimText(body?.publicMessage) || reason;
  if (!reason) fields.reason = 'Vui lòng nhập lý do khoá';
  else if (reason.length > LOCK_CONFIG.reasonMax) fields.reason = `Lý do tối đa ${LOCK_CONFIG.reasonMax} ký tự`;
  if (publicMessage.length > LOCK_CONFIG.publicMessageMax) {
    fields.publicMessage = `Nội dung hiển thị cho người dùng tối đa ${LOCK_CONFIG.publicMessageMax} ký tự`;
  }
  const emailMismatch = trimText(body?.confirmEmail).toLowerCase() !== target.email.toLowerCase();
  return { data: { reason, publicMessage }, fields, emailMismatch };
};

export const emailMismatchError = () =>
  new ApiError(422, 'EMAIL_MISMATCH', 'Email nhập lại không khớp với tài khoản', {
    fields: { confirmEmail: 'Email nhập lại không khớp với tài khoản' },
  });

/**
 * Khoá tài khoản trong transaction của nơi gọi.
 * @param {{ target, admin: {id, name}, reason, publicMessage, reportId?, outbox, now? }} input  target: user kèm role
 */
export const lockAccount = async (tx, { target, admin, reason, publicMessage, reportId = null, outbox, now = new Date() }) => {
  const { count } = await tx.user.updateMany({
    where: { id: target.id, status: target.status, NOT: { status: 'LOCKED' } },
    data: { status: 'LOCKED', lockedReason: publicMessage },
  });
  if (!count) throw new ApiError(409, 'STATUS_CHANGED', 'Trạng thái tài khoản vừa thay đổi, vui lòng tải lại');
  await tx.refreshToken.updateMany({ where: { userId: target.id, revokedAt: null }, data: { revokedAt: now } });
  await tx.accountStatusHistory.create({
    data: {
      userId: target.id,
      fromStatus: target.status,
      toStatus: 'LOCKED',
      reason,
      publicMessage,
      actorId: admin.id,
      actorName: admin.name,
      reportId,
      createdAt: now,
    },
  });

  const effects = { hiddenJobs: 0, cancelledInterviews: 0, revokedOffers: 0 };
  if (target.role === 'EMPLOYER') {
    const jobs = await tx.jobPost.findMany({
      where: { employerProfile: { userId: target.id }, status: { in: LIVE_STATUSES } },
      include: { revisions: jobRepo.jobInclude.revisions, employerProfile: { select: { userId: true } } },
    });
    for (const job of jobs) {
      await hideJob(tx, job, {
        admin,
        reason: 'Tin bị ẩn do tài khoản nhà tuyển dụng bị khoá',
        outbox,
        now,
        logAction: 'lock_hide',
        notifyEmployer: false,
      });
    }
    effects.hiddenJobs = jobs.length;
    const stop = { reason: EMPLOYER_INACTIVE_REASON, outbox, now };
    effects.cancelledInterviews = await cancelUpcomingInterviews(tx, applicationScope(target), stop);
    effects.revokedOffers = await revokeOpenOffers(tx, applicationScope(target), stop);
  }

  await writeAudit(tx, {
    action: 'account.locked',
    entity: { type: 'user', id: target.id, label: target.email },
    changes: [statusChange('user', target.status, 'LOCKED')],
    metadata: { reason, publicMessage, reportId, ...(target.role === 'EMPLOYER' && effects) },
  });
  return effects;
};

/** Mở khoá: tin từng bị ẩn do khoá chuyển về "Cần chỉnh sửa" để NTD gửi duyệt lại (không tự hiện) */
export const unlockAccount = async (tx, { target, admin, reason, outbox, now = new Date() }) => {
  const to = target.emailVerifiedAt ? 'ACTIVE' : 'UNVERIFIED';
  const { count } = await tx.user.updateMany({ where: { id: target.id, status: 'LOCKED' }, data: { status: to, lockedReason: null } });
  if (!count) throw new ApiError(409, 'STATUS_CHANGED', 'Trạng thái tài khoản vừa thay đổi, vui lòng tải lại');
  await tx.accountStatusHistory.create({
    data: { userId: target.id, fromStatus: 'LOCKED', toStatus: to, reason, actorId: admin.id, actorName: admin.name, createdAt: now },
  });

  let reopenedJobs = 0;
  if (target.role === 'EMPLOYER') {
    const hidden = await tx.jobPost.findMany({
      where: { employerProfile: { userId: target.id }, status: 'HIDDEN' },
      include: { moderationLogs: jobRepo.jobInclude.moderationLogs },
    });
    for (const job of hidden.filter((j) => j.moderationLogs[0]?.action === 'lock_hide')) {
      await jobRepo.bumpJob(tx, job.id, null, { status: 'CHANGES_REQUESTED' });
      await jobRepo.addLog(
        tx,
        {
          jobPostId: job.id,
          action: 'unlock_resubmit',
          actorId: admin.id,
          actorName: admin.name,
          reason: 'Tài khoản đã được mở khoá. Vui lòng kiểm tra lại nội dung tin và gửi duyệt lại.',
        },
        { from: 'HIDDEN' },
      );
      reopenedJobs += 1;
    }
  }

  await writeAudit(tx, {
    action: 'account.unlocked',
    entity: { type: 'user', id: target.id, label: target.email },
    changes: [statusChange('user', 'LOCKED', to)],
    metadata: { reason, reopenedJobs: reopenedJobs || null },
  });
  await outbox.notify(tx, {
    userId: target.id,
    type: 'account.unlocked',
    title: 'Tài khoản của bạn đã được mở khoá',
    body: reopenedJobs
      ? `Bạn có thể đăng nhập lại. ${reopenedJobs} tin từng bị ẩn cần được kiểm tra và gửi duyệt lại để hiển thị.`
      : 'Bạn có thể đăng nhập và tiếp tục sử dụng.',
    linkUrl: target.role === 'EMPLOYER' ? '/ntd/tin' : '/sinh-vien',
  });
  return { status: to.toLowerCase(), reopenedJobs };
};
