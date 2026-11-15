import * as notificationService from './notification.service.js';

const ok = (res, data) => res.status(200).json({ success: true, message: 'Thành công', data });

export const list = async (req, res) => ok(res, await notificationService.list(req.user.id, req.query));
export const unreadCount = async (req, res) => ok(res, await notificationService.unreadCount(req.user.id));
export const markRead = async (req, res) => ok(res, await notificationService.markRead(req.user.id, req.params.id));
export const markAllRead = async (req, res) => ok(res, await notificationService.markAllRead(req.user.id));
