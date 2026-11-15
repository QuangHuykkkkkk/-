import * as offerService from './offer.service.js';

const ok = (res, status, message, data) => res.status(status).json({ success: true, message, data });

// ----- Nhà tuyển dụng -----
export const listForEmployer = async (req, res) => ok(res, 200, 'Lấy danh sách đề nghị thành công', await offerService.listForEmployer(req.user.id, req.query));
export const create = async (req, res) =>
  ok(res, 201, 'Đã gửi đề nghị nhận việc', await offerService.create(req.user.id, req.params.applicationId, req.body));
export const withdraw = async (req, res) => ok(res, 200, 'Đã thu hồi đề nghị', await offerService.withdraw(req.user.id, req.params.id, req.body.reason));

// ----- Sinh viên -----
export const accept = async (req, res) => ok(res, 200, 'Chúc mừng bạn đã nhận việc!', await offerService.accept(req.user.id, req.params.id, req.body?.note));
export const decline = async (req, res) => ok(res, 200, 'Đã từ chối đề nghị', await offerService.decline(req.user.id, req.params.id, req.body?.note));
