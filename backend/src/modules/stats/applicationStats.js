import prisma from '../../config/prisma.js';
import { inPeriod, mean, rate } from '../../utils/period.js';

/**
 * Tính số liệu tuyển dụng từ lịch sử đơn — dùng chung cho thống kê NTD và Admin.
 * Một đơn được tính vào bước nếu ĐÃ TỪNG đạt bước đó trong kỳ (theo application_histories).
 */

const HOUR = 3_600_000;

/** Bước → các trạng thái CSDL */
const STEP_STATUSES = {
  applied: ['SUBMITTED'],
  reviewing: ['REVIEWING', 'SHORTLISTED'],
  interviewing: ['INTERVIEWING'],
  offered: ['OFFERED'],
  hired: ['HIRED'],
  rejected: ['REJECTED'],
  withdrawn: ['WITHDRAWN'],
  offerDeclined: ['OFFER_DECLINED'],
};

export const FUNNEL_NOTE = 'Một đơn được tính vào bước nếu đã từng đạt bước đó trong kỳ đã chọn.';

/** Đơn nộp trong [start, end) hoặc có thay đổi trạng thái trong khoảng đó */
export const loadApplications = (scope, start, end) =>
  prisma.application.findMany({
    where: {
      ...scope,
      OR: [{ appliedAt: { gte: start, lt: end } }, { histories: { some: { createdAt: { gte: start, lt: end } } } }],
    },
    select: {
      id: true,
      jobPostId: true,
      status: true,
      appliedAt: true,
      histories: { select: { fromStatus: true, toStatus: true, createdAt: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
    },
  });

/** Đề nghị được phản hồi (chấp nhận / từ chối) trong khoảng */
export const loadRespondedOffers = (applicationScope, start, end) =>
  prisma.jobOffer.findMany({
    where: { application: applicationScope, status: { in: ['ACCEPTED', 'DECLINED'] }, respondedAt: { gte: start, lt: end } },
    select: { status: true, respondedAt: true },
  });

/** Ngày đạt bước lần đầu trong kỳ (null = không đạt trong kỳ) */
export const reachedAt = (application, step, range) => {
  if (step === 'applied') return inPeriod(application.appliedAt, range) ? application.appliedAt : null;
  return application.histories.find((h) => STEP_STATUSES[step].includes(h.toStatus) && inPeriod(h.createdAt, range))?.createdAt ?? null;
};

/** Số đơn đạt từng bước trong kỳ. range: { start, end } */
export const countSteps = (applications, range) =>
  Object.fromEntries(Object.keys(STEP_STATUSES).map((step) => [step, applications.filter((a) => reachedAt(a, step, range)).length]));

/** Phễu + nhánh rời khỏi */
export const toFunnel = (steps) => ({
  applied: steps.applied,
  reviewing: steps.reviewing,
  interviewing: steps.interviewing,
  offered: steps.offered,
  hired: steps.hired,
  exits: { rejected: steps.rejected, withdrawn: steps.withdrawn, offerDeclined: steps.offerDeclined },
});

/** Tỷ lệ tuyển: đơn NỘP TRONG KỲ đã đạt "Đã tuyển" / tổng đơn NỘP TRONG KỲ */
export const cohortHireRate = (applications, range) => {
  const submitted = applications.filter((a) => inPeriod(a.appliedAt, range));
  return rate(submitted.filter((a) => a.status === 'HIRED').length, submitted.length);
};

/** Thời gian phản hồi đầu tiên (giờ): nộp đơn → NTD chuyển khỏi "Mới"; bỏ qua đơn sinh viên tự rút */
export const avgFirstResponseHours = (applications, range) => {
  const hours = [];
  applications.forEach((a) => {
    if (!inPeriod(a.appliedAt, range)) return;
    const first = a.histories.find((h) => h.fromStatus === 'SUBMITTED');
    if (first && first.toStatus !== 'WITHDRAWN') hours.push((first.createdAt - a.appliedAt) / HOUR);
  });
  return mean(hours);
};

export const offerAcceptRate = (offers, range) => {
  const responded = offers.filter((o) => inPeriod(o.respondedAt, range));
  return rate(responded.filter((o) => o.status === 'ACCEPTED').length, responded.length);
};

/** Định nghĩa + công thức hiển thị ở nút ⓘ */
export const APPLICATION_DEFINITIONS = Object.freeze({
  total: 'Số đơn sinh viên nộp trong kỳ.',
  reviewing: 'Số đơn được chuyển sang "Đang xem xét" trong kỳ.',
  interviewing: 'Số đơn được mời phỏng vấn trong kỳ (mỗi đơn tính một lần, dù nhiều vòng).',
  offered: 'Số đơn được gửi đề nghị trong kỳ (mỗi đơn tính một lần, dù nhiều phiên bản).',
  hired: 'Số đơn chuyển sang "Đã tuyển" trong kỳ (sinh viên chấp nhận đề nghị).',
  rejected: 'Số đơn bị từ chối trong kỳ.',
  withdrawn: 'Số đơn sinh viên tự rút trong kỳ.',
  avgFirstResponseHours:
    'Trung bình thời gian từ lúc nộp đơn đến khi đơn rời trạng thái "Mới". Tính trên đơn nộp trong kỳ đã được phản hồi, không tính đơn sinh viên tự rút.',
  offerAcceptRate: 'Số đề nghị được chấp nhận trong kỳ / Số đề nghị đã được phản hồi (chấp nhận hoặc từ chối) trong kỳ.',
  hireRate: 'Số đơn nộp trong kỳ đã đạt Đã tuyển / Tổng số đơn nộp trong kỳ.',
  funnel: `${FUNNEL_NOTE} Tỷ lệ = số đơn đạt bước này / số đơn đạt bước liền trước; có thể vượt 100% khi đơn bỏ qua bước phỏng vấn hoặc đã đạt bước trước từ kỳ trước.`,
});
