import prisma from '../config/prisma.js';

/**
 * Nhật ký thao tác của quản trị viên. Ghi lỗi không làm hỏng thao tác chính (chỉ in ra console).
 *
 * @example
 *   await recordAudit(auditContext(req), {
 *     action: 'user.lock', targetType: 'user', targetId: 12,
 *     summary: 'Khoá tài khoản ntd@demo.vn', metadata: { reason },
 *   });
 */

/** Ai làm, từ đâu — lấy từ request */
export const auditContext = (req) => ({ actorId: req.user?.id ?? null, ip: req.ip ?? null });

/**
 * @param {{ actorId: number|null, ip: string|null }} context
 * @param {{ action: string, targetType: string, targetId?: number|null, summary: string, metadata?: object }} entry
 */
export const recordAudit = async (context, { action, targetType, targetId = null, summary, metadata }) => {
  try {
    await prisma.adminAuditLog.create({
      data: {
        actorId: context.actorId,
        ip: context.ip?.slice(0, 64) ?? null,
        action,
        targetType,
        targetId,
        summary: summary.slice(0, 500),
        ...(metadata && { metadata }),
      },
    });
  } catch (error) {
    console.error('❌ Không ghi được nhật ký admin:', error.message);
  }
};
