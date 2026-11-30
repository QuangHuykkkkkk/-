import { publicOutcomeOf, REPORT_CONFIG, URGENT_NOTICE } from '../../config/reports.js';
import { writeAudit } from '../../services/audit.js';
import { idempotent } from '../../services/idempotency.js';
import ApiError from '../../utils/ApiError.js';
import { isUniqueViolation, notFound, parsePaging, toId, validationError } from '../../utils/http.js';
import { trimText } from '../../utils/text.js';
import { vnStartOfDay } from '../../utils/vnTime.js';
import { assertOwnedFiles } from '../files/file.service.js';
import { employerSlug, jobSlug } from '../jobs/job.presenter.js';
import * as repo from './report.repository.js';
import { parseReportInput } from './report.validation.js';

/**
 * Báo cáo vi phạm phía người dùng (Đợt 4 — Bước 1.1, 1.2).
 * Mỗi người chỉ có 1 báo cáo đang mở cho một đối tượng (open_key duy nhất ở CSDL). NTD không bao giờ thấy người báo cáo.
 */

/** Tên hiển thị của người dùng */
export const displayNameOf = (user) =>
  user ? user.employerProfile?.companyName || user.fullName || user.email.split('@')[0] : null;

export const REPORT_STATUS_TO_API = { PENDING: 'pending', REVIEWING: 'reviewing', RESOLVED: 'resolved', REJECTED: 'resolved' };

/** GET /reports/config */
export const getConfig = () => ({
  dailyLimit: REPORT_CONFIG.dailyLimit,
  descriptionMin: REPORT_CONFIG.descriptionMin,
  descriptionMax: REPORT_CONFIG.descriptionMax,
  maxEvidence: REPORT_CONFIG.maxEvidence,
  maxEvidenceMb: REPORT_CONFIG.maxEvidenceMb,
  urgentNotice: URGENT_NOTICE,
});

const openKeyOf = (userId, targetType, targetId) => `${userId}:${targetType}:${targetId}`;

const alreadyOpen = (reportId) =>
  new ApiError(409, 'REPORT_ALREADY_OPEN', 'Bạn đã báo cáo đối tượng này và báo cáo đang được xử lý', { reportId });

const loadTarget = async (input) => {
  if (input.targetType === 'job_post') {
    const job = await repo.findReportableJob(input.jobPostId);
    if (!job) throw notFound('Không tìm thấy tin tuyển dụng');
    return { type: 'JOB_POST', id: job.id, label: job.title, jobPostId: job.id, employer: job.employerProfile };
  }
  const employer = await repo.findReportableEmployer(input.employerId);
  if (!employer) throw notFound('Không tìm thấy nhà tuyển dụng');
  return { type: 'EMPLOYER', id: employer.id, label: employer.companyName, jobPostId: null, employer };
};

/**
 * POST /reports { targetType, jobPostId?, employerId?, reasonId, description, evidenceFileIds[] }  (Idempotency-Key)
 * → 201 { id } | 403 OWN_TARGET | 409 REPORT_ALREADY_OPEN { reportId } | 422 | 429 DAILY_LIMIT { retryAt }
 */
export const create = async (user, body, idempotencyKey) => {
  const input = parseReportInput(body);
  return idempotent(user, idempotencyKey, 'report.create', async () => {
    const target = await loadTarget(input);
    if (target.employer.userId === user.id) throw new ApiError(403, 'OWN_TARGET', 'Bạn không thể báo cáo tin hoặc đơn vị của chính mình');

    const reason = await repo.findReason(input.reasonId);
    if (!reason) throw validationError({ reasonId: 'Lý do không còn dùng, vui lòng chọn lại' });
    const files = await assertOwnedFiles(user.id, input.evidenceFileIds, 'REPORT_EVIDENCE');
    if (files.size !== input.evidenceFileIds.length) throw validationError({ evidenceFileIds: 'Có tệp bằng chứng không hợp lệ, vui lòng tải lại' });

    const openKey = openKeyOf(user.id, target.type, target.id);
    const existing = await repo.findByOpenKey(openKey);
    if (existing) throw alreadyOpen(existing.id);

    const now = new Date();
    if ((await repo.countSince(user.id, vnStartOfDay(now))) >= REPORT_CONFIG.dailyLimit) {
      throw new ApiError(429, 'DAILY_LIMIT', `Bạn đã gửi ${REPORT_CONFIG.dailyLimit} báo cáo hôm nay`, {
        limit: REPORT_CONFIG.dailyLimit,
        retryAt: vnStartOfDay(now, 1).toISOString(),
      });
    }

    const reporter = await repo.findUserSummary(user.id);
    try {
      const report = await repo.transaction(async (tx) => {
        const created = await tx.report.create({
          data: {
            reporterId: user.id,
            targetType: target.type,
            jobPostId: target.jobPostId,
            employerProfileId: target.employer.id,
            targetLabel: target.label.slice(0, 300),
            reasonId: reason.id,
            severity: reason.severity,
            description: input.description,
            openKey,
            evidences: { create: [...files.keys()].map((fileId) => ({ fileId })) },
            actions: { create: { actionType: 'submitted', actorId: user.id, actorName: displayNameOf(reporter) } },
          },
        });
        await writeAudit(tx, {
          action: 'report.submitted',
          entity: { type: 'report', id: created.id, label: target.label },
          summary: reason.name,
          metadata: { severity: reason.severity, evidences: files.size || null },
        });
        return created;
      });
      return { id: report.id };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const open = await repo.findByOpenKey(openKey);
      if (open) throw alreadyOpen(open.id);
      throw error;
    }
  });
};

/** Link công khai của đối tượng (null khi không còn xem được) */
const targetUrl = (report) => {
  if (report.targetType === 'JOB_POST') {
    return report.jobPost?.status === 'PUBLISHED' && report.employerProfile?.user.status === 'ACTIVE'
      ? `/viec-lam/${jobSlug(report.jobPost.title)}-${report.jobPost.id}`
      : null;
  }
  return report.employerProfile?.user.status === 'ACTIVE' ? `/nha-tuyen-dung/${employerSlug(report.employerProfile)}` : null;
};

/** GET /me/reports?page=&pageSize= */
export const listMine = async (user, query) => {
  const paging = parsePaging(query, { defaultSize: 10, maxSize: 50 });
  const [rows, total] = await repo.listMine(user.id, paging);
  return {
    items: rows.map((r) => ({
      id: r.id,
      target: {
        type: r.targetType === 'JOB_POST' ? 'job_post' : 'employer',
        title: r.targetLabel,
        employerName: r.employerProfile?.companyName ?? null,
        url: targetUrl(r),
      },
      reason: r.reasonType?.name ?? 'Khác',
      description: trimText(r.description),
      createdAt: r.createdAt,
      status: REPORT_STATUS_TO_API[r.status],
      /** Kết quả chung, không nêu chi tiết xử lý nội bộ */
      publicOutcome: publicOutcomeOf(r),
      resolvedAt: ['RESOLVED', 'REJECTED'].includes(r.status) ? r.handledAt : null,
    })),
    total,
    page: paging.page,
    pageSize: paging.pageSize,
  };
};

/** id hợp lệ trong URL */
export const reportIdOf = (value) => {
  const id = toId(value);
  if (!id) throw notFound('Không tìm thấy báo cáo');
  return id;
};
