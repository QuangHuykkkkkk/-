import { OPEN_INTERVIEW_STATUSES } from '../../utils/enums.js';
import { INTERVIEW_INCLUDE } from '../interviews/interview.repository.js';
import { emailVars } from '../interviews/interview.service.js';
import { auditInterview, auditOffer } from './hiring.js';

/**
 * Dừng tuyển dụng hàng loạt (khoá NTD, Admin ẩn tin vi phạm): huỷ lịch phỏng vấn sắp tới và thu hồi đề nghị đang mở.
 * Chạy trong transaction của nơi gọi. `applicationWhere`: điều kiện Prisma lọc đơn bị ảnh hưởng.
 */

/** Huỷ các lịch phỏng vấn còn hiệu lực, chưa diễn ra */
export const cancelUpcomingInterviews = async (tx, applicationWhere, { reason, outbox, now = new Date() }) => {
  const interviews = await tx.interview.findMany({
    where: { status: { in: OPEN_INTERVIEW_STATUSES }, scheduledAt: { gt: now }, application: applicationWhere },
    include: INTERVIEW_INCLUDE,
  });
  for (const interview of interviews) {
    const { application } = interview;
    await tx.interviewRescheduleRequest.updateMany({
      where: { interviewId: interview.id, status: 'PENDING' },
      data: { status: 'CANCELLED', respondedAt: now, responseNote: reason },
    });
    await tx.interview.update({
      where: { id: interview.id },
      data: { status: 'CANCELLED', cancelReason: reason, cancelledAt: now, version: { increment: 1 } },
    });
    await auditInterview(tx, interview, application, 'interview.cancelled', {
      from: interview.status,
      to: 'CANCELLED',
      metadata: { reason },
    });
    await outbox.notify(tx, {
      userId: application.studentProfile.userId,
      type: 'interview.cancelled',
      title: `Lịch phỏng vấn đã huỷ: ${application.jobPost.title}`,
      body: `Lịch phỏng vấn với ${application.jobPost.employerProfile.companyName} đã được huỷ. Lý do: ${reason}.`,
      linkUrl: `/sinh-vien/don-ung-tuyen/${application.id}`,
      email: { vars: { ...emailVars(interview, application), lyDo: reason } },
    });
  }
  return interviews.length;
};

/** Thu hồi các đề nghị đang chờ phản hồi (đơn giữ OFFERED — sinh viên rút đơn được khi không còn đề nghị mở) */
export const revokeOpenOffers = async (tx, applicationWhere, { reason, outbox, now = new Date() }) => {
  const offers = await tx.jobOffer.findMany({
    where: { status: 'PENDING', expiresAt: { gt: now }, application: applicationWhere },
    include: {
      application: {
        include: {
          jobPost: { select: { title: true, employerProfile: { select: { companyName: true } } } },
          studentProfile: { select: { userId: true } },
        },
      },
    },
  });
  let revoked = 0;
  for (const offer of offers) {
    const { application } = offer;
    const { count } = await tx.jobOffer.updateMany({
      where: { id: offer.id, status: 'PENDING' },
      data: { status: 'WITHDRAWN', revokedAt: now, revokedReason: reason },
    });
    if (!count) continue; // Sinh viên vừa phản hồi
    revoked += 1;
    await tx.application.update({ where: { id: application.id }, data: { version: { increment: 1 } } });
    await auditOffer(tx, offer, application, 'offer.revoked', {
      from: 'PENDING',
      to: 'WITHDRAWN',
      metadata: { reason },
    });
    await outbox.notify(tx, {
      userId: application.studentProfile.userId,
      type: 'offer.revoked',
      title: `Đề nghị đã được thu hồi: ${offer.positionTitle || application.jobPost.title}`,
      body: `Đề nghị của ${application.jobPost.employerProfile.companyName} không còn hiệu lực. Lý do: ${reason}.`,
      linkUrl: `/sinh-vien/de-nghi/${offer.id}`,
    });
  }
  return revoked;
};
