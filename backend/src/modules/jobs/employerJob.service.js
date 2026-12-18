import { getCatalogLookup, normalizeChain } from '../../services/catalogLookup.js';
import { change } from '../../services/audit.js';
import ApiError from '../../utils/ApiError.js';
import { dateOnlyToDb, dbToDateOnly } from '../../utils/date.js';
import { JOB_STATUS_TO_API, JOB_STATUS_TO_DB } from '../../utils/enums.js';
import { assertValid, notFound, paginate, parsePaging, toId, validationError, versionConflict } from '../../utils/http.js';
import { normalizeText, trimOrNull } from '../../utils/text.js';
import { ensureProfile } from '../employers/employer.service.js';
import {
  contentToColumns,
  employerContext,
  employerJobStatus,
  isEmployerVerified,
  isJobExpired,
  jobSlug,
  presentModeration,
  presentRevision,
  resolveContent,
  rowToContent,
} from './job.presenter.js';
import * as repo from './job.repository.js';
import { blankContent, sanitizeContent, validateDeadline, validateForSubmit } from './job.validation.js';

/**
 * Tin tuyển dụng của NTD (Đợt 1 — Bước 3.1–3.3).
 *
 * Nội dung tin đang công khai nằm ở các cột; NTD sửa tin đang tuyển/tạm dừng → working_copy (JSON).
 * Gửi duyệt tạo job_post_revisions (NEW: tin mới, EDIT: bản sửa). Mỗi tin tối đa 1 bản chờ duyệt.
 */

const EDITABLE = ['DRAFT', 'CHANGES_REQUESTED', 'REJECTED', 'PUBLISHED', 'PAUSED'];
const LIVE = ['PUBLISHED', 'PAUSED'];
const SUBMITTABLE = ['DRAFT', 'CHANGES_REQUESTED', 'REJECTED', ...LIVE];

const loadContext = async (userId) => {
  const [profile, lookup] = await Promise.all([ensureProfile(userId), getCatalogLookup()]);
  return { profile, lookup, employer: employerContext(profile, lookup) };
};

const pendingOf = (job) => job.revisions?.[0] ?? null;

/** Nội dung NTD đang sửa: bản làm việc (tin đã công khai) hoặc nội dung trong các cột */
const editingContent = (job) => (job.workingCopy ? { ...blankContent(), ...job.workingCopy } : rowToContent(job));

/** Tin trả về cho NTD: job + pendingRevision? + lastModeration? + live? (bản đang công khai) */
export const employerView = (job, ctx) => {
  const editing = editingContent(job);
  const status = JOB_STATUS_TO_API[job.status];
  return {
    ...resolveContent(editing, ctx.employer, ctx.lookup),
    id: job.id,
    publicId: `T${job.id}`,
    slug: jobSlug(editing.title),
    status,
    isExpired: isJobExpired(job),
    version: job.version,
    publishedAt: job.publishedAt,
    closedAt: job.closedAt,
    closedReason: job.closedReason,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    live: LIVE.includes(job.status) ? resolveContent(rowToContent(job), ctx.employer, ctx.lookup) : null,
    pendingRevision: presentRevision(pendingOf(job), ctx.employer, ctx.lookup),
    lastModeration: presentModeration(job.moderationLogs?.[0]),
  };
};

const loadJob = async (idParam, ctx) => {
  const id = toId(idParam);
  const job = id ? await repo.findJob(id, ctx.profile.id) : null;
  if (!job) throw notFound('Không tìm thấy tin tuyển dụng');
  return job;
};

const reload = async (id, ctx) => employerView(await repo.findJob(id, ctx.profile.id), ctx);

/** Điền tên kỹ năng từ CSDL; bỏ kỹ năng không tồn tại */
const withSkillNames = async (content) => {
  if (!content.skills.length) return content;
  const rows = new Map((await repo.findSkills(content.skills.map((s) => s.id))).map((s) => [s.id, s.name]));
  return { ...content, skills: content.skills.filter((s) => rows.has(s.id)).map((s) => ({ ...s, name: rows.get(s.id) })) };
};

