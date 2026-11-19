import { annotateJobCards } from '../../services/studentJobFlags.js';
import { ok } from '../../utils/http.js';
import * as service from './job.service.js';

/**
 * Sinh viên đã đăng nhập (optionalAuthenticate): thẻ tin có thêm applied / saved,
 * kết quả danh sách có appliedJobIds / savedJobIds (Đợt 2).
 */

export const search = async (req, res) => ok(res, await annotateJobCards(req.user, await service.search(req.query), ['items']));

export const countWithout = async (req, res) => ok(res, await service.countWithout(req.query));

export const detail = async (req, res) => ok(res, await service.detail(req.params.id));

export const similar = async (req, res) => ok(res, await annotateJobCards(req.user, await service.similar(req.params.id, req.query)));

export const employerPage = async (req, res) => ok(res, await service.employerPage(req.params.slug));

export const employerJobs = async (req, res) =>
  ok(res, await annotateJobCards(req.user, await service.employerJobs(req.params.slug, req.query), ['items']));

export const home = async (req, res) => ok(res, await annotateJobCards(req.user, await service.home(), ['featured', 'latest']));
