/** Chuẩn hoá dữ liệu lịch phỏng vấn từ các API khác nhau cho các hộp thoại dùng chung */

/** Lịch (GET /employer/interviews, chi tiết ứng viên) có yêu cầu đổi giờ đang chờ → dữ liệu modal xử lý */
export const requestFromInterview = (iv, candidateName) =>
  iv.pendingReschedule
    ? {
        interviewId: iv.id,
        applicationId: iv.applicationId,
        requestId: iv.pendingReschedule.id,
        candidateName: candidateName ?? iv.candidate?.name,
        current: { startsAt: iv.startsAt, endsAt: iv.endsAt },
        proposedSlots: iv.pendingReschedule.proposedSlots,
        message: iv.pendingReschedule.message,
      }
    : null;

/** Phần tử needsAction.rescheduleRequests → dữ liệu modal xử lý */
export const requestFromNeedsAction = (r) => ({
  interviewId: r.interviewId,
  applicationId: r.candidate?.applicationId,
  requestId: r.id,
  candidateName: r.candidate?.name,
  current: r.current,
  proposedSlots: r.proposedSlots,
  message: r.message,
});

/** Lịch → dữ liệu modal ghi kết quả / huỷ */
export const resultTarget = (iv, candidateName) => ({
  id: iv.id,
  applicationId: iv.applicationId,
  startsAt: iv.startsAt,
  endsAt: iv.endsAt,
  status: iv.status,
  result: iv.result ?? null,
  resultNote: iv.resultNote ?? '',
  allowedActions: iv.allowedActions ?? [],
  candidateName: candidateName ?? iv.candidate?.name,
});
