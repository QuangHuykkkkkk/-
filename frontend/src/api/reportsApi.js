import client from './client';
import unwrap from './unwrap';

/** API báo cáo vi phạm (Đợt 4 — Bước 1). */

const withKey = (key) => (key ? { headers: { 'Idempotency-Key': key } } : undefined);

/** → { dailyLimit, descriptionMin, descriptionMax, maxEvidence, maxEvidenceMb, urgentNotice } */
export const getReportConfig = () => client.get('/reports/config').then(unwrap);
/** → 201 { id } | 409 REPORT_ALREADY_OPEN { reportId } | 429 DAILY_LIMIT { retryAt } | 422 { fields } */
export const createReport = (payload, key) => client.post('/reports', payload, withKey(key)).then(unwrap);
export const listMyReports = (params) => client.get('/me/reports', { params }).then(unwrap);

// ----- Admin -----
export const listAdminReports = (params) => client.get('/admin/reports', { params }).then(unwrap);
export const getAdminReport = (id) => client.get(`/admin/reports/${id}`).then(unwrap);
/** → chi tiết | 409 ALREADY_ASSIGNED { assignedTo } */
export const assignReport = (id) => client.post(`/admin/reports/${id}/assign`).then(unwrap);
export const addReportNote = (id, note) => client.post(`/admin/reports/${id}/actions`, { actionType: 'note', note }).then(unwrap);
/** → { resolvedIds, skipped, resolution } */
export const resolveReport = (id, payload, key) => client.post(`/admin/reports/${id}/resolve`, payload, withKey(key)).then(unwrap);
