import { ok } from '../../utils/http.js';
import * as service from './offer.service.js';

const done = (result, message, status = 200) =>
  result?.replayed ? { message: 'Thao tác đã được thực hiện trước đó' } : { message, status };

// ---------------- NTD ----------------

export const draft = async (req, res) => ok(res, await service.draft(req.user, req.params.id));

export const preview = async (req, res) => ok(res, await service.preview(req.user, req.params.id, req.body ?? {}));

export const create = async (req, res) => {
  const result = await service.create(req.user, req.params.id, req.body ?? {}, req.get('Idempotency-Key'));
  ok(res, result, done(result, 'Đã gửi đề nghị nhận việc', 201));
};

export const versions = async (req, res) => ok(res, await service.versions(req.user, req.params.id));

export const list = async (req, res) => ok(res, await service.list(req.user, req.query));

export const employerDetail = async (req, res) => ok(res, await service.employerDetail(req.user, req.params.id));

export const revoke = async (req, res) => {
  const result = await service.revoke(req.user, req.params.id, req.body ?? {}, req.get('Idempotency-Key'));
  ok(res, result, done(result, 'Đã thu hồi đề nghị'));
};

// ---------------- Sinh viên ----------------

export const studentDetail = async (req, res) => ok(res, await service.studentDetail(req.user, req.params.id));

export const accept = async (req, res) => {
  const result = await service.accept(req.user, req.params.id, req.body ?? {}, req.get('Idempotency-Key'));
  ok(res, result, done(result, 'Chúc mừng! Bạn đã được tuyển'));
};

export const decline = async (req, res) => {
  const result = await service.decline(req.user, req.params.id, req.body ?? {}, req.get('Idempotency-Key'));
  ok(res, result, done(result, 'Đã từ chối đề nghị'));
};