/** Chuẩn hoá body (lỗi kiểu / độ dài → 422) */
const sanitize = async (body, base) => {
  const { content, fields } = sanitizeContent(body ?? {}, base);
  assertValid(fields);
  return withSkillNames(content);
};

/** Ghi nội dung vào các cột (+ kỹ năng, khung giờ) */
const writeColumns = async (tx, jobId, content, ctx, expectedVersion, extra = {}) => {
  const { columns, jobTypes, skills, schedules } = contentToColumns(content, ctx.employer, ctx.lookup);
  const count = await repo.bumpJob(tx, jobId, expectedVersion, { ...columns, ...extra });
  if (!count) return 0;
  await repo.replaceJobChildren(tx, jobId, { jobTypes, skills, schedules });
  return count;
};

// ---------------- Danh sách ----------------

/** GET /employer/jobs?status=&q=&sort=updated|deadline&page=&pageSize= → { items, total, counts } */
export const list = async (userId, query) => {
  const ctx = await loadContext(userId);
  const jobs = await repo.listEmployerJobs(ctx.profile.id);

  const counts = { all: jobs.length };
  jobs.forEach((j) => {
    const s = employerJobStatus(j);
    counts[s] = (counts[s] ?? 0) + 1;
  });

  const rows = jobs.map((job) => ({ job, content: resolveContent(editingContent(job), ctx.employer, ctx.lookup) }));
  let filtered = rows;
  if (query.status && query.status !== 'all') filtered = filtered.filter((r) => employerJobStatus(r.job) === query.status);
  const q = normalizeText(query.q ?? '');
  if (q) filtered = filtered.filter((r) => normalizeText(r.content.title).includes(q));

  // Hạn nộp hiển thị: của bản đang công khai nếu có
  const deadlineOf = (r) => (LIVE.includes(r.job.status) ? rowToContent(r.job).applicationDeadline : r.content.applicationDeadline);
  filtered.sort((a, b) =>
    query.sort === 'deadline'
      ? (deadlineOf(a) ?? '9999').localeCompare(deadlineOf(b) ?? '9999') || b.job.updatedAt - a.job.updatedAt
      : b.job.updatedAt - a.job.updatedAt,
  );

  const page = paginate(filtered, parsePaging(query, { defaultSize: 10, maxSize: 50 }));
  const applications = await repo.applicationCounts(page.items.map(({ job }) => job.id));
  return {
    ...page,
    counts,
    items: page.items.map(({ job, content }) => {
      const status = employerJobStatus(job);
      const lastModeration = presentModeration(job.moderationLogs?.[0]);
      const pending = pendingOf(job);
      return {
        id: job.id,
        publicId: `T${job.id}`,
        slug: jobSlug(content.title),
        title: content.title,
        status,
        industryId: content.industryId,
        industryName: content.industryName,
        wardName: content.area.ward,
        provinceName: content.area.province,
        applicationDeadline: deadlineOf({ job, content }),
        updatedAt: job.updatedAt,
        publishedAt: job.publishedAt,
        hasPendingRevision: pending?.kind === 'EDIT',
        reason: ['changes_requested', 'rejected', 'hidden'].includes(status) ? lastModeration?.reason ?? null : null,
        lastModeration,
        closedReason: job.closedReason,
        newApplications: applications.get(job.id)?.fresh ?? 0,
        totalApplications: applications.get(job.id)?.total ?? 0,
      };
    }),
  };
};

/** GET /employer/jobs/:id */
export const get = async (userId, idParam) => {
  const ctx = await loadContext(userId);
  return employerView(await loadJob(idParam, ctx), ctx);
};

// ---------------- Tạo / sửa nháp ----------------

