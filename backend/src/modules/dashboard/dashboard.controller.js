import { ok } from '../../utils/http.js';
import * as service from './dashboard.service.js';

export const student = async (req, res) => ok(res, await service.studentDashboard(req.user));

export const employer = async (req, res) => ok(res, await service.employerDashboard(req.user, req.query));
