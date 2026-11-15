import { parsePage } from '../../utils/pagination.js';
import * as notificationRepository from './notification.repository.js';

/**
 * Thông báo trong hệ thống (chuông) — mọi vai trò.
 */

const toItem = (n) => ({
  id: n.id,
  type: n.type.toLowerCase(),
  title: n.title,
  content: n.content,
  link: n.link,
  isRead: n.isRead,
  createdAt: n.createdAt,
});

/** GET /notifications?unread=true&page= */
export const list = async (userId, query) => {
  const paging = parsePage(query, { defaultSize: 20 });
  const { items, total, unread } = await notificationRepository.list(userId, { unreadOnly: query.unread === 'true' }, paging);
  return { items: items.map(toItem), total, unread, page: paging.page, pageSize: paging.pageSize };
};

export const unreadCount = async (userId) => ({ unread: await notificationRepository.countUnread(userId) });

export const markRead = async (userId, id) => {
  await notificationRepository.markRead(userId, Number(id));
  return unreadCount(userId);
};

export const markAllRead = async (userId) => {
  await notificationRepository.markAllRead(userId);
  return { unread: 0 };
};
