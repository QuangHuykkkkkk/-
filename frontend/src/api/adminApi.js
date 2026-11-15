import client from './client';

/**
 * API khu vực quản trị: dashboard, người dùng, báo cáo vi phạm, danh mục, nhật ký.
 * (Duyệt xác minh: adminVerificationApi.js · Kiểm duyệt tin: jobApi.js)
 */
const unwrap = (response) => response.data?.data ?? response.data;

// ----- Bảng điều khiển -----
export const getPendingCounts = () => client.get('/admin/dashboard/pending').then(unwrap);
export const getOverview = () => client.get('/admin/dashboard/overview').then(unwrap);
export const getTimeseries = (days = 30) => client.get('/admin/dashboard/timeseries', { params: { days } }).then(unwrap);
export const getBreakdown = () => client.get('/admin/dashboard/breakdown').then(unwrap);

// ----- Người dùng -----
export const listUsers = (params) => client.get('/admin/users', { params }).then(unwrap);
export const getUser = (id) => client.get(`/admin/users/${id}`).then(unwrap);
export const createAdmin = (payload) => client.post('/admin/users', payload).then(unwrap);
export const lockUser = (id, reason) => client.post(`/admin/users/${id}/lock`, { reason }).then(unwrap);
export const unlockUser = (id) => client.post(`/admin/users/${id}/unlock`).then(unwrap);
export const changeRole = (id, role) => client.post(`/admin/users/${id}/role`, { role }).then(unwrap);

// ----- Báo cáo vi phạm -----
export const listReports = (params) => client.get('/admin/reports', { params }).then(unwrap);
export const getReport = (id) => client.get(`/admin/reports/${id}`).then(unwrap);
export const reviewReport = (id) => client.post(`/admin/reports/${id}/review`).then(unwrap);
/** @param {{ note: string, hideJob?: boolean, lockEmployer?: boolean }} payload */
export const resolveReport = (id, payload) => client.post(`/admin/reports/${id}/resolve`, payload).then(unwrap);
export const dismissReport = (id, note) => client.post(`/admin/reports/${id}/dismiss`, { note }).then(unwrap);

// ----- Danh mục: type = industries | skills | locations -----
export const listCategories = (type, q) => client.get(`/admin/categories/${type}`, { params: q ? { q } : {} }).then(unwrap);
export const createCategory = (type, payload) => client.post(`/admin/categories/${type}`, payload).then(unwrap);
export const updateCategory = (type, id, payload) => client.put(`/admin/categories/${type}/${id}`, payload).then(unwrap);
export const deleteCategory = (type, id) => client.delete(`/admin/categories/${type}/${id}`);

// ----- Nhật ký -----
export const listAuditLogs = (params) => client.get('/admin/audit-logs', { params }).then(unwrap);
