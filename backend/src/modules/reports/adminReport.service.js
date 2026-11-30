import { publicOutcomeOf, NOTE_TEMPLATES, REPORT_CONFIG, REPORT_RESOLUTIONS, RESOLUTION_TO_API } from '../../config/reports.js';
import { getCatalogLookup } from '../../services/catalogLookup.js';
import { statusChange, writeAudit } from '../../services/audit.js';
import { idempotent } from '../../services/idempotency.js';
import { createOutbox } from '../../services/notifier.js';
import ApiError from '../../utils/ApiError.js';
import { isIsoDate } from '../../utils/date.js';
import { EMPLOYER_STATUS_TO_API, JOB_STATUS_TO_API } from '../../utils/enums.js';
import { notFound, paginate, parsePaging, toBool, toId, validationError } from '../../utils/http.js';
import { addDays, vnDateTime } from '../../utils/vnTime.js';
import { presentFile } from '../files/file.service.js';
import { employerContext } from '../jobs/job.presenter.js';
import * as jobRepo from '../jobs/job.repository.js';
import { detail as moderationDetail } from '../jobs/moderation.service.js';
import { hideJob, LIVE_STATUSES, requireJobChanges } from '../jobs/takedown.js';
import { emailMismatchError, lockAccount, LOCK_TX_OPTIONS, lockTargetError, parseLockInput } from '../users/accountLock.js';
import * as repo from './report.repository.js';
import { displayNameOf, REPORT_STATUS_TO_API, reportIdOf } from './report.service.js';
import { parseNote, parseResolveInput } from './report.validation.js';

/**
 * Admin xử lý báo cáo vi phạm (Đợt 4 — Bước 1.3).
 * Nhận xử lý là cập nhật có điều kiện ở CSDL → hai Admin không thể cùng nhận một báo cáo.
 */

const HOUR = 3_600_000;
const TABS = {
  pending: { status: 'PENDING' },
  reviewing: { status: 'REVIEWING' },
  resolved: { status: { in: ['RESOLVED', 'REJECTED'] } },
};
const SORTS = ['severity', 'oldest', 'newest'];

const targetIdOf = (r) => (r.targetType === 'JOB_POST' ? r.jobPostId : r.employerProfileId);
const targetKeyOf = (r) => (targetIdOf(r) ? `${r.targetType}:${targetIdOf(r)}` : `REPORT:${r.id}`);
const presentTarget = (r) => ({
  type: r.targetType === 'JOB_POST' ? 'job_post' : 'employer',
  id: targetIdOf(r),
  title: (r.targetType === 'JOB_POST' ? r.jobPost?.title : r.employerProfile?.companyName) || r.targetLabel,
  employerName: r.employerProfile?.companyName ?? null,
});
const presentAdmin = (user) => (user ? { id: user.id, name: displayNameOf(user) } : null);
const resolutionOf = (r) => RESOLUTION_TO_API[r.resolution] ?? null;

const COMPARATORS = {
  severity: (a, b) => b.severity - a.severity || a.createdAt - b.createdAt || a.id - b.id,
  oldest: (a, b) => a.createdAt - b.createdAt || a.id - b.id,
  newest: (a, b) => b.createdAt - a.createdAt || b.id - a.id,
};

/** Số báo cáo đang mở theo đối tượng */
const openCounts = async () => {
  const counts = new Map();
  (await repo.openTargets()).forEach((r) => counts.set(targetKeyOf(r), (counts.get(targetKeyOf(r)) ?? 0) + 1));
  return counts;
};

/**
 * GET /admin/reports?tab=pending|reviewing|resolved&scope=mine|all&reasonId=&targetType=&from=&to=&grouped=&sort=&page=&pageSize=
 * grouped=1: mỗi đối tượng một mục (reportCount, reportIds).
 */
