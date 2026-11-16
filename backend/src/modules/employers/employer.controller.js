import { ok } from '../../utils/http.js';
import * as employerService from './employer.service.js';

export const getProfile = async (req, res) => ok(res, await employerService.getProfile(req.user.id));

export const updateProfile = async (req, res) =>
  ok(res, await employerService.updateProfile(req.user.id, req.body ?? {}), { message: 'Đã lưu thay đổi' });

export const getOverview = async (req, res) => ok(res, await employerService.getOverview(req.user.id));

export const getVerification = async (req, res) => ok(res, await employerService.getVerification(req.user.id));

export const saveDraft = async (req, res) =>
  ok(res, await employerService.saveDraft(req.user.id, req.body ?? {}), { message: 'Đã lưu nháp' });

export const submitVerification = async (req, res) =>
  ok(res, await employerService.submitVerification(req.user.id, req.body ?? {}), { message: 'Đã gửi xác minh' });
