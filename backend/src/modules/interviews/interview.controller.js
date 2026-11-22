import { ok } from '../../utils/http.js';
import * as service from './interview.service.js';

// ---------------- NTD ----------------

export const draft = async (req, res) => ok(res, await service.draft(req.user, req.params.id));

export const suggestions = async (req, res) => ok(res, await service.suggestions(req.user, req.params.id, req.query));

export const check = async (req, res) => ok(res, await service.check(req.user, req.params.id, req.query));

export const create = async (req, res) =>
  ok(res, await service.create(req.user, req.body ?? {}), { status: 201, message: 'Đã gửi lời mời phỏng vấn' });

export const list = async (req, res) => ok(res, await service.list(req.user, req.query));

export const detail = async (req, res) => ok(res, await service.detail(req.user, req.params.id));

export const update = async (req, res) =>
  ok(res, await service.update(req.user, req.params.id, req.body ?? {}), { message: 'Đã cập nhật lịch, ứng viên sẽ được thông báo' });

export const cancel = async (req, res) =>
  ok(res, await service.cancel(req.user, req.params.id, req.body ?? {}, req.get('Idempotency-Key')), { message: 'Đã huỷ lịch phỏng vấn' });

export const respondReschedule = async (req, res) =>
  ok(res, await service.respondReschedule(req.user, req.params.id, req.params.requestId, req.body ?? {}), { message: 'Đã phản hồi yêu cầu đổi giờ' });

export const recordResult = async (req, res) =>
  ok(res, await service.recordResult(req.user, req.params.id, req.body ?? {}), { message: 'Đã lưu kết quả phỏng vấn' });

// ---------------- Sinh viên ----------------

export const studentList = async (req, res) => ok(res, await service.studentList(req.user, req.query));

export const confirm = async (req, res) => ok(res, await service.confirm(req.user, req.params.id), { message: 'Đã xác nhận tham gia' });

export const requestReschedule = async (req, res) =>
  ok(res, await service.requestReschedule(req.user, req.params.id, req.body ?? {}), { status: 201, message: 'Đã gửi đề xuất đổi giờ' });

export const studentSuggestions = async (req, res) => ok(res, await service.studentSuggestions(req.user, req.params.id));
