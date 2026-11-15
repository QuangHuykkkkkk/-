import prisma from '../config/prisma.js';

/**
 * Tạo thông báo trong hệ thống (chuông thông báo). Lỗi không làm hỏng thao tác chính.
 *
 * @param {number} userId
 * @param {string} type  NotificationType trong CSDL, ví dụ 'NEW_APPLICATION'
 * @param {{ title: string, content?: string, link?: string }} message
 */
export const notifyUser = async (userId, type, { title, content = null, link = null }) => {
  try {
    await prisma.notification.create({
      data: { userId, type, title: title.slice(0, 200), content: content?.slice(0, 1000) ?? null, link },
    });
  } catch (error) {
    console.error('❌ Không tạo được thông báo:', error.message);
  }
};
