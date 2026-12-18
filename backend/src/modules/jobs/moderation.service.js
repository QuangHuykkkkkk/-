import { getCatalogLookup } from '../../services/catalogLookup.js';
import { change } from '../../services/audit.js';
import { createOutbox } from '../../services/notifier.js';
import ApiError from '../../utils/ApiError.js';
import { todayIso } from '../../utils/date.js';
import { JOB_STATUS_TO_API } from '../../utils/enums.js';
import { notFound, parsePaging, toId, validationError } from '../../utils/http.js';
import { toSlug, trimOrNull } from '../../utils/text.js';
import {
  changedFieldsOf,
  changedValuesOf,
  contentToColumns,
  employerContext,
  isEmployerVerified,
  jobSlug,
  presentModeration,
  resolveContent,
  rowToContent,
} from './job.presenter.js';
import * as repo from './job.repository.js';
import { hideJob } from './takedown.js';
import { blankContent, findSensitiveKeywords, isAbnormalSalary } from './job.validation.js';

/**
 * Admin › Kiểm duyệt tin (Đợt 1 — Bước 3.4).
 * tab: new | revisions | changes_requested | published | hidden
 */

const TABS = ['new', 'revisions', 'changes_requested', 'published', 'hidden'];

/** Cờ cảnh báo tự động */
const flagsOf = (job, content, ctx) => {
  const flags = [];
  const keywords = findSensitiveKeywords(content);
  if (keywords.length) flags.push({ code: 'sensitive_keywords', keywords });
  if (isAbnormalSalary(content)) {
    flags.push({ code: 'abnormal_salary', salaryMin: content.salaryMin, salaryMax: content.salaryMax, salaryUnit: content.salaryUnit });
  }
  const profile = job.employerProfile;
  if (!isEmployerVerified(profile)) flags.push({ code: 'employer_unverified' });
  const reports = ctx.reports.get(profile.id) ?? 0;
  if (reports > 0) flags.push({ code: 'employer_has_reports', count: reports });
  const title = toSlug(content.title);
  const duplicateOf = (ctx.titles.get(profile.id) ?? []).find((o) => o.id !== job.id && title && toSlug(o.title) === title);
  if (duplicateOf) flags.push({ code: 'duplicate_job', title: duplicateOf.title, jobId: duplicateOf.id });
  return flags;
};

const flagContext = async (employerIds) => {
  const ids = [...new Set(employerIds)];
  const [reports, titles] = await Promise.all([repo.reportCountsByEmployer(ids), repo.jobTitlesByEmployer(ids)]);
  return { reports, titles };
};

const asContent = (data) => ({ ...blankContent(), ...data });

/** GET /admin/moderation/jobs?tab=&page=&pageSize= */
export const list = async (query) => {
  const tab = TABS.includes(query.tab) ? query.tab : 'new';
  const paging = parsePaging(query, { defaultSize: 20, maxSize: 100 });

  let entries;
  let total;
  if (tab === 'new' || tab === 'revisions') {
    const [revisions, count] = await repo.listPendingRevisions(tab === 'new' ? 'NEW' : 'EDIT', paging);
    entries = revisions.map((r) => ({ job: r.jobPost, revision: r, content: asContent(r.data) }));
    total = count;
  } else {
    const where = {
      changes_requested: { status: 'CHANGES_REQUESTED' },
      published: { status: 'PUBLISHED', revisions: { none: { status: 'PENDING' } } },
      hidden: { status: 'HIDDEN' },
    }[tab];
    const [jobs, count] = await repo.listJobsWhere(where, paging);
    entries = jobs.map((j) => ({ job: j, revision: j.revisions?.[0] ?? null, content: rowToContent(j) }));
    total = count;
  }

  const ctx = await flagContext(entries.map((e) => e.job.employerProfileId));
  return {
    items: entries.map(({ job, revision, content }) => ({
      id: job.id,
      title: content.title,
      status: JOB_STATUS_TO_API[job.status],
      employerName: job.employerProfile.companyName,
      employerVerifiedAt: isEmployerVerified(job.employerProfile) ? job.employerProfile.verifiedAt : null,
      submittedAt: revision?.submittedAt ?? job.updatedAt,
      revisionId: revision?.id ?? null,
      revisionKind: revision ? revision.kind.toLowerCase() : null,
      flagsCount: flagsOf(job, content, ctx).length,
    })),
    total,
    page: paging.page,
    pageSize: paging.pageSize,
  };
};

const loadJob = async (idParam) => {
  const id = toId(idParam);
  const job = id ? await repo.findJob(id) : null;
  if (!job) throw notFound('Không tìm thấy tin tuyển dụng');
  return job;
};

