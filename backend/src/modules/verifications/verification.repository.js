import prisma from '../../config/prisma.js';
import { statusChange, writeAudit } from '../../services/audit.js';
import { createOutbox } from '../../services/notifier.js';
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
export const decide = async ({ requestId, requestData, profileId, profileData, notification }) => {
  const outbox = createOutbox();
  const decided = await prisma.$transaction(async (tx) => {
    const { count } = await tx.employerVerificationRequest.updateMany({
      where: { id: requestId, status: 'PENDING' },
      data: requestData,
    });
    if (!count) return false;
    await tx.employerProfile.update({ where: { id: profileId }, data: { ...profileData, version: { increment: 1 } } });
    const request = await tx.employerVerificationRequest.findUnique({
      where: { id: requestId },
      select: { companyName: true, status: true, decisionReason: true, attempt: true },
    });
    await writeAudit(tx, {
      action: notification.type,
      entity: { type: 'verification', id: requestId, label: request.companyName },
      changes: [statusChange('verification', 'PENDING', request.status)],
      metadata: { reason: request.decisionReason, attempt: request.attempt },
    });
    await outbox.notify(tx, notification);
    return true;
  });
  void outbox.flush();
  return decided;
};
