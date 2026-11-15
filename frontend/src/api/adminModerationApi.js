import client from './client';
import unwrap from './unwrap';

/**
 * API kiểm duyệt tin của Admin.
 * tab: 'new' | 'revisions' | 'changes_requested' | 'published' | 'hidden'
 */

/** @returns {Promise<{ items: object[], total: number }>} */
export const listModerationJobs = (params) => client.get('/admin/moderation/jobs', { params }).then(unwrap);

/** @returns {Promise<object>} job + revision + previousApproved + flags + employerSummary + history */
export const getModerationJob = (id) => client.get(`/admin/moderation/jobs/${id}`).then(unwrap);

/**
 * @param {number} id
 * @param {{ action: 'approve'|'request_changes'|'reject'|'hide'|'unhide', reason?: string, revisionId?: number, sections?: string[] }} decision
 */
export const decideModerationJob = (id, decision) =>
  client.post(`/admin/moderation/jobs/${id}/decision`, decision).then(unwrap);
