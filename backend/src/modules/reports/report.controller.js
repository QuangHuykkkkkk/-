import { auditContext, recordAudit } from '../../services/auditLog.js';
import * as reportService from './report.service.js';

const ok = (res, status, message, data) => res.status(status).json({ success: true, message, data });
const subjectOf = (report) => (report.job ? `tin "${report.job.title}"` : `nhà tuyển dụng ${report.employer?.name}`);

// ----- Người dùng -----

export const create = async (req, res) => {
  const { report, escalated } = await reportService.create(req.user, req.body);
  if (escalated) {
    await recordAudit(
      { actorId: null, ip: null },
      {
        action: 'job.auto_escalate',
        targetType: 'job',
        targetId: report.job.id,
        summary: `Tự động tạm gỡ ${subjectOf(report)} do bị nhiều người báo cáo`,
      },
    );
  }
  ok(res, 201, 'Đã gửi báo cáo. Cảm ơn bạn đã giúp cộng đồng an toàn hơn.', report);
};

export const listMine = async (req, res) => ok(res, 200, 'Lấy báo cáo của bạn thành công', await reportService.listMine(req.user.id));

// ----- Quản trị viên -----

export const list = async (req, res) => ok(res, 200, 'Lấy danh sách báo cáo thành công', await reportService.list(req.query));
export const detail = async (req, res) => ok(res, 200, 'Lấy báo cáo thành công', await reportService.detail(req.params.id));

export const review = async (req, res) => {
  const report = await reportService.review(req.user.id, req.params.id);
  await recordAudit(auditContext(req), {
    action: 'report.review',
    targetType: 'report',
    targetId: report.id,
    summary: `Nhận xử lý báo cáo #${report.id} về ${subjectOf(report)}`,
  });
  ok(res, 200, 'Đã nhận xử lý báo cáo', report);
};

export const resolve = async (req, res) => {
  const { report, actions } = await reportService.resolve(req.user.id, req.params.id, req.body);
  const extra = [actions.includes('hide_job') && 'ẩn tin', actions.includes('lock_employer') && 'khoá tài khoản NTD'].filter(Boolean);
  await recordAudit(auditContext(req), {
    action: 'report.resolve',
    targetType: 'report',
    targetId: report.id,
    summary: `Xác nhận vi phạm báo cáo #${report.id} về ${subjectOf(report)}${extra.length ? ` (${extra.join(', ')})` : ''}`,
    metadata: { note: report.resolutionNote, actions },
  });
  ok(res, 200, 'Đã xử lý báo cáo', { ...report, actions });
};

export const dismiss = async (req, res) => {
  const report = await reportService.dismiss(req.user.id, req.params.id, req.body);
  await recordAudit(auditContext(req), {
    action: 'report.dismiss',
    targetType: 'report',
    targetId: report.id,
    summary: `Kết luận không vi phạm báo cáo #${report.id} về ${subjectOf(report)}`,
    metadata: { note: report.resolutionNote },
  });
  ok(res, 200, 'Đã đóng báo cáo', report);
};
