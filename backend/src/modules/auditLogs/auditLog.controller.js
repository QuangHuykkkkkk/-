import * as auditLogService from './auditLog.service.js';

export const list = async (req, res) =>
  res.status(200).json({ success: true, message: 'Lấy nhật ký thành công', data: await auditLogService.list(req.query) });
