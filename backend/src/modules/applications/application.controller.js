import { ok } from '../../utils/http.js';
import * as applicationService from './application.service.js';
import * as studentApplicationService from './studentApplication.service.js';

// ---------------- Ứng tuyển ----------------

export const eligibility = async (req, res) => ok(res, await applicationService.getEligibility(req.user, req.params.id));

export const preview = async (req, res) => ok(res, await applicationService.getPreview(req.user, req.params.id));

export const apply = async (req, res) => {
  const result = await applicationService.apply(req.user, req.body ?? {}, req.get('Idempotency-Key'));
  ok(res, result, result.replayed ? { message: 'Đơn đã được gửi trước đó' } : { status: 201, message: 'Đã gửi đơn ứng tuyển' });
};

// ---------------- Đơn của sinh viên ----------------

export const list = async (req, res) => ok(res, await studentApplicationService.list(req.user, req.query));

export const detail = async (req, res) => ok(res, await studentApplicationService.detail(req.user, req.params.id));

export const markSeen = async (req, res) => {
  await studentApplicationService.markSeen(req.user, req.params.id);
  res.status(204).end();
};

export const withdraw = async (req, res) =>
  ok(res, await studentApplicationService.withdraw(req.user, req.params.id, req.body ?? {}), { message: 'Đã rút đơn' });
