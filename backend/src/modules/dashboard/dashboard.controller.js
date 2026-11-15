import * as dashboardService from './dashboard.service.js';

const ok = (res, data) => res.status(200).json({ success: true, message: 'Lấy số liệu thành công', data });

export const pending = async (req, res) => ok(res, await dashboardService.pending());
export const overview = async (req, res) => ok(res, await dashboardService.overview());
export const timeseries = async (req, res) => ok(res, await dashboardService.timeseries(req.query));
export const breakdown = async (req, res) => ok(res, await dashboardService.breakdown());