/** GET /admin/moderation/jobs/:id → job + revision + previousApproved + flags + employerSummary + history */
export const detail = async (idParam) => {
  const job = await loadJob(idParam);
  const lookup = await getCatalogLookup();
  const employer = employerContext(job.employerProfile, lookup);
  const revision = job.revisions?.[0] ?? null;
  const current = rowToContent(job);
  const content = revision ? asContent(revision.data) : current;

  const [ctx, summary, history] = await Promise.all([
    flagContext([job.employerProfileId]),
    repo.employerJobSummary(job.employerProfileId),
    repo.findModerationHistory(job.id),
  ]);
  const resolvedCurrent = resolveContent(current, employer, lookup);
  const resolvedRevision = revision ? resolveContent(content, employer, lookup) : null;
  const profile = job.employerProfile;

  return {
    id: job.id,
    publicId: `T${job.id}`,
    slug: jobSlug(current.title),
    status: JOB_STATUS_TO_API[job.status],
    publishedAt: job.publishedAt,
    version: job.version,
    job: resolvedCurrent,
    revision: revision
      ? {
          id: revision.id,
          kind: revision.kind.toLowerCase(),
          submittedAt: revision.submittedAt,
          data: resolvedRevision,
          changedFields: revision.kind === 'EDIT' ? changedFieldsOf(resolvedCurrent, resolvedRevision) : [],
        }
      : null,
    previousApproved: revision?.kind === 'EDIT' ? resolvedCurrent : null,
    flags: flagsOf(job, content, ctx),
    employerSummary: {
      id: profile.id,
      slug: employer.slug,
      name: profile.companyName,
      verifiedAt: employer.verifiedAt,
      joinedAt: profile.createdAt,
      jobsPosted: summary.posted,
      jobsRejectedOrHidden: summary.rejectedOrHidden,
      reportCount: ctx.reports.get(profile.id) ?? 0,
    },
    employer: { id: profile.id, slug: employer.slug, name: profile.companyName, verifiedAt: employer.verifiedAt, logoUrl: employer.logoUrl },
    lastModeration: presentModeration(job.moderationLogs?.[0]),
    history: history.map((h) => ({
      action: h.action,
      actor: h.actorName,
      reason: h.reason,
      sections: Array.isArray(h.sections) ? h.sections : [],
      at: h.createdAt,
    })),
  };
};

const REVISION_ACTIONS = { approve: 'APPROVED', request_changes: 'CHANGES_REQUESTED', reject: 'REJECTED' };
/** Nhãn trường nội dung tin trong nhật ký */
const CONTENT_LABELS = {
  title: 'Tiêu đề',
  description: 'Mô tả',
  requirements: 'Yêu cầu',
  benefits: 'Quyền lợi',
  industryId: 'Ngành',
  jobTypeIds: 'Loại hình',
  salaryMin: 'Lương từ',
  salaryMax: 'Lương đến',
  salaryUnit: 'Đơn vị lương',
  headcount: 'Số lượng cần tuyển',
  applicationDeadline: 'Hạn nộp hồ sơ',
  schedules: 'Khung giờ làm',
  skills: 'Kỹ năng',
  addressText: 'Địa điểm làm việc',
  location: 'Khu vực',
};

const NEEDS_REASON = ['request_changes', 'reject', 'hide'];

const NOTIFY_TITLE = {
  approve: 'Tin tuyển dụng đã được duyệt',
  request_changes: 'Tin tuyển dụng cần chỉnh sửa',
  reject: 'Tin tuyển dụng bị từ chối',
  hide: 'Tin tuyển dụng đã bị ẩn',
  unhide: 'Tin tuyển dụng được hiển thị lại',
};

/** Loại thông báo (config/notifications.js) */
const NOTIFY_TYPE = {
  approve: 'job.approved',
  request_changes: 'job.changes_requested',
  reject: 'job.rejected',
  hide: 'job.hidden',
  unhide: 'job.approved',
};

/**
 * POST /admin/moderation/jobs/:id/decision { action, reason?, revisionId?, sections? }
 *  - approve: áp dụng bản chờ duyệt vào bản công khai (tin mới → Đang tuyển)
 *  - request_changes / reject: tin mới → Cần chỉnh sửa / Bị từ chối; bản sửa → trả về bản làm việc, bản cũ vẫn công khai
 *  - hide / unhide: tin đang công khai ↔ bị ẩn
 */
