import { AUDIT_EXPORT_MAX, STATUS_LABELS } from '../../config/audit.js';
import { LOCK_CONFIG, LOCK_REASONS, RESOLUTION_TO_API } from '../../config/reports.js';
import { writeAudit } from '../../services/audit.js';
import { idempotent } from '../../services/idempotency.js';
import { createOutbox } from '../../services/notifier.js';
import { listSessions, revokeSessions } from '../../services/sessions.js';
import ApiError from '../../utils/ApiError.js';
import { maskEmail } from '../../utils/client.js';
import { toCsv } from '../../utils/csv.js';
import { isIsoDate } from '../../utils/date.js';
import { APPLICATION_STATUS_TO_API, EMPLOYER_STATUS_TO_API, JOB_STATUS_TO_API } from '../../utils/enums.js';
import { notFound, parsePaging, toId, validationError } from '../../utils/http.js';
import { trimText } from '../../utils/text.js';
import { addDays, formatDateVn, vnDateTime, vnParts } from '../../utils/vnTime.js';
import { presentFile } from '../files/file.service.js';
import { employerSlug } from '../jobs/job.presenter.js';
import {
  emailMismatchError,
  lockAccount,
  LOCK_FIXED_NOTE,
  lockImpactOf,
  LOCK_TX_OPTIONS,
  lockTargetError,
  parseLockInput,
  unlockAccount,
} from './accountLock.js';
import * as repo from './user.repository.js';

/**
 * Admin › Người dùng (Đợt 4 — Bước 2.1–2.3). Không có chức năng xoá người dùng hay xoá lịch sử.
 */

const VERIFICATION_TO_DB = Object.fromEntries(Object.entries(EMPLOYER_STATUS_TO_API).map(([db, api]) => [api, db]));
const SORTS = {
  email: (dir) => [{ email: dir }],
  role: (dir) => [{ role: { code: dir } }],
  status: (dir) => [{ status: dir }],
  createdAt: (dir) => [{ createdAt: dir }],
  lastLoginAt: (dir) => [{ lastLoginAt: { sort: dir, nulls: 'last' } }],
};
const ROLE_LABELS = { student: 'Sinh viên', employer: 'Nhà tuyển dụng', admin: 'Quản trị viên' };

export const nameOf = (user) => user.employerProfile?.companyName || user.fullName || user.email.split('@')[0];

const avatarOf = (user) =>
  presentFile(user.employerProfile?.logoFile ?? user.studentProfile?.avatarFile ?? null)?.url ?? user.avatarUrl ?? null;

/** Bộ lọc dùng chung cho danh sách và xuất CSV */
const parseFilters = (query = {}) => {
  const q = trimText(query.q).slice(0, 100);
  const role = String(query.role ?? '').toUpperCase();
  const status = String(query.status ?? '').toUpperCase();
  const verification = VERIFICATION_TO_DB[query.verification];
  const createdAt = {
    ...(isIsoDate(query.from) && { gte: vnDateTime(query.from) }),
    ...(isIsoDate(query.to) && { lt: addDays(vnDateTime(query.to), 1) }),
  };
  const [, desc, key] = String(query.sort ?? '').match(/^(-?)(\w+)$/) ?? [];
  const sortKey = Object.hasOwn(SORTS, key ?? '') ? key : 'createdAt';
  const dir = SORTS[key] ? (desc ? 'desc' : 'asc') : 'desc';
  return {
    where: {
      ...(q && { OR: [{ email: { contains: q } }, { fullName: { contains: q } }, { employerProfile: { companyName: { contains: q } } }] }),
      ...(['STUDENT', 'EMPLOYER', 'ADMIN'].includes(role) && { role: { code: role } }),
      ...(['UNVERIFIED', 'ACTIVE', 'LOCKED'].includes(status) && { status }),
      // Lọc xác minh chỉ có nghĩa với NTD
      ...(verification && { employerProfile: { verificationStatus: verification } }),
      ...(Object.keys(createdAt).length && { createdAt }),
    },
    orderBy: [...SORTS[sortKey](dir), { id: 'desc' }],
    sort: `${dir === 'desc' ? '-' : ''}${sortKey}`,
  };
};

const presentRow = (user) => ({
  id: user.id,
  name: nameOf(user),
  email: user.email,
  avatarUrl: avatarOf(user),
  role: user.role.code.toLowerCase(),
  status: user.status.toLowerCase(),
  /** null: không phải NTD hoặc NTD chưa có hồ sơ */
  verification: user.employerProfile ? EMPLOYER_STATUS_TO_API[user.employerProfile.verificationStatus] : null,
  createdAt: user.createdAt,
  lastLoginAt: user.lastLoginAt,
});

/** GET /admin/users?q=&role=&status=&verification=&from=&to=&sort=-createdAt&page=&pageSize= */
export const list = async (query) => {
  const { where, orderBy, sort } = parseFilters(query);
  const paging = parsePaging(query, { defaultSize: 20, maxSize: 100 });
  const [rows, total] = await repo.listUsers(where, orderBy, paging);
  return { items: rows.map(presentRow), total, page: paging.page, pageSize: paging.pageSize, sort };
};

