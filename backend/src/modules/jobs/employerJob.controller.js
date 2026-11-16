import { ok } from '../../utils/http.js';
import * as service from './employerJob.service.js';

export const list = async (req, res) => ok(res, await service.list(req.user.id, req.query));

export const get = async (req, res) => ok(res, await service.get(req.user.id, req.params.id));

export const create = async (req, res) =>
  ok(res, await service.create(req.user.id, req.body ?? {}), { status: 201, message: 'Đã tạo tin nháp' });

export const update = async (req, res) =>
  ok(res, await service.update(req.user.id, req.params.id, req.body ?? {}), { message: 'Đã lưu' });

export const quickUpdate = async (req, res) =>
  ok(res, await service.quickUpdate(req.user.id, req.params.id, req.body ?? {}), { message: 'Đã lưu' });

export const submit = async (req, res) => ok(res, await service.submit(req.user.id, req.params.id), { message: 'Đã gửi duyệt' });

export const withdrawRevision = async (req, res) =>
  ok(res, await service.withdrawRevision(req.user.id, req.params.id), { message: 'Đã rút bản chờ duyệt' });

export const changeStatus = async (req, res) =>
  ok(res, await service.changeStatus(req.user.id, req.params.id, req.body ?? {}), { message: 'Đã cập nhật trạng thái' });

export const duplicate = async (req, res) =>
  ok(res, await service.duplicate(req.user.id, req.params.id), { status: 201, message: 'Đã nhân bản thành tin nháp' });

export const remove = async (req, res) => {
  await service.remove(req.user.id, req.params.id);
  res.status(204).end();
};