/** POST /employer/jobs → tin nháp */
export const create = async (userId, body) => {
  const ctx = await loadContext(userId);
  const content = await sanitize(body, blankContent());
  const { columns, jobTypes, skills, schedules } = contentToColumns(content, ctx.employer, ctx.lookup);
  const job = await repo.createJob({
    ...columns,
    employerProfileId: ctx.profile.id,
    status: 'DRAFT',
    jobTypes: { create: jobTypes },
    skills: { create: skills },
    schedules: { create: schedules },
  });
  return employerView(job, ctx);
};

/** PUT /employer/jobs/:id { ..., version } — tin đang công khai: lưu vào bản làm việc, chưa ảnh hưởng trang công khai */
export const update = async (userId, idParam, body) => {
  const ctx = await loadContext(userId);
  const job = await loadJob(idParam, ctx);
  if (!Number.isInteger(Number(body?.version))) throw validationError({ version: 'Thiếu version' });
  if (Number(body.version) !== job.version) throw versionConflict(job.version);
  if (!EDITABLE.includes(job.status)) throw new ApiError(409, 'INVALID_STATUS', 'Tin ở trạng thái này không sửa được');
  if (pendingOf(job)) throw new ApiError(409, 'PENDING_REVISION_EXISTS', 'Tin đã có bản sửa chờ duyệt');

  const content = await sanitize(body, editingContent(job));
  const ok = await repo.transaction(async (tx) =>
    LIVE.includes(job.status)
      ? repo.bumpJob(tx, job.id, job.version, { workingCopy: content })
      : // Tin bị gỡ về "Cần chỉnh sửa" có thể còn bản làm việc: nội dung vừa lưu đã gồm bản đó
        writeColumns(tx, job.id, content, ctx, job.version, { workingCopy: repo.JSON_NULL }),
  );
  if (!ok) throw versionConflict();
  return reload(job.id, ctx);
};

/**
 * PATCH /employer/jobs/:id/quick { headcount?, applicationDeadline?, version? } — không cần duyệt lại
 * Ghi có kiểm tra version: bản làm việc / bản chờ duyệt được ghép từ bản vừa đọc, nên nếu tin vừa bị sửa
 * ở nơi khác (tab khác, Admin duyệt…) thì trả 409 thay vì ghi đè.
 */
export const quickUpdate = async (userId, idParam, body = {}) => {
  const ctx = await loadContext(userId);
  const job = await loadJob(idParam, ctx);
  if (body.version !== undefined && body.version !== null) {
    if (!Number.isInteger(Number(body.version))) throw validationError({ version: 'version không hợp lệ' });
    if (Number(body.version) !== job.version) throw versionConflict(job.version);
  }
  if (['CLOSED', 'HIDDEN'].includes(job.status)) throw new ApiError(409, 'INVALID_STATUS', 'Tin ở trạng thái này không sửa được');

  const patch = {};
  const fields = {};
  if (body.headcount !== undefined) {
    const n = Number(body.headcount);
    if (!Number.isInteger(n) || n < 1 || n > 1000) fields.headcount = 'Số lượng cần tuyển từ 1 đến 1000';
    else patch.headcount = n;
  }
  if (body.applicationDeadline !== undefined) {
    const message = validateDeadline(body.applicationDeadline);
    if (message) fields.applicationDeadline = message;
    else patch.applicationDeadline = body.applicationDeadline;
  }
  assertValid(fields);
  if (!Object.keys(patch).length) throw validationError({ headcount: 'Không có thay đổi' });

  const pending = pendingOf(job);
  const ok = await repo.transaction(async (tx) => {
    const count = await repo.bumpJob(tx, job.id, job.version, {
      ...(patch.headcount !== undefined && { headcount: patch.headcount }),
      ...(patch.applicationDeadline !== undefined && { applicationDeadline: dateOnlyToDb(patch.applicationDeadline) }),
      ...(job.workingCopy && { workingCopy: { ...job.workingCopy, ...patch } }),
    });
    if (!count) return false;
    if (pending && !(await repo.updatePendingRevisionData(tx, pending.id, { ...pending.data, ...patch }))) {
      throw new ApiError(409, 'REVISION_CHANGED', 'Bản chờ duyệt vừa được Admin xử lý, vui lòng tải lại');
    }
    await repo.auditJob(tx, job.id, 'job_post.quick_updated', {
      changes: [
        patch.headcount !== undefined && change('headcount', 'Số lượng cần tuyển', job.headcount, patch.headcount),
        patch.applicationDeadline !== undefined &&
          change('applicationDeadline', 'Hạn nộp hồ sơ', dbToDateOnly(job.applicationDeadline), patch.applicationDeadline),
      ],
    });
    return true;
  });
  if (!ok) throw versionConflict();
  return reload(job.id, ctx);
};

