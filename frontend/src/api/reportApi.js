import client from './client';

/**
 * Người dùng gửi báo cáo vi phạm (tin tuyển dụng / nhà tuyển dụng).
 * @param {{ targetType: 'job'|'employer', targetId: number, reason: string, description: string, evidenceUrl?: string }} payload
 */
export const createReport = (payload) => client.post('/reports', payload).then((r) => r.data?.data);

export const listMyReports = () => client.get('/reports/mine').then((r) => r.data?.data);
