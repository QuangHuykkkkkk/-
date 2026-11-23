import { ok } from '../../utils/http.js';
import * as service from './notification.service.js';

export const list = async (req, res) => ok(res, await service.list(req.user, req.query));

export const unreadCount = async (req, res) => ok(res, await service.unreadCount(req.user, req.query));

export const markOne = async (req, res) => ok(res, await service.markOne(req.user, req.params.id));

export const markAll = async (req, res) => ok(res, await service.markAll(req.user), { message: 'Đã đánh dấu tất cả đã đọc' });

export const markMany = async (req, res) => ok(res, await service.markMany(req.user, req.body ?? {}));

export const getPreferences = async (req, res) => ok(res, await service.getPreferences(req.user));

export const updatePreferences = async (req, res) =>
  ok(res, await service.updatePreferences(req.user, req.body), { message: 'Đã lưu cài đặt thông báo' });

export const listEmailTemplates = async (req, res) => ok(res, service.listEmailTemplates());

export const previewEmail = async (req, res) => {
  res.set('Content-Type', 'text/html; charset=utf-8').send(service.renderEmailPreview(req.params.name));
};
