import prisma from '../../config/prisma.js';

/**
 * Truy vấn CSDL cho chức năng admin duyệt xác minh nhà tuyển dụng.
 */

export const listRequests = async ({ status, skip, take }) => {
  const where = status ? { status } : {};
  const [items, total] = await prisma.$transaction([
    prisma.employerVerificationRequest.findMany({
      where,
      // Chờ duyệt: cũ nhất trước (xử lý theo thứ tự). Đã xử lý: mới nhất trước.
      orderBy: { submittedAt: status === 'PENDING' ? 'asc' : 'desc' },
      skip,
      take,
      include: { employerProfile: { select: { user: { select: { email: true } } } } },
    }),
    prisma.employerVerificationRequest.count({ where }),
  ]);
  return { items, total };
};

export const findRequestDetail = (id) =>
  prisma.employerVerificationRequest.findUnique({
    where: { id },
    include: {
      documents: { orderBy: { id: 'asc' } },
      reviewedBy: { select: { id: true, email: true, fullName: true } },
      employerProfile: {
        include: {
          user: { select: { id: true, email: true, status: true, createdAt: true, emailVerifiedAt: true } },
          _count: { select: { verificationRequests: true, reports: true } },
        },
      },
    },
  });

export const findDocument = (requestId, documentId) =>
  prisma.employerVerificationDocument.findFirst({ where: { id: documentId, requestId } });

/**
 * Ghi quyết định — chỉ khi yêu cầu còn PENDING (chống hai admin duyệt cùng lúc).
 * @returns {Promise<boolean>} false nếu yêu cầu đã được xử lý trước đó
 */
export const decide = ({ requestId, profileId, userId, reviewerId, approved, reason, notification }) =>
  prisma.$transaction(async (tx) => {
    const now = new Date();
    const { count } = await tx.employerVerificationRequest.updateMany({
      where: { id: requestId, status: 'PENDING' },
      data: {
        status: approved ? 'APPROVED' : 'REJECTED',
        rejectionReason: approved ? null : reason,
        reviewedById: reviewerId,
        reviewedAt: now,
      },
    });
    if (count === 0) return false;

    await tx.employerProfile.update({
      where: { id: profileId },
      data: approved
        ? { verificationStatus: 'VERIFIED', verifiedAt: now }
        : { verificationStatus: 'REJECTED', verifiedAt: null },
    });
    await tx.notification.create({ data: { userId, type: 'EMPLOYER_VERIFICATION', ...notification } });
    return true;
  });

export const findSelfies = (requestId) =>
  prisma.employerVerificationDocument.findMany({
    where: { requestId, documentType: 'FACE_SELFIE', deletedAt: null },
  });

export const markDocumentsDeleted = (ids) =>
  prisma.employerVerificationDocument.updateMany({ where: { id: { in: ids } }, data: { deletedAt: new Date() } });
