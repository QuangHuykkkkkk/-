import ApiError from '../../utils/ApiError.js';
import { markLocked } from '../../utils/lockedUsers.js';
import { parsePage } from '../../utils/pagination.js';
import * as reportRepository from './report.repository.js';
import { REASONS, TARGET_TYPES } from './report.validation.js';

/**
 * Báo cáo vi phạm.
 *   Người dùng (sinh viên / nhà tuyển dụng) báo cáo một tin tuyển dụng hoặc một nhà tuyển dụng.
 *   Tin bị ≥ 3 người báo cáo (chưa xử lý) → tự tạm gỡ, chờ admin kiểm duyệt lại.
 *   Admin: Đang xử lý → Vi phạm (có thể ẩn tin / khoá tài khoản NTD) hoặc Không vi phạm.
 */

export const ESCALATE_AT = 3;
const MAX_PER_DAY = 10;

const STATUS_TO_API = { PENDING: 'pending', REVIEWING: 'reviewing', RESOLVED: 'resolved', REJECTED: 'dismissed' };
const API_TO_STATUS = Object.fromEntries(Object.entries(STATUS_TO_API).map(([k, v]) => [v, k]));
const REASON_LABEL = {
  SCAM: 'Lừa đảo',
  MISLEADING_INFORMATION: 'Thông tin sai sự thật',
  INAPPROPRIATE_CONTENT: 'Nội dung không phù hợp',
  DISCRIMINATION: 'Phân biệt đối xử',
  SPAM: 'Spam',
  OTHER: 'Khác',
};

const lower = (value) => value?.toLowerCase() ?? null;

const toItem = (report) => ({
  id: report.id,
  targetType: report.targetType === 'JOB_POST' ? 'job' : 'employer',
  reason: lower(report.reason),
  reasonLabel: REASON_LABEL[report.reason],
  description: report.description,
  evidenceUrl: report.evidenceUrl,
  status: STATUS_TO_API[report.status],
  resolutionNote: report.resolutionNote,
  createdAt: report.createdAt,
  handledAt: report.handledAt,
  job: report.jobPost && { id: report.jobPost.id, title: report.jobPost.title, status: lower(report.jobPost.status) },
  employer: report.employerProfile && {
    id: report.employerProfile.id,
    name: report.employerProfile.companyName,
    userId: report.employerProfile.userId,
    accountStatus: lower(report.employerProfile.user?.status),
    verificationStatus: lower(report.employerProfile.verificationStatus),
  },
  reporter: report.reporter && { id: report.reporter.id, email: report.reporter.email, name: report.reporter.fullName },
  handledBy: report.handledBy && (report.handledBy.fullName || report.handledBy.email),
});

// ==================================================================
// Người dùng
// ==================================================================

/**
 * POST /reports { targetType: job|employer, targetId, reason, description, evidenceUrl? }
 * @returns {{ report, escalated: boolean }}
 */
export const create = async (user, body) => {
  if (user.role === 'admin') throw new ApiError(403, 'FORBIDDEN', 'Quản trị viên xử lý vi phạm trực tiếp, không gửi báo cáo');
  const targetId = Number(body.targetId);
  let job = null;
  let employer = null;

  if (body.targetType === 'job') {
    job = await reportRepository.findJobTarget(targetId);
    if (!job || job.status === 'DRAFT') throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
    if (job.employerProfile.userId === user.id) throw new ApiError(409, 'OWN_TARGET', 'Bạn không thể báo cáo tin của chính mình');
  } else {
    employer = await reportRepository.findEmployerTarget(targetId);
    if (!employer) throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy nhà tuyển dụng');
    if (employer.userId === user.id) throw new ApiError(409, 'OWN_TARGET', 'Bạn không thể báo cáo chính đơn vị của mình');
  }

  const target = { reporterId: user.id, jobPostId: job?.id ?? null, employerProfileId: job ? job.employerProfileId : employer.id };
  if (await reportRepository.findOpenDuplicate(target)) {
    throw new ApiError(409, 'DUPLICATE_REPORT', 'Bạn đã báo cáo đối tượng này và báo cáo đang được xử lý');
  }
  if ((await reportRepository.countReportsSince(user.id, new Date(Date.now() - 24 * 3600 * 1000))) >= MAX_PER_DAY) {
    throw new ApiError(429, 'TOO_MANY_REPORTS', `Tối đa ${MAX_PER_DAY} báo cáo mỗi ngày`);
  }

  const reason = body.reason.toUpperCase();
  const report = await reportRepository.createReport({
    ...target,
    targetType: job ? 'JOB_POST' : 'EMPLOYER',
    reason,
    description: body.description.trim(),
    evidenceUrl: body.evidenceUrl?.trim() || null,
  });

  const subject = job ? `tin "${job.title}"` : `nhà tuyển dụng ${employer.companyName}`;
  await reportRepository.notifyAdmins({
    title: 'Báo cáo vi phạm mới',
    content: `${REASON_LABEL[reason]}: ${subject}`,
    link: `/admin/bao-cao-vi-pham/${report.id}`,
  });

  // Nhiều người cùng báo cáo một tin → tạm gỡ tin, chờ admin kiểm duyệt lại
  let escalated = false;
  if (job) {
    const reporters = await reportRepository.countOpenReporters(job.id);
    if (reporters >= ESCALATE_AT) {
      const flags = [
        ...(Array.isArray(job.moderationFlags) ? job.moderationFlags.filter((f) => f.key !== 'user_reports') : []),
        { key: 'user_reports', severity: 'high', message: `Bị ${reporters} người dùng báo cáo vi phạm` },
      ];
      escalated = (await reportRepository.escalateJob(job.id, flags)).count > 0;
      if (escalated) {
        await reportRepository.notify(job.employerProfile.userId, 'JOB_POST_REVIEWED', {
          title: 'Tin tuyển dụng tạm gỡ để kiểm tra',
          content: `"${job.title}" bị nhiều người báo cáo nên tạm gỡ để quản trị viên kiểm tra.`,
          link: `/ntd/tin-tuyen-dung/${job.id}`,
        });
      }
    }
  }
  return { report: toItem(report), escalated };
};

