import * as applicationService from './application.service.js';

const ok = (res, status, message, data) => res.status(status).json({ success: true, message, data });

// ----- Sinh viên -----
export const apply = async (req, res) =>
  ok(res, 201, 'Đã gửi hồ sơ ứng tuyển. Nhà tuyển dụng sẽ liên hệ qua thông báo.', await applicationService.apply(req.user.id, req.params.jobId, req.body));
export const listMine = async (req, res) => ok(res, 200, 'Lấy đơn ứng tuyển thành công', await applicationService.listMine(req.user.id));
export const withdraw = async (req, res) =>
  ok(res, 200, 'Đã rút hồ sơ', await applicationService.withdraw(req.user.id, req.params.id, req.body?.reason));

// ----- Nhà tuyển dụng -----
export const listForEmployer = async (req, res) =>
  ok(res, 200, 'Lấy danh sách ứng viên thành công', await applicationService.listForEmployer(req.user.id, req.query));
export const getForEmployer = async (req, res) =>
  ok(res, 200, 'Lấy hồ sơ ứng viên thành công', await applicationService.getForEmployer(req.user.id, req.params.id));
export const updateStatus = async (req, res) =>
  ok(res, 200, 'Đã cập nhật trạng thái hồ sơ', await applicationService.updateStatus(req.user.id, req.params.id, req.body));
