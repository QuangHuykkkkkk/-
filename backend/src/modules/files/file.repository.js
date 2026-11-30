import prisma from '../../config/prisma.js';

export const createFile = (data) => prisma.fileUpload.create({ data });

export const findFileById = (id) => prisma.fileUpload.findUnique({ where: { id } });

/** Lượt NTD mở CV (trang "Ai xem hồ sơ của tôi" của sinh viên) */
export const logCvView = (application) =>
  prisma.profileView.create({
    data: {
      studentProfileId: application.studentProfileId,
      employerProfileId: application.jobPost.employerProfileId,
      applicationId: application.id,
      kind: 'CV',
    },
  });

export const findFilesByIds = (ids) => prisma.fileUpload.findMany({ where: { id: { in: ids } } });

export const logView = (data) => prisma.fileViewLog.create({ data });

/** Đơn ứng tuyển vào tin của NTD (userId) — để kiểm tra quyền xem CV */
export const findApplicationForEmployer = (applicationId, employerUserId) =>
  prisma.application.findFirst({
    where: { id: applicationId, jobPost: { employerProfile: { userId: employerUserId } } },
    select: {
      id: true,
      studentProfileId: true,
      profileSnapshot: true,
      cv: { select: { fileId: true } },
      jobPost: { select: { employerProfileId: true } },
    },
  });
