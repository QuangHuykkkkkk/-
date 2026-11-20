import client from './client';
import unwrap from './unwrap';

/** API ứng tuyển + đơn ứng tuyển của sinh viên (Đợt 2) */

/** → { state: eligible|already_applied|can_reapply|closed|expired|hidden|paused, applicationId?, applicationStatus?, lastWithdrawnAt? } */
export const getApplyEligibility = (jobId) => client.get(`/jobs/${jobId}/apply-eligibility`).then(unwrap);

/** → { eligibility, job, profileSummary, cvs, defaultCvId, availability, overlap, match, missingRequired, contactSharePolicy } */
export const getApplyPreview = (jobId) => client.get(`/jobs/${jobId}/apply-preview`).then(unwrap);

/**
 * Gửi đơn. Cùng Idempotency-Key → server trả lại đơn đã tạo, không tạo đơn thứ hai.
 * → { applicationId } | 409 ALREADY_APPLIED { applicationId } | 410 JOB_CLOSED | 422 PROFILE_INCOMPLETE { missing }
 */
export const submitApplication = ({ jobId, cvId, coverMessage }, idempotencyKey) =>
  client.post('/applications', { jobId, cvId, coverMessage }, { headers: { 'Idempotency-Key': idempotencyKey } }).then(unwrap);

/** → { items, total, counts: { active, hired, closed }, unseenCount } */
export const listApplications = (params) => client.get('/student/applications', { params }).then(unwrap);
export const getApplication = (id) => client.get(`/student/applications/${id}`).then(unwrap);
export const markApplicationSeen = (id) => client.post(`/student/applications/${id}/seen`).then(unwrap);
/** { reason?, note?, version } → chi tiết đơn | 409 TRANSITION_NOT_ALLOWED | 409 VERSION_CONFLICT */
export const withdrawApplication = (id, payload) => client.post(`/student/applications/${id}/withdraw`, payload).then(unwrap);