export const list = async (admin, query = {}) => {
  const tab = Object.hasOwn(TABS, query.tab ?? '') ? query.tab : 'pending';
  const createdAt = {
    ...(isIsoDate(query.from) && { gte: vnDateTime(query.from) }),
    ...(isIsoDate(query.to) && { lt: addDays(vnDateTime(query.to), 1) }),
  };
  const reasonId = toId(query.reasonId);
  const where = {
    ...TABS[tab],
    ...(tab === 'reviewing' && query.scope !== 'all' && { handledById: admin.id }),
    ...(reasonId && { reasonId }),
    ...(query.targetType === 'job_post' && { targetType: 'JOB_POST' }),
    ...(query.targetType === 'employer' && { targetType: 'EMPLOYER' }),
    ...(Object.keys(createdAt).length && { createdAt }),
  };
  const sort = SORTS.includes(query.sort) ? query.sort : tab === 'resolved' ? 'newest' : 'severity';
  const grouped = toBool(query.grouped);
  // Vượt giới hạn nạp: ưu tiên đúng thứ tự đang xem
  const orderBy = { severity: [{ severity: 'desc' }, { createdAt: 'asc' }], oldest: [{ createdAt: 'asc' }], newest: [{ createdAt: 'desc' }] }[sort];
  const [rows, open, counts] = await Promise.all([repo.listQueue(where, orderBy), openCounts(), repo.countByTab(admin.id)]);
  rows.sort(COMPARATORS[sort]);

  const now = Date.now();
  const present = (r) => ({
    id: r.id,
    severity: r.severity,
    reason: r.reasonType?.name ?? 'Khác',
    target: presentTarget(r),
    status: REPORT_STATUS_TO_API[r.status],
    createdAt: r.createdAt,
    waitingHours: Math.floor((now - r.createdAt) / HOUR),
    otherOpenCount: Math.max(0, (open.get(targetKeyOf(r)) ?? 0) - (repo.OPEN_STATUSES.includes(r.status) ? 1 : 0)),
    assignedTo: presentAdmin(r.handledBy),
    resolution: resolutionOf(r),
    resolvedAt: tab === 'resolved' ? r.handledAt : null,
  });

  let items;
  if (grouped) {
    const groups = new Map();
    rows.forEach((r) => groups.set(targetKeyOf(r), [...(groups.get(targetKeyOf(r)) ?? []), r]));
    // Map giữ thứ tự mục đầu tiên của nhóm = thứ tự sắp xếp đang chọn
    items = [...groups.values()].map((group) => {
      const oldest = group.reduce((a, b) => (a.createdAt <= b.createdAt ? a : b));
      return {
        ...present(group[0]),
        severity: Math.max(...group.map((r) => r.severity)),
        waitingHours: Math.floor((now - oldest.createdAt) / HOUR),
        reasons: [...new Set(group.map((r) => r.reasonType?.name ?? 'Khác'))],
        reportCount: group.length,
        reportIds: group.map((r) => r.id),
      };
    });
  } else {
    items = rows.map(present);
  }
  return { ...paginate(items, parsePaging(query, { defaultSize: 20, maxSize: 100 })), tab, grouped, sort, counts };
};

const loadReport = async (idParam, db) => {
  const report = await repo.findReport(reportIdOf(idParam), db);
  if (!report) throw notFound('Không tìm thấy báo cáo');
  return report;
};

const isOpen = (r) => repo.OPEN_STATUSES.includes(r.status);
const isMine = (r, admin) => r.status === 'REVIEWING' && r.handledById === admin.id;
const canAssign = (r) => r.status === 'PENDING' || (r.status === 'REVIEWING' && !r.handledById);

const allowedActionsOf = (r, admin) => {
  if (canAssign(r)) return ['assign'];
  return isMine(r, admin) ? ['note', 'resolve'] : [];
};

/** Các kết luận chọn được cho báo cáo (alreadyApplied: đối tượng đã ở trạng thái đó, chỉ đóng báo cáo) */
const resolutionOptions = (report, job) => {
  const lockedAlready = report.employerProfile?.user.status === 'LOCKED';
  const available = {
    no_violation: true,
    warning: Boolean(report.employerProfile),
    request_changes: Boolean(job) && LIVE_STATUSES.includes(job.status),
    job_hidden: Boolean(job) && [...LIVE_STATUSES, 'HIDDEN'].includes(job.status),
    account_locked: Boolean(report.employerProfile),
  };
  const applied = { job_hidden: job?.status === 'HIDDEN', account_locked: lockedAlready };
  return Object.entries(REPORT_RESOLUTIONS)
    .filter(([key]) => available[key])
    .map(([key, r]) => ({
      value: key,
      label: r.label,
      consequence: applied[key]
        ? key === 'job_hidden'
          ? 'Tin đang bị ẩn. Báo cáo được đóng với kết luận này, không thay đổi gì thêm.'
          : 'Tài khoản đang bị khoá. Báo cáo được đóng với kết luận này, không thay đổi gì thêm.'
        : r.consequence,
      needsMessage: Boolean(r.needsMessage) && !applied[key],
      alreadyApplied: Boolean(applied[key]),
    }));
};

const presentAction = (a) => ({
  id: a.id,
  type: a.actionType,
  actor: a.actorName,
  note: a.note,
  resolution: RESOLUTION_TO_API[a.resolution] ?? null,
  createdAt: a.createdAt,
});