const csvTime = (date) => (date ? `${formatDateVn(date)} ${vnParts(date).hhmm}` : '');

/** GET /admin/users/export.csv — cùng bộ lọc; không có SĐT, email che một phần */
export const exportCsv = async (query) => {
  const { where, orderBy } = parseFilters(query);
  const total = await repo.countUsers(where);
  if (total > AUDIT_EXPORT_MAX) throw tooManyRows(total);
  const [rows] = await repo.listUsers(where, orderBy, { skip: 0, take: AUDIT_EXPORT_MAX });
  return toCsv(
    ['Mã', 'Tên', 'Email', 'Vai trò', 'Trạng thái', 'Xác minh', 'Ngày tạo', 'Đăng nhập gần nhất'],
    rows.map((u) => [
      u.id,
      nameOf(u),
      maskEmail(u.email),
      ROLE_LABELS[u.role.code.toLowerCase()],
      STATUS_LABELS.user[u.status],
      u.employerProfile ? STATUS_LABELS.verification[u.employerProfile.verificationStatus] : '',
      csvTime(u.createdAt),
      csvTime(u.lastLoginAt),
    ]),
  );
};

export const tooManyRows = (total) =>
  new ApiError(422, 'TOO_MANY_ROWS', `Có ${total.toLocaleString('vi-VN')} dòng, vượt quá ${AUDIT_EXPORT_MAX.toLocaleString('vi-VN')} dòng mỗi lần xuất. Hãy thu hẹp bộ lọc.`, {
    total,
    max: AUDIT_EXPORT_MAX,
  });

const loadUser = async (idParam) => {
  const id = toId(idParam);
  const user = id ? await repo.findUser(id) : null;
  if (!user) throw notFound('Không tìm thấy người dùng');
  return user;
};

const allowedActionsOf = (user, adminId, sessionCount) => {
  if (lockTargetError(user, adminId)) return [];
  return [user.status === 'LOCKED' ? 'unlock' : 'lock', ...(sessionCount ? ['revoke_sessions'] : [])];
};

const toCounts = (rows, map) => {
  const counts = {};
  rows.forEach((r) => {
    const key = map[r.status];
    counts[key] = (counts[key] ?? 0) + r._count._all;
  });
  return counts;
};

const studentOverview = async (user) => {
  const [applications, reportsSent] = await Promise.all([repo.applicationsByStatus(user.id), repo.countReportsSent(user.id)]);
  return {
    profileSummary: { school: user.studentProfile?.school ?? null, major: user.studentProfile?.major ?? null },
    counts: { applicationsByStatus: toCounts(applications, APPLICATION_STATUS_TO_API), reportsSent },
  };
};

const employerOverview = async (user) => {
  const profile = user.employerProfile;
  if (!profile) return { profileSummary: null, counts: { jobsByStatus: {}, reportsSent: 0, reportsReceived: { total: 0, open: 0, byResolution: {} } } };
  const [jobs, reports, reportsSent, requests] = await Promise.all([
    repo.jobsByStatus(profile.id),
    repo.reportsReceived(profile.id),
    repo.countReportsSent(user.id),
    repo.latestVerification(profile.id),
  ]);
  const byResolution = {};
  let open = 0;
  reports.forEach((r) => {
    if (['PENDING', 'REVIEWING'].includes(r.status)) open += 1;
    else byResolution[RESOLUTION_TO_API[r.resolution] ?? 'other'] = (byResolution[RESOLUTION_TO_API[r.resolution] ?? 'other'] ?? 0) + 1;
  });
  return {
    profileSummary: {
      id: profile.id,
      slug: employerSlug(profile),
      companyName: profile.companyName,
      legalName: profile.legalName,
      verification: EMPLOYER_STATUS_TO_API[profile.verificationStatus],
      verifiedAt: profile.verifiedAt,
      verificationRequestId: requests?.id ?? null,
    },
    counts: {
      jobsByStatus: toCounts(jobs, JOB_STATUS_TO_API),
      reportsSent,
      reportsReceived: {
        total: reports.length,
        open,
        byResolution,
        recent: reports.slice(0, 5).map((r) => ({
          id: r.id,
          targetTitle: r.targetLabel,
          reason: r.reasonType?.name ?? 'Khác',
          resolution: RESOLUTION_TO_API[r.resolution] ?? null,
          createdAt: r.createdAt,
        })),
      },
    },
  };
};

