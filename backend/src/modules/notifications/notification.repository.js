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

/** Cài đặt email đã lưu: { "<type>": true|false } (loại chưa lưu → dùng mặc định) */
export const findPreferences = async (userId) =>
  (await prisma.user.findUnique({ where: { id: userId }, select: { notificationPrefs: true } }))?.notificationPrefs ?? {};

/** Ghi từng loại bằng JSON_SET ngay trong CSDL — hai lần lưu đồng thời không ghi đè lẫn nhau */
export const upsertPreferences = (userId, items) =>
  prisma.$transaction(
    items.map(
      ({ type, emailEnabled }) => prisma.$executeRaw`
        UPDATE users
        SET notification_prefs = JSON_SET(
          COALESCE(notification_prefs, JSON_OBJECT()),
          CONCAT('$."', ${type}, '"'),
          IF(${emailEnabled}, CAST('true' AS JSON), CAST('false' AS JSON))
        )
        WHERE id = ${userId}`,
    ),
  );
