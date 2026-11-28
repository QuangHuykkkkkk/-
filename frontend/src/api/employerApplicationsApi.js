import client from './client';
import unwrap from './unwrap';

/** API ứng viên phía nhà tuyển dụng (Đợt 3 — Bước 1) */

/** → { job, counts, unseenCount, items, total, page, pageSize, sort, orderedIds, scoreNote } */
export const listJobApplications = (jobId, params) => client.get(`/employer/jobs/${jobId}/applications`, { params }).then(unwrap);

/** params = bộ lọc của danh sách vừa xem (để server tính nav trước / tiếp) */
export const getEmployerApplication = (id, params) => client.get(`/employer/applications/${id}`, { params }).then(unwrap);

export const markApplicationSeenByEmployer = (id) => client.post(`/employer/applications/${id}/seen`).then(unwrap);

/**
 * { to: 'reviewing'|'rejected', reasonCode?, reason?, shareReasonWithStudent?, version }
 * → chi tiết đơn | 409 TRANSITION_NOT_ALLOWED | 409 VERSION_CONFLICT | 422 REASON_REQUIRED
 */
export const transitionApplication = (id, payload, idempotencyKey) =>
  client.post(`/employer/applications/${id}/transition`, payload, { headers: { 'Idempotency-Key': idempotencyKey } }).then(unwrap);

/** { ids, to, reasonCode?, reason?, shareReasonWithStudent? } → { succeeded, skipped, total, message } */
export const bulkTransitionApplications = (payload, idempotencyKey) =>
  client.post('/employer/applications/bulk-transition', payload, { headers: { 'Idempotency-Key': idempotencyKey } }).then(unwrap);

export const saveApplicationNote = (id, text) => client.put(`/employer/applications/${id}/note`, { text }).then(unwrap);

/** Link xem CV có hạn (ghi nhật ký) — kèm applicationId để server kiểm tra quyền NTD */
export const getApplicationCvUrl = (fileId, applicationId) =>
  client.get(`/files/${fileId}/view-url`, { params: { applicationId } }).then(unwrap);
