import prisma from '../../config/prisma.js';
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_LABELS,
  AUDIT_EXPORT_MAX,
  AUDIT_GROUPS,
  AUDIT_PAGE_SIZE,
  auditActionLabel,
  auditEntityUrl,
} from '../../config/audit.js';
import { maskIp, parseUserAgent } from '../../utils/client.js';
import { toCsv } from '../../utils/csv.js';
import { isIsoDate } from '../../utils/date.js';
import { toId } from '../../utils/http.js';
import { addDays, formatDateVn, vnDateTime, vnParts, vnStartOfDay } from '../../utils/vnTime.js';
import { tooManyRows } from '../users/user.service.js';

/**
 * Nhật ký hoạt động (Đợt 4 — Bước 2.4): chỉ đọc, phân trang bằng con trỏ theo id.
 */

const ROLE_LABELS = { admin: 'Quản trị viên', employer: 'Nhà tuyển dụng', student: 'Sinh viên', system: 'Hệ thống' };
const toOptions = (labels) => Object.entries(labels).map(([key, label]) => ({ key, label }));

/**
 * Bộ lọc. Không truyền from/to → 7 ngày gần nhất, trừ khi xem lịch sử của một đối tượng / người dùng cụ thể.
 */
const buildWhere = (query = {}) => {
  const actorId = toId(query.actorId);
  const entityId = toId(query.entityId);
  const userId = toId(query.userId);
  const occurredAt = {
    ...(isIsoDate(query.from) && { gte: vnDateTime(query.from) }),
    ...(isIsoDate(query.to) && { lt: addDays(vnDateTime(query.to), 1) }),
  };
  if (!Object.keys(occurredAt).length && !entityId && !userId) occurredAt.gte = vnStartOfDay(new Date(), -6);
  const system = query.actor === 'system';
  return {
    ...(Object.keys(occurredAt).length && { occurredAt }),
    ...(system && { actorRole: 'system' }),
    ...(!system && actorId && { actorId }),
    ...(!system && Object.hasOwn(ROLE_LABELS, query.role ?? '') && { actorRole: query.role }),
    ...(Object.hasOwn(AUDIT_GROUPS, query.group ?? '') && { groupKey: query.group }),
    ...(Object.hasOwn(AUDIT_ENTITY_LABELS, query.entityType ?? '') && { entityType: query.entityType }),
    ...(entityId && { entityId }),
    // Hoạt động của một người: do người đó làm, hoặc tác động lên tài khoản của người đó
    ...(userId && { OR: [{ actorId: userId }, { entityType: 'user', entityId: userId }] }),
  };
};

const presentAudit = (row) => ({
  id: row.id,
  occurredAt: row.occurredAt,
  /** null = Hệ thống */
  actor: row.actorRole === 'system' ? null : { id: row.actorId, name: row.actorName ?? 'Người dùng', role: row.actorRole },
  action: row.action,
  actionLabel: auditActionLabel(row.action),
  group: row.groupKey,
  groupLabel: AUDIT_GROUPS[row.groupKey] ?? row.groupKey,
  entity: {
    type: row.entityType,
    typeLabel: AUDIT_ENTITY_LABELS[row.entityType] ?? row.entityType,
    id: row.entityId,
    label: row.entityLabel,
    url: row.action === 'job_post.deleted' ? null : auditEntityUrl(row.entityType, row.entityId),
  },
  summary: row.summary,
  changes: Array.isArray(row.changes) ? row.changes : [],
  metadata: row.metadata ?? {},
  ip: maskIp(row.ip),
  userAgent: row.userAgent ? parseUserAgent(row.userAgent).label : null,
});

/** GET /admin/audit-logs — cursor: 'n<id>' (cũ hơn id) hoặc 'p<id>' (mới hơn id) */
export const list = async (query = {}) => {
  const where = buildWhere(query);
  const [, direction, raw] = String(query.cursor ?? '').match(/^([np])(\d{1,9})$/) ?? [];
  const newer = direction === 'p';
  const position = direction ? { id: newer ? { gt: Number(raw) } : { lt: Number(raw) } } : {};
  const rows = await prisma.auditLog.findMany({
    where: { AND: [where, position] },
    orderBy: { id: newer ? 'asc' : 'desc' },
    take: AUDIT_PAGE_SIZE,
  });
  if (newer) rows.reverse();

  const exists = (id) => prisma.auditLog.findFirst({ where: { AND: [where, { id }] }, select: { id: true } });
  const [older, recent] = rows.length
    ? await Promise.all([exists({ lt: rows.at(-1).id }), exists({ gt: rows[0].id })])
    : [null, null];
  return {
    items: rows.map(presentAudit),
    nextCursor: older ? `n${rows.at(-1).id}` : null,
    prevCursor: recent ? `p${rows[0].id}` : null,
    filters: { groups: toOptions(AUDIT_GROUPS), entityTypes: toOptions(AUDIT_ENTITY_LABELS), roles: toOptions(ROLE_LABELS) },
  };
};

const show = (value) => {
  if (value === null || value === undefined) return '';
  return typeof value === 'object' ? JSON.stringify(value) : value;
};

/** GET /admin/audit-logs/export.csv — tối đa 10.000 dòng */
export const exportCsv = async (query = {}) => {
  const where = buildWhere(query);
  const total = await prisma.auditLog.count({ where });
  if (total > AUDIT_EXPORT_MAX) throw tooManyRows(total);
  const rows = await prisma.auditLog.findMany({ where, orderBy: { id: 'desc' }, take: AUDIT_EXPORT_MAX });
  return toCsv(
    ['Thời gian', 'Người thực hiện', 'Vai trò', 'Hành động', 'Loại đối tượng', 'Mã', 'Đối tượng', 'Tóm tắt', 'Thay đổi', 'IP', 'Trình duyệt'],
    rows.map(presentAudit).map((r) => [
      `${formatDateVn(r.occurredAt)} ${vnParts(r.occurredAt).hhmm}`,
      r.actor?.name ?? 'Hệ thống',
      ROLE_LABELS[r.actor?.role ?? 'system'],
      r.actionLabel,
      r.entity.typeLabel,
      r.entity.id,
      r.entity.label,
      r.summary,
      r.changes.map((c) => `${c.label}: ${show(c.before)} → ${show(c.after)}`).join(' | '),
      r.ip,
      r.userAgent,
    ]),
  );
};

const MODERATION_GROUPS = ['jobs', 'verifications', 'reports'];
const MODERATION_ACTIONS = Object.keys(AUDIT_ACTIONS).filter((a) => MODERATION_GROUPS.includes(AUDIT_ACTIONS[a].group));

/** Các quyết định kiểm duyệt gần nhất của Admin (trang Tổng quan) */
export const recentModeration = async (take = 10) => {
  const rows = await prisma.auditLog.findMany({
    where: { actorRole: 'admin', action: { in: MODERATION_ACTIONS } },
    orderBy: { id: 'desc' },
    take,
  });
  return rows.map(presentAudit);
};
