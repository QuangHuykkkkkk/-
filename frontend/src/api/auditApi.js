import { downloadCsv } from '../utils/download';
import client from './client';
import unwrap from './unwrap';

/** API nhật ký hoạt động (chỉ đọc). → { items, nextCursor, prevCursor, filters } */
export const listAuditLogs = (params) => client.get('/admin/audit-logs', { params }).then(unwrap);
/** 422 TOO_MANY_ROWS khi vượt 10.000 dòng */
export const exportAuditLogs = (params) => downloadCsv('/admin/audit-logs/export.csv', params, 'nhat-ky');
