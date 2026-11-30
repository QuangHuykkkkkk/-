import { AUDIT_ACTIONS, STATUS_LABELS } from '../config/audit.js';
import { currentContext } from './requestContext.js';

/**
 * Ghi nhật ký hoạt động (chỉ ghi thêm). Gọi với `tx` để nhật ký thành công / huỷ cùng thao tác.
 *
 * writeAudit(tx, {
 *   action: 'job_post.approved',
 *   entity: { type: 'job_post', id, label },
 *   changes: [statusChange('job', 'PENDING', 'PUBLISHED')],
 *   metadata: { reason },
 *   actor?: { id, role, name } | 'system'   // mặc định: người dùng của request
 * })
 */

const clip = (value, max) => (value === null || value === undefined ? null : String(value).slice(0, max));

/** Một dòng thay đổi; null nếu không đổi */
export const change = (field, label, before, after) => {
  const a = before ?? null;
  const b = after ?? null;
  return JSON.stringify(a) === JSON.stringify(b) ? null : { field, label, before: a, after: b };
};

/** Thay đổi trạng thái với nhãn tiếng Việt. domain: khoá trong STATUS_LABELS */
export const statusChange = (domain, before, after) => {
  const labelOf = (s) => (s ? (STATUS_LABELS[domain]?.[s] ?? s) : null);
  return change('status', 'Trạng thái', labelOf(before), labelOf(after));
};

const show = (value) => {
  if (value === null || value === '') return '—';
  if (typeof value === 'object') return '(chi tiết)';
  return String(value);
};

const summarize = (changes) => changes.map((c) => `${c.label}: ${show(c.before)} → ${show(c.after)}`).join('; ');

const resolveActor = async (db, explicit) => {
  if (explicit === 'system') return { id: null, role: 'system', name: null };
  const actor = explicit ?? currentContext().user;
  if (!actor?.id) return { id: null, role: 'system', name: null };
  if (actor.name && actor.role) return actor;
  const user = await db.user.findUnique({
    where: { id: actor.id },
    select: { id: true, fullName: true, email: true, role: { select: { code: true } }, employerProfile: { select: { companyName: true } } },
  });
  if (!user) return { id: null, role: 'system', name: null };
  return {
    id: user.id,
    role: user.role.code.toLowerCase(),
    name: user.employerProfile?.companyName || user.fullName || user.email.split('@')[0],
  };
};

export const writeAudit = async (db, { action, entity, changes = [], summary, metadata, actor }) => {
  const config = AUDIT_ACTIONS[action];
  if (!config) throw new Error(`Hành động nhật ký chưa khai báo: ${action}`);
  const ctx = currentContext();
  const who = await resolveActor(db, actor);
  const rows = changes.filter(Boolean);
  const meta = Object.fromEntries(Object.entries(metadata ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== ''));
  return db.auditLog.create({
    data: {
      actorId: who.id,
      actorRole: who.role,
      actorName: clip(who.name, 200),
      action,
      groupKey: config.group,
      entityType: entity.type,
      entityId: entity.id,
      entityLabel: clip(entity.label, 300) ?? '',
      summary: clip(summary ?? summarize(rows), 500) ?? '',
      ...(rows.length && { changes: JSON.parse(JSON.stringify(rows)) }),
      ...(Object.keys(meta).length && { metadata: JSON.parse(JSON.stringify(meta)) }),
      // Tác vụ của hệ thống không gắn IP / trình duyệt của người dùng
      ip: who.role === 'system' ? null : ctx.ip,
      userAgent: who.role === 'system' ? null : ctx.userAgent,
    },
  });
};
