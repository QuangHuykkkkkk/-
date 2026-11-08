import prisma from '../../config/prisma.js';

// Luôn lấy kèm vai trò để biết role.code (ADMIN / STUDENT / EMPLOYER)
const withRole = { role: true };

const ROLE_NAMES = {
  ADMIN: 'Quản trị viên',
  STUDENT: 'Sinh viên',
  EMPLOYER: 'Nhà tuyển dụng',
};

export const findUserByEmail = (email) =>
  prisma.user.findUnique({ where: { email }, include: withRole });

export const findUserById = (id) => prisma.user.findUnique({ where: { id }, include: withRole });

export const findUserByPhone = (phone) => prisma.user.findUnique({ where: { phone } });

// Gắn vai trò theo code; tự tạo dòng trong bảng roles nếu chưa có
export const createUser = ({ roleCode, ...data }) =>
  prisma.user.create({
    data: {
      ...data,
      role: {
        connectOrCreate: {
          where: { code: roleCode },
          create: { code: roleCode, name: ROLE_NAMES[roleCode] },
        },
      },
    },
    include: withRole,
  });

export const updateLastLogin = (id) =>
  prisma.user.update({ where: { id }, data: { lastLoginAt: new Date() }, include: withRole });
