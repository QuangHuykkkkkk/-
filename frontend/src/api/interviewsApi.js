import client from './client';
import unwrap from './unwrap';

/**
 * API lịch phỏng vấn (Đợt 3 — Bước 2).
 * Gửi thời gian dạng ISO có múi giờ ("2026-11-24T18:00:00+07:00"); server trả ISO UTC.
 * mode: onsite | online. status: scheduled | confirmed | reschedule_requested | cancelled | completed | no_show.
 */

// ---------- Nhà tuyển dụng ----------

/** Dữ liệu mở form hẹn: { candidate, job, roundNo, canSchedule, firstInterview, defaultAddress, durationOptions, noteTemplates, suggestions, info } */
export const getInterviewDraft = (applicationId) => client.get(`/employer/applications/${applicationId}/interview-draft`).then(unwrap);

/** 3–5 khung giờ trong lịch rảnh của SV: [{ startsAt, endsAt, label }] */
export const getInterviewSuggestions = (applicationId, params) =>
  client.get(`/employer/applications/${applicationId}/interview-suggestions`, { params }).then(unwrap);

/** Cảnh báo mềm cho giờ đang chọn → { warnings: [{ code, message }] } */
export const checkInterviewTime = (applicationId, params) =>
  client.get(`/employer/applications/${applicationId}/interview-check`, { params }).then(unwrap);

/** → { interview, warnings, application } */
export const createInterview = (payload) => client.post('/employer/interviews', payload).then(unwrap);

/** → { interview, warnings } */
export const updateInterview = (id, payload) => client.put(`/employer/interviews/${id}`, payload).then(unwrap);

export const getEmployerInterview = (id) => client.get(`/employer/interviews/${id}`).then(unwrap);

/** → { interview } */
export const cancelInterview = (id, reason, idempotencyKey) =>
  client.post(`/employer/interviews/${id}/cancel`, { reason }, { headers: { 'Idempotency-Key': idempotencyKey } }).then(unwrap);

/** { view, from, to, jobId, status } → { view, from, to, items, needsAction: { rescheduleRequests, missingResults } } */
export const listEmployerInterviews = (params) => client.get('/employer/interviews', { params }).then(unwrap);

/** { action: 'accept'|'decline', slotIndex?, note? } → { interview } */
export const respondReschedule = (id, requestId, payload) =>
  client.post(`/employer/interviews/${id}/reschedule/${requestId}`, payload).then(unwrap);

/** { result: passed|failed|undecided, noShow?, resultNote? } → { interview, nextStep: { action, message } } */
export const recordInterviewResult = (id, payload) => client.post(`/employer/interviews/${id}/result`, payload).then(unwrap);

// ---------- Sinh viên ----------

/** { tab } → { tab, counts, items } */
export const listStudentInterviews = (tab) => client.get('/student/interviews', { params: { tab } }).then(unwrap);

export const confirmInterview = (id) => client.post(`/student/interviews/${id}/confirm`).then(unwrap);

/** { proposedSlots: [{ startsAt, endsAt }], message } */
export const requestInterviewReschedule = (id, payload) => client.post(`/student/interviews/${id}/reschedule-request`, payload).then(unwrap);

/** Gợi ý từ lịch rảnh của bạn: [{ startsAt, endsAt, label }] */
export const getStudentRescheduleSuggestions = (id) => client.get(`/student/interviews/${id}/reschedule-suggestions`).then(unwrap);
