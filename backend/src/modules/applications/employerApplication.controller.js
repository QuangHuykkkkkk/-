import { ok } from '../../utils/http.js';
import * as service from './employerApplication.service.js';

const replayMessage = (result, message) => (result?.replayed ? { message: 'Thao tác đã được thực hiện trước đó' } : { message });

export const listForJob = async (req, res) => ok(res, await service.listForJob(req.user, req.params.id, req.query));

export const detail = async (req, res) => ok(res, await service.detail(req.user, req.params.id, req.query));

export const markSeen = async (req, res) => {
  await service.markSeen(req.user, req.params.id);
  res.status(204).end();
};

export const transition = async (req, res) => {
  const result = await service.transition(req.user, req.params.id, req.body ?? {}, req.get('Idempotency-Key'));
  ok(res, result, replayMessage(result, req.body?.to === 'rejected' ? 'Đã từ chối ứng viên' : 'Đã chuyển sang Đang xem xét'));
};

export const bulkTransition = async (req, res) => {
  const result = await service.bulkTransition(req.user, req.body ?? {}, req.get('Idempotency-Key'));
  ok(res, result, { message: result.message });
};

export const saveNote = async (req, res) => ok(res, await service.saveNote(req.user, req.params.id, req.body ?? {}), { message: 'Đã lưu ghi chú' });