const buildTarget = async (report) => {
  const target = presentTarget(report);
  if (report.targetType === 'JOB_POST') {
    // Cùng dữ liệu trang kiểm duyệt → frontend dùng JobDetailView mode="moderation"
    const moderation = report.jobPostId ? await moderationDetail(report.jobPostId) : null;
    return { ...target, status: moderation?.status ?? null, deleted: !moderation, moderation };
  }
  const profile = report.employerProfile;
  if (!profile) return { ...target, deleted: true };
  const ctx = employerContext(profile, await getCatalogLookup());
  return {
    ...target,
    deleted: false,
    employer: {
      ...ctx,
      description: profile.description ?? '',
      website: profile.website ?? '',
      verificationStatus: EMPLOYER_STATUS_TO_API[profile.verificationStatus],
    },
  };
};

/** GET /admin/reports/:id */
export const detail = async (admin, idParam) => {
  const report = await loadReport(idParam);
  const profile = report.employerProfile;
  const [target, related, [others, otherCount], employerData, job] = await Promise.all([
    buildTarget(report),
    repo.findRelated(report),
    repo.findReporterOthers(report),
    profile
      ? Promise.all([jobRepo.employerJobSummary(profile.id), repo.findPastByEmployer(profile.id, report.id), getCatalogLookup()])
      : null,
    report.jobPostId ? jobRepo.findJob(report.jobPostId) : null,
  ]);
  const allowedActions = allowedActionsOf(report, admin);

  let employerSummary = null;
  if (employerData) {
    const [summary, [past, pastTotal], lookup] = employerData;
    const ctx = employerContext(profile, lookup);
    employerSummary = {
      id: profile.id,
      userId: profile.userId,
      email: profile.user.email,
      slug: ctx.slug,
      name: ctx.name,
      logoUrl: ctx.logoUrl,
      verifiedAt: ctx.verifiedAt,
      joinedAt: profile.createdAt,
      jobsPosted: summary.posted,
      jobsRejectedOrHidden: summary.rejectedOrHidden,
      accountStatus: profile.user.status.toLowerCase(),
      lockable: !lockTargetError(profile.user, admin.id) && profile.user.status !== 'LOCKED',
      otherReportCount: pastTotal,
      pastReports: past.map((r) => ({
        id: r.id,
        targetTitle: r.targetLabel,
        reason: r.reasonType?.name ?? 'Khác',
        severity: r.severity,
        resolution: resolutionOf(r),
        resolvedAt: r.handledAt,
      })),
    };
  }

  return {
    report: {
      id: report.id,
      severity: report.severity,
      reason: report.reasonType?.name ?? 'Khác',
      description: report.description ?? '',
      status: REPORT_STATUS_TO_API[report.status],
      createdAt: report.createdAt,
      waitingHours: Math.floor(((isOpen(report) ? Date.now() : (report.handledAt ?? report.updatedAt)) - report.createdAt) / HOUR),
      assignedTo: presentAdmin(report.handledBy),
      assignedToMe: report.handledById === admin.id,
      assignedAt: report.assignedAt,
      resolution: resolutionOf(report),
      resolutionNote: report.resolutionNote,
      resolvedAt: isOpen(report) ? null : report.handledAt,
      publicOutcome: publicOutcomeOf(report),
    },
    /** Chỉ Admin thấy người báo cáo */
    reporter: {
      id: report.reporter.id,
      name: displayNameOf(report.reporter),
      email: report.reporter.email,
      role: report.reporter.role.code.toLowerCase(),
      otherCount,
      otherReports: others.map((r) => ({
        id: r.id,
        targetTitle: r.targetLabel,
        reason: r.reasonType?.name ?? 'Khác',
        status: REPORT_STATUS_TO_API[r.status],
        resolution: resolutionOf(r),
        createdAt: r.createdAt,
      })),
    },
    evidences: report.evidences.map((e) => presentFile(e.file)),
    target,
    employerSummary,
    related: related.map((r) => ({
      id: r.id,
      reason: r.reasonType?.name ?? 'Khác',
      severity: r.severity,
      status: REPORT_STATUS_TO_API[r.status],
      reporterName: displayNameOf(r.reporter),
      assignedTo: presentAdmin(r.handledBy),
      resolution: resolutionOf(r),
      createdAt: r.createdAt,
      /** Có thể kết luận cùng báo cáo này */
      canResolveTogether: canAssign(r) || isMine(r, admin),
    })),
    actions: report.actions.map(presentAction),
    allowedActions,
    resolutions: allowedActions.includes('resolve') ? resolutionOptions(report, job) : [],
    noteTemplates: NOTE_TEMPLATES,
    limits: { note: REPORT_CONFIG.noteMax, message: REPORT_CONFIG.messageMax },
  };
};

