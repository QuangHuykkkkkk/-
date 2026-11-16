import prisma from '../../config/prisma.js';
import { requestInclude } from '../employers/employer.repository.js';

/**
 * Hàng đợi duyệt xác minh của Admin.
 */

export const listRequests = ({ status, orderBy, skip, take }) =>
  prisma.$transaction([
    prisma.employerVerificationRequest.findMany({
      where: { status },
      orderBy,
      skip,
      take,
      select: {
        id: true,
        attempt: true,
        status: true,
        employerType: true,
        companyName: true,
        submittedAt: true,
        reviewedAt: true,
        employerProfile: { select: { companyName: true } },
      },
    }),
    prisma.employerVerificationRequest.count({ where: { status } }),
  ]);

export const findRequest = (id) => prisma.employerVerificationRequest.findUnique({ where: { id }, include: requestInclude });

export const findAttempt = (employerProfileId, attempt) =>
  prisma.employerVerificationRequest.findFirst({ where: { employerProfileId, attempt }, include: requestInclude });

/**
 * Ghi quyết định: chỉ khi yêu cầu còn PENDING (tránh hai Admin cùng duyệt).
 * Cập nhật hồ sơ NTD + gửi thông báo trong cùng transaction.
 * @returns {Promise<boolean>} false = yêu cầu đã được xử lý trước đó
 */
export const decide = ({ requestId, requestData, profileId, profileData, notification }) =>
  prisma.$transaction(async (tx) => {
    const { count } = await tx.employerVerificationRequest.updateMany({
      where: { id: requestId, status: 'PENDING' },
      data: requestData,
    });
    if (!count) return false;
    await tx.employerProfile.update({ where: { id: profileId }, data: { ...profileData, version: { increment: 1 } } });
    await tx.notification.create({ data: notification });
    return true;
  });
