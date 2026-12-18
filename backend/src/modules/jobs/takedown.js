import ApiError from '../../utils/ApiError.js';
import { cancelUpcomingInterviews, revokeOpenOffers } from '../applications/hiringShutdown.js';
import * as repo from './job.repository.js';

/**
 * Gỡ tin đang công khai — dùng chung cho kiểm duyệt, kết luận báo cáo và khoá tài khoản NTD.
 * Mọi hàm chạy trong transaction của nơi gọi; `job` nạp bằng repo.findJob() (kèm revisions, employerProfile).
 */

export const LIVE_STATUSES = ['PUBLISHED', 'PAUSED'];
export const JOB_TAKEDOWN_REASON = 'Tin tuyển dụng đã bị quản trị viên gỡ khỏi hệ thống';

const jobChanged = () => new ApiError(409, 'INVALID_STATUS', 'Trạng thái tin vừa thay đổi, vui lòng tải lại');

/** Trả bản sửa đang chờ duyệt về cho NTD dưới dạng bản làm việc */
const returnPendingRevision = async (tx, job, { status, now, adminId }) => {
  const revision = job.revisions?.[0];
  if (!revision) return {};
  const settled = await repo.settleRevision(tx, revision.id, { status, decidedAt: now, decidedById: adminId });
  return settled ? { workingCopy: revision.data } : {};
};

/** Báo sinh viên đã lưu tin (cùng dedupeKey với tác vụ định kỳ → không báo hai lần) */
export const notifySavedStudents = async (tx, job, outbox) => {
  const saved = await tx.savedJob.findMany({
    where: { jobPostId: job.id },
    select: { studentProfile: { select: { userId: true } } },
    take: 2000,
  });
  for (const row of saved) {
    await outbox.notify(tx, {
      userId: row.studentProfile.userId,
      type: 'saved_job.closed',
      title: `Việc đã lưu đã ngừng nhận hồ sơ: ${job.title}`,
      body: 'Tin này không còn nhận hồ sơ. Xem các việc tương tự trên trang Tìm việc.',
      linkUrl: '/sinh-vien/viec-da-luu',
      dedupeKey: `saved_job.closed:${job.id}`,
    });
  }
  return saved.length;
};

/**
 * Ẩn tin khỏi trang công khai.
 * @param {'hide'|'lock_hide'} logAction
 */
export const hideJob = async (tx, job, { admin, reason, outbox, now = new Date(), logAction = 'hide', notifyEmployer = true, metadata }) => {
  if (!LIVE_STATUSES.includes(job.status)) throw jobChanged();
  const data = { status: 'HIDDEN', ...(await returnPendingRevision(tx, job, { status: 'WITHDRAWN', now, adminId: admin.id })) };
  if (!(await repo.bumpJob(tx, job.id, job.version, data))) throw jobChanged();
  await repo.addLog(
    tx,
    { jobPostId: job.id, action: logAction, actorId: admin.id, actorName: admin.name, reason },
    { from: job.status, metadata },
  );
  if (notifyEmployer) {
    await outbox.notify(tx, {
      userId: job.employerProfile.userId,
      type: 'job.hidden',
      title: 'Tin tuyển dụng đã bị ẩn',
      body: `${job.title}${reason ? ` — ${reason}` : ''}`,
      linkUrl: `/ntd/tin/${job.id}/sua`,
    });
  }
  // Tin bị Admin ẩn (vi phạm): dừng tuyển qua tin này — huỷ lịch phỏng vấn sắp tới, thu hồi đề nghị đang mở.
  // Khoá NTD (lock_hide) do accountLock xử lý cho mọi tin của NTD.
  if (logAction === 'hide') {
    const stop = { reason: JOB_TAKEDOWN_REASON, outbox, now };
    await cancelUpcomingInterviews(tx, { jobPostId: job.id }, stop);
    await revokeOpenOffers(tx, { jobPostId: job.id }, stop);
  }
  await notifySavedStudents(tx, job, outbox);
};

/** Gỡ tin đang công khai về "Cần chỉnh sửa": NTD sửa rồi gửi duyệt lại */
export const requireJobChanges = async (tx, job, { admin, reason, outbox, now = new Date(), metadata }) => {
  if (!LIVE_STATUSES.includes(job.status)) throw jobChanged();
  const data = {
    status: 'CHANGES_REQUESTED',
    ...(await returnPendingRevision(tx, job, { status: 'CHANGES_REQUESTED', now, adminId: admin.id })),
  };
  if (!(await repo.bumpJob(tx, job.id, job.version, data))) throw jobChanged();
  await repo.addLog(
    tx,
    { jobPostId: job.id, action: 'request_changes', actorId: admin.id, actorName: admin.name, reason },
    { from: job.status, metadata },
  );
  await outbox.notify(tx, {
    userId: job.employerProfile.userId,
    type: 'job.changes_requested',
    title: 'Tin tuyển dụng cần chỉnh sửa',
    body: `${job.title}${reason ? ` — ${reason}` : ''}`,
    linkUrl: `/ntd/tin/${job.id}/sua`,
  });
};
