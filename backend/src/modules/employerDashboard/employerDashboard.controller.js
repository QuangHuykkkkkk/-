import * as employerDashboardService from './employerDashboard.service.js';

const ok = (res, data) => res.status(200).json({ success: true, message: 'Lấy số liệu thành công', data });

export const pending = async (req, res) => ok(res, await employerDashboardService.pending(req.user.id));
export const overview = async (req, res) => ok(res, await employerDashboardService.overview(req.user.id));
export const stats = async (req, res) => ok(res, await employerDashboardService.stats(req.user.id, req.query));