/** GET /reports/mine */
export const listMine = async (userId) => (await reportRepository.listMine(userId)).map(toItem);

// ==================================================================
// Quản trị viên
// ==================================================================

/** GET /admin/reports?status=pending&targetType=job&reason=scam&page= */
export const list = async (query) => {
  const paging = parsePage(query);
  const filters = {
    status: query.status === 'all' ? null : (API_TO_STATUS[query.status] ?? 'PENDING'),
    targetType: TARGET_TYPES.includes(query.targetType) ? (query.targetType === 'job' ? 'JOB_POST' : 'EMPLOYER') : null,
    reason: REASONS.includes(query.reason) ? query.reason.toUpperCase() : null,
  };
  const { items, total } = await reportRepository.listForAdmin(filters, paging);
  return { items: items.map(toItem), total, page: paging.page, pageSize: paging.pageSize };
};

const load = async (id) => {
  const report = await reportRepository.findById(Number(id));
  if (!report) throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy báo cáo');
  return report;
};

/** GET /admin/reports/:id */
export const detail = async (id) => {
  const report = await load(id);
  const related = await reportRepository.findRelated(report);
  return {
    ...toItem(report),
    related: related.map((r) => ({
      id: r.id,
      reason: lower(r.reason),
      reasonLabel: REASON_LABEL[r.reason],
      status: STATUS_TO_API[r.status],
      reporter: r.reporter.email,
      createdAt: r.createdAt,
    })),
  };
};

/** POST /admin/reports/:id/review — nhận xử lý */
export const review = async (adminId, id) => {
  const report = await load(id);
  const ok = await reportRepository.transition(report.id, ['PENDING'], { status: 'REVIEWING', handledById: adminId });
  if (!ok) throw new ApiError(409, 'INVALID_STATUS', 'Chỉ nhận xử lý được báo cáo đang chờ');
  return toItem(await load(id));
};

const notifyReporter = (report, content) =>
  reportRepository.notify(report.reporterId, 'REPORT_UPDATED', {
    title: 'Báo cáo của bạn đã được xử lý',
    content,
    link: report.jobPostId ? `/viec-lam/${report.jobPostId}` : null,
  });

/**
 * POST /admin/reports/:id/resolve { note, hideJob?, lockEmployer? } — xác nhận vi phạm, áp dụng biện pháp.
 * @returns {{ report, actions: string[] }}
 */
export const resolve = async (adminId, id, { note, hideJob = false, lockEmployer = false }) => {
  const report = await load(id);
  const text = note.trim();
  const ok = await reportRepository.transition(report.id, ['PENDING', 'REVIEWING'], {
    status: 'RESOLVED',
    resolutionNote: text,
    handledById: adminId,
    handledAt: new Date(),
  });
  if (!ok) throw new ApiError(409, 'INVALID_STATUS', 'Báo cáo này đã được xử lý');

  const actions = [];
  if (hideJob && report.jobPostId) {
    const { count } = await reportRepository.hideJob(report.jobPostId, `Vi phạm: ${text}`, adminId);
    if (count) {
      actions.push('hide_job');
      await reportRepository.notify(report.employerProfile.userId, 'JOB_POST_REVIEWED', {
        title: 'Tin tuyển dụng bị ẩn do vi phạm',
        content: `"${report.jobPost.title}": ${text}`,
        link: `/ntd/tin-tuyen-dung/${report.jobPostId}`,
      });
    }
  }
  if (lockEmployer && report.employerProfile && report.employerProfile.user.status !== 'LOCKED') {
    await reportRepository.lockUser(report.employerProfile.userId, `Vi phạm: ${text}`.slice(0, 255));
    markLocked(report.employerProfile.userId);
    actions.push('lock_employer');
  }

  await notifyReporter(report, 'Cảm ơn bạn đã báo cáo. Chúng tôi đã xác nhận vi phạm và xử lý.');
  return { report: toItem(await load(id)), actions };
};

/** POST /admin/reports/:id/dismiss { note } — không vi phạm */
export const dismiss = async (adminId, id, { note }) => {
  const report = await load(id);
  const ok = await reportRepository.transition(report.id, ['PENDING', 'REVIEWING'], {
    status: 'REJECTED',
    resolutionNote: note.trim(),
    handledById: adminId,
    handledAt: new Date(),
  });
  if (!ok) throw new ApiError(409, 'INVALID_STATUS', 'Báo cáo này đã được xử lý');
  await notifyReporter(report, `Sau khi xem xét, chúng tôi chưa thấy vi phạm: ${note.trim()}`);
  return toItem(await load(id));
};
