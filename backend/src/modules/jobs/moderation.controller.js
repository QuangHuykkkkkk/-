import { ok } from '../../utils/http.js';
import * as service from './moderation.service.js';

export const list = async (req, res) => ok(res, await service.list(req.query));

export const detail = async (req, res) => ok(res, await service.detail(req.params.id));

export const decide = async (req, res) =>
  ok(res, await service.decide(req.params.id, req.body ?? {}, req.user), { message: 'Đã lưu quyết định' });
