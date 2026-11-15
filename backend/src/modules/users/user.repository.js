import prisma from '../../config/prisma.js';

/**
 * Truy vấn CSDL cho chức năng quản lý người dùng (admin).
 */

const listSelect = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  status: true,
  emailVerifiedAt: true,
  lockedReason: true,
  lockedAt: true,
  lastLoginAt: true,
  createdAt: true,
  role: { select: { code: true } },
  employerProfile: { select: { id: true, companyName: true, verificationStatus: true } },
};

export const listUsers = async ({ q, role, status }, { skip, take }) => {
  const where = {
    ...(role && { role: { code: role } }),
    ...(status && { status }),
    ...(q && {
      OR: [{ email: { contains: q } }, { fullName: { contains: q } }, { phone: { contains: q } }, { employerProfile: { companyName: { contains: q } } }],
    }),
  };
  const [items, total] = await prisma.$transaction([
    prisma.user.findMany({ where, select: listSelect, orderBy: { createdAt: 'desc' }, skip, take }),
    prisma.user.count({ where }),
  ]);
  return { items, total };
};

export const findUserDetail = (id) =>
  prisma.user.findUnique({
    where: { id },
    select: {
      ...listSelect,
      updatedAt: true,
      studentProfile: { select: { id: true } },
      employerProfile: {
        select: {
          id: true,
          companyName: true,
          employerType: true,
          taxCode: true,
          contactPhone: true,
          address: true,
          verificationStatus: true,
          verifiedAt: true,
          _count: { select: { jobPosts: true, reports: true, verificationRequests: true } },
        },
      },
      _count: { select: { submittedReports: true } },
    },
  });

export const findRoleByCode = (code) => prisma.role.findUnique({ where: { code } });
export const findUserByEmail = (email) => prisma.user.findUnique({ where: { email } });
export const countActiveAdmins = () => prisma.user.count({ where: { role: { code: 'ADMIN' }, status: 'ACTIVE' } });

export const jobCountsByStatus = async (employerProfileId) => {
  const rows = await prisma.jobPost.groupBy({ by: ['status'], where: { employerProfileId }, _count: { _all: true } });
  return Object.fromEntries(rows.map((r) => [r.status.toLowerCase(), r._count._all]));
};

export const recentAuditFor = (userId) =>
  prisma.adminAuditLog.findMany({
    where: { targetType: 'user', targetId: userId },
    orderBy: { createdAt: 'desc' },
    take: 10,
    include: { actor: { select: { email: true, fullName: true } } },
  });

export const createAdmin = (data) => prisma.user.create({ data, select: listSelect });

/** Khoá: đổi trạng thái + thu hồi mọi refresh token (đăng xuất khỏi mọi thiết bị) */
export const lockUser = (id, reason) =>
  prisma.$transaction([
    prisma.user.update({ where: { id }, data: { status: 'LOCKED', lockedReason: reason, lockedAt: new Date() } }),
    prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);

export const unlockUser = (id, status) =>
  prisma.user.update({ where: { id }, data: { status, lockedReason: null, lockedAt: null } });

/** Đổi vai trò; sang sinh viên thì tạo hồ sơ sinh viên trống nếu chưa có. Thu hồi phiên để token mang vai trò mới. */
export const changeRole = (id, roleId, { createStudentProfile }) =>
  prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: { roleId, ...(createStudentProfile && { studentProfile: { create: {} } }) },
    }),
    prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
