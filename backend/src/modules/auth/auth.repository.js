import prisma from '../../config/prisma.js';

export const findUserByEmail = (email) => prisma.user.findUnique({ where: { email } });

export const findUserById = (id) => prisma.user.findUnique({ where: { id } });

export const createUser = (data) => prisma.user.create({ data });

export const findUserByPhone = (phone) => prisma.user.findUnique({ where: { phone } });