export const decide = async (idParam, body = {}, admin) => {
  const { action } = body;
  if (![...Object.keys(REVISION_ACTIONS), 'hide', 'unhide'].includes(action)) {
    throw validationError({ action: 'Quyết định không hợp lệ' });
  }
  const reason = trimOrNull(body.reason);
  if (NEEDS_REASON.includes(action) && !reason) throw validationError({ reason: 'Vui lòng nhập lý do' });
  if (reason && reason.length > 1000) throw validationError({ reason: 'Lý do tối đa 1000 ký tự' });
  const sections = Array.isArray(body.sections) ? body.sections.map(String).slice(0, 20) : [];

  const job = await loadJob(idParam);
  const revision = job.revisions?.[0] ?? null;
  if (REVISION_ACTIONS[action]) {
    if (!revision) throw new ApiError(409, 'NO_PENDING_REVISION', 'Tin không còn bản chờ duyệt');
    if (body.revisionId && Number(body.revisionId) !== revision.id) {
      throw new ApiError(409, 'REVISION_CHANGED', 'Nhà tuyển dụng vừa thay đổi bản chờ duyệt');
    }
  }
  if (action === 'hide' && !['PUBLISHED', 'PAUSED'].includes(job.status)) {
    throw new ApiError(409, 'INVALID_STATUS', 'Chỉ ẩn được tin đang công khai');
  }
  if (['approve', 'unhide'].includes(action) && job.employerProfile.user?.status === 'LOCKED') {
    throw new ApiError(409, 'EMPLOYER_LOCKED', 'Tài khoản nhà tuyển dụng đang bị khoá, không thể hiển thị tin');
  }
  if (action === 'unhide' && job.status !== 'HIDDEN') throw new ApiError(409, 'INVALID_STATUS', 'Tin không ở trạng thái bị ẩn');
  // Hạn nộp chỉ được kiểm tra lúc NTD gửi duyệt → Admin duyệt muộn có thể đăng một tin đã hết hạn
  if (action === 'approve') {
    const deadline = asContent(revision.data).applicationDeadline;
    if (deadline && deadline < todayIso()) {
      throw new ApiError(409, 'DEADLINE_PASSED', 'Hạn nộp hồ sơ của tin đã qua. Hãy yêu cầu nhà tuyển dụng cập nhật hạn nộp.', {
        applicationDeadline: deadline,
      });
    }
  }

  const lookup = await getCatalogLookup();
  const employer = employerContext(job.employerProfile, lookup);
  const adminUser = await repo.findUserName(admin.id);
  const actorName = adminUser?.fullName || 'Quản trị viên';
  const now = new Date();
  const isNew = revision?.kind === 'NEW';
  // Duyệt bản sửa: ghi trước / sau của từng mục thay đổi vào nhật ký
  let changes = [];
  if (action === 'approve' && !isNew) {
    const before = resolveContent(rowToContent(job), employer, lookup);
    const after = resolveContent(asContent(revision.data), employer, lookup);
    changes = changedValuesOf(before, after).map((c) => change(c.field, CONTENT_LABELS[c.field] ?? c.field, c.before, c.after));
  }

  const outbox = createOutbox();
  const ok = await repo.transaction(async (tx) => {
    if (action === 'hide') {
      await hideJob(tx, job, { admin: { id: admin.id, name: actorName }, reason, outbox, now });
      return true;
    }
    let data = {};
    if (REVISION_ACTIONS[action]) {
      const settled = await repo.settleRevision(tx, revision.id, {
        status: REVISION_ACTIONS[action],
        decidedAt: now,
        decidedById: admin.id,
      });
      if (!settled) return false;
    }

    if (action === 'approve') {
      const { columns, jobTypes, skills, schedules } = contentToColumns(asContent(revision.data), employer, lookup);
      data = { ...columns, workingCopy: repo.JSON_NULL, ...(isNew && { status: 'PUBLISHED', publishedAt: now }) };
      await repo.replaceJobChildren(tx, job.id, { jobTypes, skills, schedules });
    } else if (action === 'request_changes' || action === 'reject') {
      data = isNew ? { status: action === 'reject' ? 'REJECTED' : 'CHANGES_REQUESTED' } : { workingCopy: revision.data };
    } else {
      data = { status: 'PUBLISHED' };
    }

    await repo.bumpJob(tx, job.id, null, data);
    await repo.addLog(tx, {
      jobPostId: job.id,
      action,
      actorId: admin.id,
      actorName,
      reason,
      sections: action === 'request_changes' ? sections : undefined,
    }, { from: job.status, changes });
    await outbox.notify(tx, {
      userId: job.employerProfile.userId,
      type: NOTIFY_TYPE[action],
      title: NOTIFY_TITLE[action],
      body: `${(revision ? asContent(revision.data).title : job.title) || 'Tin tuyển dụng'}${reason ? ` — ${reason}` : ''}`,
      linkUrl: `/ntd/tin/${job.id}/sua`,
    });
    return true;
  });
  if (!ok) throw new ApiError(409, 'REVISION_CHANGED', 'Bản chờ duyệt vừa thay đổi, vui lòng tải lại');
  outbox.flush();

  const updated = await repo.findJob(job.id);
  return { id: updated.id, status: JOB_STATUS_TO_API[updated.status], version: updated.version };
};
