import { ok } from '../../utils/http.js';
import * as verificationService from './verification.service.js';

export const list = async (req, res) => ok(res, await verificationService.list(req.query));

export const detail = async (req, res) => ok(res, await verificationService.detail(req.params.id));

export const decide = async (req, res) =>
  ok(res, await verificationService.decide(req.params.id, req.body ?? {}, req.user), { message: 'Đã lưu quyết định' });
