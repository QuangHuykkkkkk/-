import { auditContext, recordAudit } from '../../services/auditLog.js';
import * as verificationService from './verification.service.js';

const ok = (res, status, message, data) => res.status(status).json({ success: true, message, data });

export const list = async (req, res) => {
  ok(res, 200, 'Lấy danh sách hồ sơ xác minh thành công', await verificationService.list(req.query));
};

export const detail = async (req, res) => {
  ok(res, 200, 'Lấy hồ sơ xác minh thành công', await verificationService.detail(req.params.id));
};

/** Trả ảnh đã giải mã — không cho trình duyệt/proxy lưu đệm */
export const documentFile = async (req, res) => {
  const { buffer, mimeType } = await verificationService.documentFile(req.params.id, req.params.documentId);
  res.set({
    'Content-Type': mimeType,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline',
  });
  res.send(buffer);
};

export const approve = async (req, res) => {
  const data = await verificationService.approve(req.params.id, req.user.id);
  await recordAudit(auditContext(req), {
    action: 'verification.approve',
    targetType: 'verification',
    targetId: data.id,
    summary: `Duyệt xác minh đơn vị (hồ sơ #${data.id})`,
  });
  ok(res, 200, 'Đã duyệt xác minh', data);
};

export const reject = async (req, res) => {
  const data = await verificationService.reject(req.params.id, req.user.id, req.body.reason);
  await recordAudit(auditContext(req), {
    action: 'verification.reject',
    targetType: 'verification',
    targetId: data.id,
    summary: `Từ chối hồ sơ xác minh #${data.id}`,
    metadata: { reason: req.body.reason.trim() },
  });
  ok(res, 200, 'Đã từ chối hồ sơ', data);
};
