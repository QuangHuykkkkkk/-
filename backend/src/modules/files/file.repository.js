import prisma from '../../config/prisma.js';

export const createFile = (data) => prisma.fileUpload.create({ data });

export const findFileById = (id) => prisma.fileUpload.findUnique({ where: { id } });

export const findFilesByIds = (ids) => prisma.fileUpload.findMany({ where: { id: { in: ids } } });

export const logView = (data) => prisma.fileViewLog.create({ data });

/** Đơn ứng tuyển vào tin của NTD (userId) — để kiểm tra quyền xem CV */
export const findApplicationForEmployer = (applicationId, employerUserId) =>
  prisma.application.findFirst({
    where: { id: applicationId, jobPost: { employerProfile: { userId: employerUserId } } },
    select: { profileSnapshot: true, cv: { select: { fileId: true } } },
  });
