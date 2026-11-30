import { downloadCsv } from '../utils/download';
import client from './client';
import unwrap from './unwrap';

/** API quản lý người dùng của Admin (Đợt 4 — Bước 2). */

const withKey = (key) => (key ? { headers: { 'Idempotency-Key': key } } : undefined);

export const listUsers = (params) => client.get('/admin/users', { params }).then(unwrap);
export const getUser = (id) => client.get(`/admin/users/${id}`).then(unwrap);
export const getLockImpact = (id) => client.get(`/admin/users/${id}/lock-impact`).then(unwrap);
/** payload: { reason, publicMessage, reportId?, confirmEmail } → 422 EMAIL_MISMATCH */
export const lockUser = (id, payload, key) => client.post(`/admin/users/${id}/lock`, payload, withKey(key)).then(unwrap);
export const unlockUser = (id, reason, key) => client.post(`/admin/users/${id}/unlock`, { reason }, withKey(key)).then(unwrap);
export const revokeUserSessions = (id) => client.post(`/admin/users/${id}/revoke-sessions`).then(unwrap);
export const exportUsers = (params) => downloadCsv('/admin/users/export.csv', params, 'nguoi-dung');
