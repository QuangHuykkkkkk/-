import prisma from '../../config/prisma.js';

export const createFile = (data) => prisma.fileUpload.create({ data });

export const findFileById = (id) => prisma.fileUpload.findUnique({ where: { id } });

export const findFilesByIds = (ids) => prisma.fileUpload.findMany({ where: { id: { in: ids } } });

export const logView = (data) => prisma.fileViewLog.create({ data });