// ---------------- Gửi duyệt / rút ----------------

/** POST /employer/jobs/:id/submit → revision | 403 EMPLOYER_NOT_VERIFIED | 409 PENDING_REVISION_EXISTS | 422 {fields} */
export const submit = async (userId, idParam) => {
  const ctx = await loadContext(userId);
  const job = await loadJob(idParam, ctx);
  if (!isEmployerVerified(ctx.profile)) {
    throw new ApiError(403, 'EMPLOYER_NOT_VERIFIED', 'Cần xác minh đơn vị trước khi gửi duyệt');
  }
  if (pendingOf(job)) throw new ApiError(409, 'PENDING_REVISION_EXISTS', 'Tin đã có bản đang chờ duyệt');
  if (!SUBMITTABLE.includes(job.status)) throw new ApiError(409, 'INVALID_STATUS', 'Tin ở trạng thái này không gửi duyệt được');

  const content = editingContent(job);
  const fields = validateForSubmit(content, {
    employerHasAddress: Boolean(ctx.employer.chain.wardId && ctx.employer.address),
  });
  const industry = ctx.lookup.industries.get(content.industryId);
  if (content.industryId && !fields.industryId && !industry?.isActive) fields.industryId = 'Ngành này đã ngừng dùng, vui lòng chọn ngành khác';
  if ((content.jobTypeIds ?? []).some((id) => !ctx.lookup.jobTypes.get(id)?.isActive)) fields.jobTypeIds = 'Có loại hình đã ngừng dùng, vui lòng bỏ chọn';
  if (!content.useEmployerAddress && !fields.location && !normalizeChain(ctx.lookup.locations, content.location).wardId) {
    fields.location = 'Khu vực không hợp lệ, vui lòng chọn lại';
  }
  if (Object.keys(fields).length) throw validationError(fields, 'Tin còn thiếu thông tin');

  const live = LIVE.includes(job.status);
  const revision = await repo.transaction(async (tx) => {
    // Nội dung gửi duyệt lấy từ bản vừa đọc → tin vừa bị sửa ở nơi khác thì báo xung đột thay vì gửi bản cũ
    if (!(await repo.bumpJob(tx, job.id, job.version, live ? {} : { status: 'PENDING' }))) throw versionConflict();
    const created = await repo.createRevision(tx, { jobPostId: job.id, kind: live ? 'EDIT' : 'NEW', data: content });
    await repo.addLog(tx, {
      jobPostId: job.id,
      action: live ? 'submit_revision' : 'submit',
      actorId: userId,
      actorName: ctx.profile.companyName || 'Nhà tuyển dụng',
    }, { from: job.status });
    return created;
  });

  const view = await reload(job.id, ctx);
  return { ...presentRevision(revision, ctx.employer, ctx.lookup), job: view };
};

