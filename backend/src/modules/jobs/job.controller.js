import { ok } from '../../utils/http.js';
import * as service from './job.service.js';

export const search = async (req, res) => ok(res, await service.search(req.query));

export const countWithout = async (req, res) => ok(res, await service.countWithout(req.query));

export const detail = async (req, res) => ok(res, await service.detail(req.params.id));

export const similar = async (req, res) => ok(res, await service.similar(req.params.id, req.query));

export const employerPage = async (req, res) => ok(res, await service.employerPage(req.params.slug));

export const employerJobs = async (req, res) => ok(res, await service.employerJobs(req.params.slug, req.query));

export const home = async (req, res) => ok(res, await service.home());