const adminIdentity = async (admin, db) => ({ id: admin.id, name: displayNameOf(await repo.findUserSummary(admin.id, db)) || 'Quản trị viên' });

/** Lỗi khi không nhận / xử lý được báo cáo vì trạng thái đã đổi */
const unavailable = (report) => {
  if (!isOpen(report)) return new ApiError(409, 'ALREADY_RESOLVED', 'Báo cáo này đã được kết luận');
  if (report.status === 'PENDING') return new ApiError(409, 'NOT_ASSIGNED', 'Bạn cần nhận xử lý báo cáo trước');
  return new ApiError(409, 'ALREADY_ASSIGNED', `Đang được ${displayNameOf(report.handledBy)} xử lý`, { assignedTo: presentAdmin(report.handledBy) });
};

/** POST /admin/reports/:id/assign → chi tiết | 409 ALREADY_ASSIGNED { assignedTo } | 409 ALREADY_RESOLVED */
export const assign = async (admin, idParam) => {
  const id = reportIdOf(idParam);
  const identity = await adminIdentity(admin);
  await repo.transaction(async (tx) => {
    const now = new Date();
    const { count } = await tx.report.updateMany({
      where: { id, OR: [{ status: 'PENDING' }, { status: 'REVIEWING', handledById: null }] },
      data: { status: 'REVIEWING', handledById: admin.id, assignedAt: now },
    });
    const report = await loadReport(id, tx);
    if (!count) {
      if (isMine(report, admin)) return; // Bấm hai lần
      throw unavailable(report);
    }
    await tx.reportAction.create({ data: { reportId: id, actionType: 'assigned', actorId: admin.id, actorName: identity.name, createdAt: now } });
    await writeAudit(tx, {
      action: 'report.assigned',
      entity: { type: 'report', id, label: report.targetLabel },
      changes: [statusChange('report', 'PENDING', 'REVIEWING')],
    });
  });
  return detail(admin, id);
};

/** POST /admin/reports/:id/actions { actionType: 'note', note } — ghi chú nội bộ, thêm nhiều lần */
export const addAction = async (admin, idParam, body = {}) => {
  if (body.actionType !== 'note') throw validationError({ actionType: 'Chỉ hỗ trợ ghi chú (note)' });
  const note = parseNote(body.note);
  const report = await loadReport(idParam);
  if (!isMine(report, admin)) throw unavailable(report);
  const identity = await adminIdentity(admin);
  await repo.transaction(async (tx) => {
    await tx.reportAction.create({ data: { reportId: report.id, actionType: 'note', actorId: admin.id, actorName: identity.name, note } });
    await writeAudit(tx, {
      action: 'report.noted',
      entity: { type: 'report', id: report.id, label: report.targetLabel },
      summary: note,
    });
  });
  return detail(admin, report.id);
};

const REPORTER_LINK = { STUDENT: '/sinh-vien/bao-cao', EMPLOYER: '/ntd/bao-cao' };

/** Đóng một báo cáo (có điều kiện) + lịch sử, nhật ký, báo kết quả chung cho người gửi */
const closeReport = async (tx, report, { where, admin, resolution, note, now, outbox }) => {
  const { count } = await tx.report.updateMany({
    where: { id: report.id, ...where },
    data: {
      status: 'RESOLVED',
      openKey: null,
      resolution: resolution.db,
      resolutionNote: note,
      handledById: admin.id,
      handledAt: now,
      ...(!report.assignedAt && { assignedAt: now }),
    },
  });
  if (!count) return false;
  await tx.reportAction.create({
    data: { reportId: report.id, actionType: 'resolved', actorId: admin.id, actorName: admin.name, note, resolution: resolution.db, createdAt: now },
  });
  await writeAudit(tx, {
    action: 'report.resolved',
    entity: { type: 'report', id: report.id, label: report.targetLabel },
    changes: [statusChange('report', report.status, 'RESOLVED')],
    metadata: { resolution: resolution.label, note },
  });
  const outcome = publicOutcomeOf({ status: 'RESOLVED', resolution: resolution.db, targetType: report.targetType });
  await outbox.notify(tx, {
    userId: report.reporterId,
    type: 'report.resolved',
    title: 'Kết quả báo cáo vi phạm',
    body: `${report.targetLabel} — ${outcome}. Cảm ơn bạn đã giúp cộng đồng an toàn hơn.`,
    linkUrl: REPORTER_LINK[report.reporter.role.code] ?? '/thong-bao',
    dedupeKey: `report.resolved:${report.id}`,
  });
  return true;
};

