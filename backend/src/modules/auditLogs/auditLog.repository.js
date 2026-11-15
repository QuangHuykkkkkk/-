import prisma from '../../config/prisma.js';

/**
 * Truy vấn nhật ký thao tác admin.
 */

export const list = async ({ action, targetType, actorId, q, from, to }, { skip, take }) => {
  const where = {
    ...(action && { action: { startsWith: action } }),
    ...(targetType && { targetType }),
    ...(actorId && { actorId }),
    ...(q && { summary: { contains: q } }),
    ...((from || to) && { createdAt: { ...(from && { gte: from }), ...(to && { lte: to }) } }),
  };
  const [items, total] = await prisma.$transaction([
    prisma.adminAuditLog.findMany({
      where,
      include: { actor: { select: { id: true, email: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.adminAuditLog.count({ where }),
  ]);
  return { items, total };
};

/** Danh sách admin (để lọc theo người thực hiện) */
export const listActors = () =>
  prisma.user.findMany({
    where: { auditLogs: { some: {} } },
    select: { id: true, email: true, fullName: true },
    orderBy: { email: 'asc' },
  });
