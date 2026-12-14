import client from './client';
import unwrap from './unwrap';

/**
 * API tin tuyển dụng của nhà tuyển dụng.
 * Trạng thái tin: draft | pending_review | changes_requested | open | expired | paused | closed | rejected | hidden
 */

/** @returns {Promise<{ items: object[], total: number, counts: Record<string, number> }>} */
export const listEmployerJobs = (params) => client.get('/employer/jobs', { params }).then(unwrap);

/** @returns {Promise<object>} job + pendingRevision? + lastModeration? + live? (bản đang công khai) */
export const getEmployerJob = (id) => client.get(`/employer/jobs/${id}`).then(unwrap);

/** Tạo tin nháp */
export const createEmployerJob = (payload) => client.post('/employer/jobs', payload).then(unwrap);

/** Lưu nháp — kèm version; 409 VERSION_CONFLICT, 422 {fields} */
export const updateEmployerJob = (id, payload) => client.put(`/employer/jobs/${id}`, payload).then(unwrap);

/** Đổi số lượng / hạn nộp — không cần duyệt lại */
export const quickUpdateEmployerJob = (id, payload) => client.patch(`/employer/jobs/${id}/quick`, payload).then(unwrap);

/** Gửi duyệt — 403 EMPLOYER_NOT_VERIFIED, 409 PENDING_REVISION_EXISTS, 422 {fields} */
export const submitEmployerJob = (id) => client.post(`/employer/jobs/${id}/submit`).then(unwrap);

/** Rút bản đang chờ duyệt (tin mới → về nháp; bản sửa → huỷ bản sửa) */
export const withdrawJobRevision = (id) => client.post(`/employer/jobs/${id}/withdraw-revision`).then(unwrap);

/** @param {'paused'|'open'|'closed'} to */
export const changeJobStatus = (id, to, reason) => client.post(`/employer/jobs/${id}/status`, { to, reason }).then(unwrap);

export const duplicateEmployerJob = (id) => client.post(`/employer/jobs/${id}/duplicate`).then(unwrap);

export const deleteEmployerJob = (id) => client.delete(`/employer/jobs/${id}`).then(unwrap);
