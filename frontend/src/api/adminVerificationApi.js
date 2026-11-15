import client from './client';

/**
 * API admin duyệt xác minh nhà tuyển dụng (/admin/verifications).
 */
const unwrap = (response) => response.data?.data ?? response.data;

/** @param {{ status?: string, page?: number, pageSize?: number }} params */
export const listVerifications = (params) => client.get('/admin/verifications', { params }).then(unwrap);

export const getVerification = (id) => client.get(`/admin/verifications/${id}`).then(unwrap);

/** Ảnh giấy tờ (đã giải mã) dạng Blob — cần gửi kèm access token nên không dùng thẳng <img src> */
export const getDocumentBlob = (id, documentId) =>
  client.get(`/admin/verifications/${id}/documents/${documentId}/file`, { responseType: 'blob' }).then((r) => r.data);

export const approveVerification = (id) => client.post(`/admin/verifications/${id}/approve`).then(unwrap);

export const rejectVerification = (id, reason) =>
  client.post(`/admin/verifications/${id}/reject`, { reason }).then(unwrap);
