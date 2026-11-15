import prisma from '../../config/prisma.js';

/**
 * Truy vấn thông báo của người dùng.
 */

export const list = async (userId, { unreadOnly }, { skip, take }) => {
  const where = { userId, ...(unreadOnly && { isRead: false }) };
  const [items, total, unread] = await prisma.$transaction([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);
  return { items, total, unread };
};

export const countUnread = (userId) => prisma.notification.count({ where: { userId, isRead: false } });

export const markRead = (userId, id) =>
  prisma.notification.updateMany({ where: { id, userId, isRead: false }, data: { isRead: true, readAt: new Date() } });

export const markAllRead = (userId) =>
  prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true, readAt: new Date() } });