/** POST /employer/jobs/:id/withdraw-revision — tin mới → về nháp; bản sửa → quay lại bản làm việc */
export const withdrawRevision = async (userId, idParam) => {
  const ctx = await loadContext(userId);
  const job = await loadJob(idParam, ctx);
  const pending = pendingOf(job);
  if (!pending) throw new ApiError(409, 'NO_PENDING_REVISION', 'Không có bản nào đang chờ duyệt');

  const ok = await repo.transaction(async (tx) => {
    if (!(await repo.settleRevision(tx, pending.id, { status: 'WITHDRAWN', decidedAt: new Date() }))) return false;
    await repo.bumpJob(tx, job.id, null, pending.kind === 'NEW' ? { status: 'DRAFT' } : { workingCopy: pending.data });
    await repo.addLog(tx, { jobPostId: job.id, action: 'withdraw', actorId: userId, actorName: ctx.profile.companyName || 'Nhà tuyển dụng' }, { from: job.status });
    return true;
  });
  if (!ok) throw new ApiError(409, 'REVISION_CHANGED', 'Bản chờ duyệt vừa được Admin xử lý');
  return reload(job.id, ctx);
};

// ---------------- Trạng thái, nhân bản, xoá ----------------

const TRANSITIONS = { paused: ['PUBLISHED'], open: ['PAUSED'], closed: ['PUBLISHED', 'PAUSED'] };

/** POST /employer/jobs/:id/status { to: 'paused'|'open'|'closed', reason? } */
export const changeStatus = async (userId, idParam, body = {}) => {
  const ctx = await loadContext(userId);
  const job = await loadJob(idParam, ctx);
  const allowedFrom = TRANSITIONS[body.to];
  if (!allowedFrom || !allowedFrom.includes(job.status)) throw new ApiError(409, 'INVALID_STATUS', 'Không thể chuyển trạng thái này');

  const data = { status: JOB_STATUS_TO_DB[body.to] };
  const pending = pendingOf(job);
  if (body.to === 'closed') {
    const reason = trimOrNull(body.reason);
    if (!reason) throw validationError({ reason: 'Vui lòng chọn lý do' });
    if (reason.length > 500) throw validationError({ reason: 'Lý do tối đa 500 ký tự' });
    Object.assign(data, { closedReason: reason, closedAt: new Date(), workingCopy: repo.JSON_NULL });
  }

  await repo.transaction(async (tx) => {
    // Đóng tin → huỷ luôn bản sửa đang chờ
    if (body.to === 'closed' && pending) await repo.settleRevision(tx, pending.id, { status: 'WITHDRAWN', decidedAt: new Date() });
    await repo.bumpJob(tx, job.id, null, data);
    await repo.auditJob(tx, job.id, 'job_post.status_changed', { from: job.status, metadata: { reason: data.closedReason } });
  });
  return reload(job.id, ctx);
};

/** POST /employer/jobs/:id/duplicate → tin nháp mới */
export const duplicate = async (userId, idParam) => {
  const ctx = await loadContext(userId);
  const job = await loadJob(idParam, ctx);
  const source = rowToContent(job);
  const content = { ...source, title: `${source.title} (bản sao)`.slice(0, 200), applicationDeadline: null };
  const { columns, jobTypes, skills, schedules } = contentToColumns(content, ctx.employer, ctx.lookup);
  const copy = await repo.createJob({
    ...columns,
    employerProfileId: ctx.profile.id,
    status: 'DRAFT',
    jobTypes: { create: jobTypes },
    skills: { create: skills },
    schedules: { create: schedules },
  });
  return employerView(copy, ctx);
};

/** DELETE /employer/jobs/:id — chỉ tin nháp */
export const remove = async (userId, idParam) => {
  const ctx = await loadContext(userId);
  const job = await loadJob(idParam, ctx);
  if (job.status !== 'DRAFT') throw new ApiError(409, 'INVALID_STATUS', 'Chỉ xoá được tin nháp');
  await repo.transaction(async (tx) => {
    await repo.auditJob(tx, job.id, 'job_post.deleted');
    await repo.deleteJob(tx, job.id);
  });
};