/** Áp dụng hậu quả của kết luận lên tin / tài khoản NTD (một lần, dù kết luận nhiều báo cáo) */
const applyEffect = async (tx, report, { key, message, lock, admin, outbox, now }) => {
  const metadata = { reportId: report.id };
  if (key === 'warning') {
    await outbox.notify(tx, {
      userId: report.employerProfile.userId,
      type: 'account.warning',
      title: 'Cảnh báo từ quản trị viên',
      body: `${report.targetType === 'JOB_POST' ? `Tin "${report.targetLabel}": ` : ''}${message}`,
      linkUrl: report.jobPostId ? `/ntd/tin/${report.jobPostId}/sua` : '/ntd/ho-so',
    });
  } else if (key === 'request_changes' || key === 'job_hidden') {
    const job = await jobRepo.findJob(report.jobPostId);
    if (key === 'request_changes') await requireJobChanges(tx, job, { admin, reason: message, outbox, now, metadata });
    else if (job.status !== 'HIDDEN') await hideJob(tx, job, { admin, reason: message, outbox, now, metadata });
  } else if (key === 'account_locked' && lock) {
    await lockAccount(tx, { target: report.employerProfile.user, admin, ...lock, reportId: report.id, outbox, now });
  }
};

/**
 * POST /admin/reports/:id/resolve  (Idempotency-Key)
 *   { resolution, note, warningMessage?, applyToRelatedIds?: [id], lock?: { reason, publicMessage, confirmEmail } }
 * Khoá tài khoản và kết luận báo cáo nằm trong CÙNG transaction.
 * → { resolvedIds, skipped: [{ id, reason }], resolution }
 */
export const resolve = async (admin, idParam, body, idempotencyKey) => {
  const input = parseResolveInput(body);
  const id = reportIdOf(idParam);

  return idempotent(admin, idempotencyKey, `report.resolve:${id}`, async () => {
    const report = await loadReport(id);
    if (!isMine(report, admin)) throw unavailable(report);
    const job = report.jobPostId ? await jobRepo.findJob(report.jobPostId) : null;
    const option = resolutionOptions(report, job).find((o) => o.value === input.key);
    if (!option) {
      throw new ApiError(409, 'RESOLUTION_NOT_ALLOWED', 'Không áp dụng được kết luận này với trạng thái hiện tại của đối tượng', {
        targetStatus: job ? JOB_STATUS_TO_API[job.status] : null,
      });
    }

    if (option.needsMessage && !input.message) throw validationError({ warningMessage: 'Vui lòng nhập nội dung gửi nhà tuyển dụng' });

    let lock = null;
    if (input.key === 'account_locked' && !option.alreadyApplied) {
      const target = report.employerProfile.user;
      const denied = lockTargetError(target, admin.id);
      if (denied) throw denied;
      const parsed = parseLockInput(body.lock, target);
      if (Object.keys(parsed.fields).length) throw validationError(parsed.fields);
      if (parsed.emailMismatch) throw emailMismatchError();
      lock = parsed.data;
    }

    const identity = await adminIdentity(admin);
    const related = input.relatedIds.length
      ? await repo.db.report.findMany({
          where: { ...repo.sameTargetWhere(report), id: { in: input.relatedIds.filter((x) => x !== id) } },
          include: { reporter: { select: { role: { select: { code: true } } } } },
        })
      : [];
    const now = new Date();
    const outbox = createOutbox();
    const result = await repo.transaction(async (tx) => {
      const shared = { admin: identity, resolution: input.config, note: input.note, now, outbox };
      if (!(await closeReport(tx, report, { ...shared, where: { status: 'REVIEWING', handledById: admin.id } }))) {
        throw unavailable(await loadReport(id, tx));
      }
      await applyEffect(tx, report, { key: input.key, message: input.message, lock, admin: identity, outbox, now });

      const resolvedIds = [id];
      const skipped = [];
      const free = { OR: [{ status: 'PENDING' }, { status: 'REVIEWING', handledById: null }, { status: 'REVIEWING', handledById: admin.id }] };
      for (const other of related) {
        if (await closeReport(tx, other, { ...shared, where: free })) resolvedIds.push(other.id);
        else skipped.push({ id: other.id, reason: isOpen(other) ? 'assigned_to_other' : 'already_resolved' });
      }
      return { resolvedIds, skipped };
    }, LOCK_TX_OPTIONS);
    outbox.flush();
    return { ...result, resolution: input.key };
  });
};
