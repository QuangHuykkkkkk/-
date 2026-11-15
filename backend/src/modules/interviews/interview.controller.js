import * as interviewService from './interview.service.js';

const ok = (res, status, message, data) => res.status(status).json({ success: true, message, data });

// ----- Nhà tuyển dụng -----
export const listForEmployer = async (req, res) => ok(res, 200, 'Lấy lịch phỏng vấn thành công', await interviewService.listForEmployer(req.user.id, req.query));
export const create = async (req, res) =>
  ok(res, 201, 'Đã gửi lời mời phỏng vấn', await interviewService.create(req.user.id, req.params.applicationId, req.body));
export const update = async (req, res) => ok(res, 200, 'Đã cập nhật lịch phỏng vấn', await interviewService.update(req.user.id, req.params.id, req.body));
export const cancel = async (req, res) => ok(res, 200, 'Đã huỷ lịch phỏng vấn', await interviewService.cancel(req.user.id, req.params.id, req.body.reason));
export const complete = async (req, res) => ok(res, 200, 'Đã đánh dấu đã phỏng vấn', await interviewService.complete(req.user.id, req.params.id));
export const respondRequest = async (req, res) =>
  ok(res, 200, 'Đã phản hồi yêu cầu đổi lịch', await interviewService.respondRequest(req.user.id, req.params.id, req.body));

// ----- Sinh viên -----
export const confirm = async (req, res) => ok(res, 200, 'Đã xác nhận tham gia phỏng vấn', await interviewService.confirm(req.user.id, req.params.id));
export const requestReschedule = async (req, res) =>
  ok(res, 200, 'Đã gửi yêu cầu đổi lịch', await interviewService.requestReschedule(req.user.id, req.params.id, req.body));