/** GET /admin/users/:id */
export const detail = async (admin, idParam) => {
  const user = await loadUser(idParam);
  const role = user.role.code.toLowerCase();
  const overview = { student: studentOverview, employer: employerOverview }[role];
  const [extra, history, sessions] = await Promise.all([
    overview ? overview(user) : { profileSummary: null, counts: {} },
    repo.statusHistory(user.id),
    listSessions(user.id, admin.sessionId),
  ]);
  return {
    user: { ...presentRow(user), emailVerifiedAt: user.emailVerifiedAt, lockReason: user.lockedReason },
    ...extra,
    statusHistory: history.map((h) => ({
      id: h.id,
      from: h.fromStatus?.toLowerCase() ?? null,
      to: h.toStatus.toLowerCase(),
      reason: h.reason,
      publicMessage: h.publicMessage,
      /** null = Hệ thống */
      actor: h.actorName ? { id: h.actorId, name: h.actorName } : null,
      reportId: h.reportId,
      createdAt: h.createdAt,
    })),
    sessions,
    allowedActions: allowedActionsOf(user, admin.id, sessions.length),
    lockReasons: LOCK_REASONS,
    lockLimits: { reason: LOCK_CONFIG.reasonMax, publicMessage: LOCK_CONFIG.publicMessageMax },
  };
};

const assertLockable = (user, admin) => {
  const denied = lockTargetError(user, admin.id);
  if (denied) throw denied;
};

/** GET /admin/users/:id/lock-impact */
export const lockImpact = async (admin, idParam) => {
  const user = await loadUser(idParam);
  assertLockable(user, admin);
  const [impact, linkableReports] = await Promise.all([
    lockImpactOf(repo.db, user),
    user.employerProfile ? repo.recentReportsAbout(user.employerProfile.id) : [],
  ]);
  return {
    ...impact,
    fixedNote: LOCK_FIXED_NOTE,
    email: user.email,
    name: nameOf(user),
    lockReasons: LOCK_REASONS,
    lockLimits: { reason: LOCK_CONFIG.reasonMax, publicMessage: LOCK_CONFIG.publicMessageMax },
    /** Báo cáo có thể gắn làm căn cứ */
    reports: linkableReports.map((r) => ({ id: r.id, reason: r.reasonType?.name ?? 'Khác', targetTitle: r.targetLabel })),
  };
};

const identityOf = async (admin) => ({ id: admin.id, name: nameOf(await repo.findUser(admin.id)) });

/**
 * POST /admin/users/:id/lock { reason, publicMessage, reportId?, confirmEmail }  (Idempotency-Key)
 * → 409 ALREADY_LOCKED | 422 VALIDATION_ERROR | 422 EMAIL_MISMATCH
 */
export const lock = async (admin, idParam, body = {}, idempotencyKey) => {
  const user = await loadUser(idParam);
  assertLockable(user, admin);
  return idempotent(admin, idempotencyKey, `user.lock:${user.id}`, async () => {
    if (user.status === 'LOCKED') throw new ApiError(409, 'ALREADY_LOCKED', 'Tài khoản đã bị khoá');
    const { data, fields, emailMismatch } = parseLockInput(body, user);
    let reportId = null;
    if (body.reportId !== undefined && body.reportId !== null && body.reportId !== '') {
      reportId = toId(body.reportId);
      const related = reportId && user.employerProfile ? await repo.findReportAbout(reportId, user.employerProfile.id) : null;
      if (!related) fields.reportId = 'Báo cáo không liên quan tới tài khoản này';
    }
    if (Object.keys(fields).length) throw validationError(fields);
    if (emailMismatch) throw emailMismatchError();

    const identity = await identityOf(admin);
    const outbox = createOutbox();
    const effects = await repo.transaction(
      (tx) => lockAccount(tx, { target: user, admin: identity, ...data, reportId, outbox }),
      LOCK_TX_OPTIONS,
    );
    outbox.flush();
    return { id: user.id, status: 'locked', ...effects };
  });
};

/** POST /admin/users/:id/unlock { reason }  (Idempotency-Key) */
export const unlock = async (admin, idParam, body = {}, idempotencyKey) => {
  const user = await loadUser(idParam);
  assertLockable(user, admin);
  const reason = trimText(body.reason);
  if (!reason) throw validationError({ reason: 'Vui lòng nhập lý do mở khoá' });
  if (reason.length > LOCK_CONFIG.reasonMax) throw validationError({ reason: `Lý do tối đa ${LOCK_CONFIG.reasonMax} ký tự` });
  return idempotent(admin, idempotencyKey, `user.unlock:${user.id}`, async () => {
    if (user.status !== 'LOCKED') throw new ApiError(409, 'NOT_LOCKED', 'Tài khoản không ở trạng thái khoá');
    const identity = await identityOf(admin);
    const outbox = createOutbox();
    const result = await repo.transaction((tx) => unlockAccount(tx, { target: user, admin: identity, reason, outbox }), LOCK_TX_OPTIONS);
    outbox.flush();
    return { id: user.id, ...result };
  });
};

/** POST /admin/users/:id/revoke-sessions → { revokedSessions } */
export const revokeUserSessions = async (admin, idParam) => {
  const user = await loadUser(idParam);
  assertLockable(user, admin);
  const revokedSessions = await repo.transaction(async (tx) => {
    const count = await revokeSessions(tx, user.id);
    if (count) {
      await writeAudit(tx, {
        action: 'account.sessions_revoked',
        entity: { type: 'user', id: user.id, label: user.email },
        summary: `Đăng xuất ${count} thiết bị`,
      });
    }
    return count;
  });
  return { revokedSessions };
};
