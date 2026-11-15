import prisma from '../../config/prisma.js';

/**
 * Truy vấn CSDL cho hồ sơ đơn vị và xác minh của nhà tuyển dụng.
 */

export const findProfileByUserId = (userId) => prisma.employerProfile.findUnique({ where: { userId } });

export const createProfile = (userId, data) => prisma.employerProfile.create({ data: { userId, ...data } });

export const updateProfile = (id, data) => prisma.employerProfile.update({ where: { id }, data });

export const findLatestRequest = (employerProfileId) =>
  prisma.employerVerificationRequest.findFirst({
    where: { employerProfileId },
    orderBy: { submittedAt: 'desc' },
  });

// ----- Phiên quét khuôn mặt -----

export const countLivenessSessionsSince = (employerProfileId, since) =>
  prisma.verificationLivenessSession.count({ where: { employerProfileId, createdAt: { gte: since } } });

export const createLivenessSession = (data) => prisma.verificationLivenessSession.create({ data });

export const findLivenessSession = (token) => prisma.verificationLivenessSession.findUnique({ where: { token } });

/** Lưu kết quả xác thực khuôn mặt — chỉ khi phiên chưa dùng và chưa xác thực */
export const saveFaceResult = (id, data) =>
  prisma.verificationLivenessSession.updateMany({ where: { id, usedAt: null, faceCheckedAt: null }, data });

/** Đánh dấu đã dùng — chỉ thành công một lần (chống gửi lại cùng một phiên) */
export const consumeLivenessSession = (id) =>
  prisma.verificationLivenessSession.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } });

// ----- Chống gian lận: trùng ảnh / trùng CCCD giữa các tài khoản -----

export const findDocumentsByHashesFromOthers = (hashes, employerProfileId) =>
  prisma.employerVerificationDocument.findMany({
    where: { sha256: { in: hashes }, request: { employerProfileId: { not: employerProfileId } } },
    select: { sha256: true, request: { select: { employerProfileId: true } } },
  });

export const countOtherProfilesWithIdHash = async (idHash, employerProfileId) => {
  const rows = await prisma.employerVerificationRequest.findMany({
    where: {
      representativeIdHash: idHash,
      employerProfileId: { not: employerProfileId },
      status: { in: ['PENDING', 'APPROVED'] },
    },
    distinct: ['employerProfileId'],
    select: { employerProfileId: true },
  });
  return rows.length;
};

// ----- Gửi hồ sơ -----

/** Tạo yêu cầu xác minh + giấy tờ, chuyển hồ sơ sang PENDING, báo cho admin — trong một transaction */
export const createVerificationRequest = ({ profileId, request, documents, adminNotification }) =>
  prisma.$transaction(async (tx) => {
    const created = await tx.employerVerificationRequest.create({
      data: { employerProfileId: profileId, ...request, documents: { create: documents } },
    });
    await tx.employerProfile.update({ where: { id: profileId }, data: { verificationStatus: 'PENDING' } });

    const admins = await tx.user.findMany({
      where: { role: { code: 'ADMIN' }, status: 'ACTIVE' },
      select: { id: true },
    });
    if (admins.length > 0) {
      await tx.notification.createMany({
        data: admins.map((admin) => ({
          userId: admin.id,
          type: 'EMPLOYER_VERIFICATION',
          title: adminNotification.title,
          content: adminNotification.content,
          link: `/admin/duyet-xac-minh/${created.id}`,
        })),
      });
    }
    return created;
  });

export const createNotification = (data) => prisma.notification.create({ data });
