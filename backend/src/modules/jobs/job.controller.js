import { auditContext, recordAudit } from '../../services/auditLog.js';
import * as jobService from './job.service.js';

const ok = (res, status, message, data) => res.status(status).json({ success: true, message, data });

// ----- Công khai -----

export const meta = async (req, res) => ok(res, 200, 'Lấy danh mục thành công', await jobService.getMeta());
export const listPublic = async (req, res) => ok(res, 200, 'Lấy danh sách việc làm thành công', await jobService.listPublic(req.query));
export const getPublic = async (req, res) => ok(res, 200, 'Lấy tin tuyển dụng thành công', await jobService.getPublic(req.params.slugId));

// ----- Nhà tuyển dụng -----

export const listMine = async (req, res) => ok(res, 200, 'Lấy danh sách tin thành công', await jobService.listMine(req.user.id, req.query));
export const getMine = async (req, res) => ok(res, 200, 'Lấy tin thành công', await jobService.getMine(req.user.id, req.params.id));
export const check = async (req, res) => ok(res, 200, 'Đã kiểm tra nội dung', await jobService.checkDraft(req.user.id, req.body));

export const create = async (req, res) => {
  const { job, message } = await jobService.createJob(req.user.id, req.body);
  ok(res, 201, message, job);
};

export const update = async (req, res) => {
  const { job, message } = await jobService.updateJob(req.user.id, req.params.id, req.body);
  ok(res, 200, message, job);
};

export const submit = async (req, res) => {
  const { job, message } = await jobService.submitJob(req.user.id, req.params.id);
  ok(res, 200, message, job);
};

export const pause = async (req, res) => ok(res, 200, 'Đã tạm dừng nhận hồ sơ', await jobService.pauseJob(req.user.id, req.params.id));
export const resume = async (req, res) => ok(res, 200, 'Đã mở lại tin', await jobService.resumeJob(req.user.id, req.params.id));
export const close = async (req, res) => ok(res, 200, 'Đã đóng tin', await jobService.closeJob(req.user.id, req.params.id));
export const duplicate = async (req, res) => ok(res, 201, 'Đã tạo bản nháp từ tin này', await jobService.duplicateJob(req.user.id, req.params.id));

export const remove = async (req, res) => {
  await jobService.deleteJob(req.user.id, req.params.id);
  res.status(204).end();
};

// ----- Quản trị viên -----

export const adminList = async (req, res) => ok(res, 200, 'Lấy danh sách tin thành công', await jobService.listForAdmin(req.query));
export const adminGet = async (req, res) => ok(res, 200, 'Lấy tin thành công', await jobService.getForAdmin(req.params.id));
/** Thao tác kiểm duyệt + ghi nhật ký */
const moderate = (action, verb, run) => async (req, res) => {
  const job = await run(req);
  await recordAudit(auditContext(req), {
    action: `job.${action}`,
    targetType: 'job',
    targetId: job.id,
    summary: `${verb} tin "${job.title}" (${job.employer.name})`,
    ...(req.body?.reason && { metadata: { reason: req.body.reason.trim() } }),
  });
  ok(res, 200, `Đã ${verb.toLowerCase()} tin`, job);
};

export const adminApprove = moderate('approve', 'Duyệt', (req) => jobService.approve(req.user.id, req.params.id));
export const adminReject = moderate('reject', 'Từ chối', (req) => jobService.reject(req.user.id, req.params.id, req.body.reason));
export const adminHide = moderate('hide', 'Ẩn', (req) => jobService.hide(req.user.id, req.params.id, req.body.reason));
export const adminRestore = moderate('restore', 'Khôi phục', (req) => jobService.restore(req.user.id, req.params.id));
