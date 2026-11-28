import client from './client';
import unwrap from './unwrap';

/** API trung tâm thông báo (Đợt 3 — Bước 4) — mọi vai trò đã đăng nhập */

/** { filter: all|unread, group?, page, pageSize } → { items, total, page, pageSize, hasMore, unreadCount, groups } */
export const listNotifications = (params) => client.get('/notifications', { params }).then(unwrap);

/** { afterId? } → { count, latestImportant: { id, type, title, linkUrl, createdAt } | null } */
export const getUnreadCount = (afterId) => client.get('/notifications/unread-count', { params: afterId ? { afterId } : undefined }).then(unwrap);

/** → { id, unreadCount } */
export const markNotificationRead = (id) => client.post(`/notifications/${id}/read`).then(unwrap);

/** → { updated, unreadCount: 0 } */
export const markAllNotificationsRead = () => client.post('/notifications/read-all').then(unwrap);

/** → { updated, unreadCount } */
export const markNotificationsRead = (ids) => client.post('/notifications/read', { ids }).then(unwrap);

/** → [{ type, group, groupLabel, label, inApp, emailEnabled, emailLocked, lockedReason, emailMode }] */
export const getNotificationPreferences = () => client.get('/notification-preferences').then(unwrap);

/** [{ type, emailEnabled }] → cài đặt sau khi lưu */
export const saveNotificationPreferences = (items) => client.put('/notification-preferences', items).then(unwrap);
