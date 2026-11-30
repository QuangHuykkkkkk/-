import { downloadCsv } from '../utils/download';
import client from './client';
import unwrap from './unwrap';

/** API tổng quan Admin và thống kê (Đợt 4 — Bước 3, Đợt 5 — Bước 4). */

export const getAdminDashboard = (range) => client.get('/admin/dashboard', { params: { range } }).then(unwrap);
export const getQueueCounts = () => client.get('/admin/queue-counts').then(unwrap);

/** tab: 'users' | 'jobs' | 'applications' | 'safety' */
export const getAdminStats = (tab, params) => client.get(`/admin/stats/${tab}`, { params }).then(unwrap);
export const exportAdminStats = (tab, chart, params) =>
  downloadCsv(`/admin/stats/${tab}/export.csv`, { ...params, chart }, `thong-ke-${tab}-${chart}`);

export const getEmployerStats = (params) => client.get('/employer/stats', { params }).then(unwrap);
export const exportEmployerStats = (params) => downloadCsv('/employer/stats/export.csv', params, 'thong-ke-theo-tin');
