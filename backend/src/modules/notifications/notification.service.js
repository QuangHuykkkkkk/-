import { groupOfType, isImportantFor, NOTIFICATION_GROUPS, NOTIFICATION_TYPES, typeConfigFor } from '../../config/notifications.js';
import { notFound, parsePaging, toBool, toId, toIdList, validationError } from '../../utils/http.js';
import { EMAIL_TEMPLATES, renderEmail, SAMPLE_VARS } from '../../services/emailTemplates.js';
import { emailEnabledFor } from '../../services/notifier.js';
import * as repo from './notification.repository.js';

/**
 * Trung tâm thông báo (Đợt 3 — Bước 4): chuông, trang /thong-bao, cài đặt email.
 * Thông báo không có hành động → linkUrl = null (frontend không gắn liên kết).
 */

export const presentNotification = (n, role) => ({
  id: n.id,
  type: n.type,
  group: groupOfType(n.type),
  title: n.title,
  body: n.content ?? '',
  linkUrl: n.link ?? null,
  isRead: n.isRead,
  readAt: n.readAt,
  createdAt: n.createdAt,
  important: isImportantFor(n.type, role),
});

const groupWhere = (group) => {
  const cfg = NOTIFICATION_GROUPS[group];
  return cfg ? { OR: cfg.prefixes.map((prefix) => ({ type: { startsWith: prefix } })) } : {};
};

/** GET /notifications?filter=all|unread&group=&page=&pageSize= */
export const list = async (user, query = {}) => {
  const filter = query.filter === 'unread' || toBool(query.unread) ? 'unread' : 'all';
  const group = NOTIFICATION_GROUPS[query.group] ? query.group : null;
  const paging = parsePaging(query, { defaultSize: 20, maxSize: 50 });
  const where = { userId: user.id, ...(filter === 'unread' && { isRead: false }), ...(group && groupWhere(group)) };
  const [[rows, total], unreadCount] = await Promise.all([repo.listNotifications(where, paging), repo.countUnread(user.id)]);
  return {
    items: rows.map((n) => presentNotification(n, user.role)),
    total,
    page: paging.page,
    pageSize: paging.pageSize,
    hasMore: paging.page * paging.pageSize < total,
    unreadCount,
    filter,
    group,
    groups: Object.entries(NOTIFICATION_GROUPS).map(([key, g]) => ({ key, label: g.label })),
  };
};

const importantTypes = (role) => Object.keys(NOTIFICATION_TYPES).filter((type) => isImportantFor(type, role));

/**
 * GET /notifications/unread-count?afterId=
 * latestImportant: thông báo quan trọng chưa đọc mới nhất (id > afterId nếu có) — frontend hiện Toast "Xem".
 */
export const unreadCount = async (user, query = {}) => {
  const [count, latest] = await Promise.all([
    repo.countUnread(user.id),
    repo.latestUnread(user.id, importantTypes(user.role), toId(query.afterId)),
  ]);
  return {
    count,
    latestImportant: latest ? { id: latest.id, type: latest.type, title: latest.title, linkUrl: latest.link, createdAt: latest.createdAt } : null,
  };
};

/** POST /notifications/:id/read */
export const markOne = async (user, idParam) => {
  const id = toId(idParam);
  const n = id ? await repo.findOwned(id, user.id) : null;
  if (!n) throw notFound('Không tìm thấy thông báo');
  if (!n.isRead) await repo.markRead(user.id, [n.id]);
  return { id: n.id, unreadCount: await repo.countUnread(user.id) };
};

/** POST /notifications/read-all */
export const markAll = async (user) => {
  const { count } = await repo.markRead(user.id, null);
  return { updated: count, unreadCount: 0 };
};

/** POST /notifications/read { ids } */
export const markMany = async (user, body = {}) => {
  const ids = toIdList(body.ids).slice(0, 200);
  if (!ids.length) throw validationError({ ids: 'Chưa chọn thông báo nào' });
  const { count } = await repo.markRead(user.id, ids);
  return { updated: count, unreadCount: await repo.countUnread(user.id) };
};

// ---------------- Cài đặt email ----------------

const typesForRole = (role) => Object.entries(NOTIFICATION_TYPES).filter(([type]) => typeConfigFor(type, role));

const LOCK_TOOLTIP = 'Bắt buộc vì ảnh hưởng tới kết quả tuyển dụng';

/** GET /notification-preferences → [{ type, group, groupLabel, label, inApp, emailEnabled, emailLocked, emailMode }] */
export const getPreferences = async (user) => {
  const prefs = new Map((await repo.findPreferences(user.id)).map((p) => [p.type, p]));
  return typesForRole(user.role).map(([type, def]) => {
    const cfg = typeConfigFor(type, user.role);
    return {
      type,
      group: def.group,
      groupLabel: NOTIFICATION_GROUPS[def.group].label,
      label: cfg.label,
      /** Trong hệ thống luôn bật */
      inApp: true,
      emailEnabled: emailEnabledFor(type, user.role, prefs.get(type)),
      emailLocked: Boolean(cfg.locked),
      lockedReason: cfg.locked ? LOCK_TOOLTIP : null,
      /** instant | digest (gộp theo ngày) */
      emailMode: cfg.digest ? 'digest' : 'instant',
    };
  });
};

/** PUT /notification-preferences  [{ type, emailEnabled }] (hoặc { items: [...] }) — loại bắt buộc được bỏ qua */
export const updatePreferences = async (user, body) => {
  const items = Array.isArray(body) ? body : Array.isArray(body?.items) ? body.items : null;
  if (!items) throw validationError({ items: 'Dữ liệu cài đặt không hợp lệ' });
  const fields = {};
  const valid = [];
  items.forEach((item, index) => {
    const cfg = typeConfigFor(item?.type, user.role);
    if (!cfg) fields[`items.${index}.type`] = 'Loại thông báo không hợp lệ';
    else if (typeof item.emailEnabled !== 'boolean') fields[`items.${index}.emailEnabled`] = 'emailEnabled phải là true/false';
    else if (!cfg.locked) valid.push({ type: item.type, emailEnabled: item.emailEnabled });
  });
  if (Object.keys(fields).length) throw validationError(fields);
  if (valid.length) await repo.upsertPreferences(user.id, valid);
  return getPreferences(user);
};

// ---------------- Xem trước mẫu email (chỉ môi trường dev) ----------------

export const listEmailTemplates = () =>
  Object.keys(EMAIL_TEMPLATES).map((name) => ({ name, previewUrl: `/api/v1/dev/email-templates/${name}` }));

export const renderEmailPreview = (name) => {
  if (!EMAIL_TEMPLATES[name]) throw notFound('Không có mẫu email này');
  return renderEmail(name, SAMPLE_VARS[name] ?? {});
};
