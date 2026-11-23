import prisma from '../../config/prisma.js';

/**
 * Truy vấn thông báo + cài đặt email (Đợt 3 — Bước 4).
 */

export const listNotifications = (where, { skip, take }) =>
  prisma.$transaction([
    prisma.notification.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take }),
    prisma.notification.count({ where }),
  ]);

export const countUnread = (userId) => prisma.notification.count({ where: { userId, isRead: false } });

export const latestUnread = (userId, types, afterId) =>
  prisma.notification.findFirst({
    where: { userId, isRead: false, type: { in: types }, ...(afterId && { id: { gt: afterId } }) },
    orderBy: { id: 'desc' },
  });

export const markRead = (userId, ids) =>
  prisma.notification.updateMany({ where: { userId, isRead: false, ...(ids && { id: { in: ids } }) }, data: { isRead: true, readAt: new Date() } });

export const findOwned = (id, userId) => prisma.notification.findFirst({ where: { id, userId } });

export const findPreferences = (userId) => prisma.notificationPreference.findMany({ where: { userId } });

export const upsertPreferences = (userId, items) =>
  prisma.$transaction(
    items.map(({ type, emailEnabled }) =>
      prisma.notificationPreference.upsert({
        where: { userId_type: { userId, type } },
        create: { userId, type, emailEnabled },
        update: { emailEnabled },
      }),
    ),
  );
