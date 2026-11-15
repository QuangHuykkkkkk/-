import client from './client';
import unwrap from './unwrap';

/**
 * @param {{ status: 'pending'|'needs_more_info'|'verified'|'rejected', page?: number, pageSize?: number }} params
 * @returns {Promise<{ items: object[], total: number }>}
 */
export const listVerifications = (params) => client.get('/admin/verifications', { params }).then(unwrap);

/** @returns {Promise<object>} request + documents + previous */
export const getVerificationDetail = (id) => client.get(`/admin/verifications/${id}`).then(unwrap);

/**
 * @param {number} id
 * @param {{ action: 'approve'|'needs_more_info'|'reject', reason?: string, fixGuidance?: string, flaggedFields?: string[] }} decision
 */
export const decideVerification = (id, decision) =>
  client.post(`/admin/verifications/${id}/decision`, decision).then(unwrap);
