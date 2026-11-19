import { ok, toBool } from '../../utils/http.js';
import { searchSchools } from '../students/student.service.js';
import * as catalogService from './catalog.service.js';

export const adminList = async (req, res) => ok(res, await catalogService.adminList(req.params.type, req.query));

export const checkName = async (req, res) => ok(res, await catalogService.checkName(req.params.type, req.query));

export const create = async (req, res) =>
  ok(res, await catalogService.create(req.params.type, req.body ?? {}), { status: 201, message: 'Đã thêm' });

export const update = async (req, res) =>
  ok(res, await catalogService.update(req.params.type, req.params.id, req.body ?? {}), { message: 'Đã lưu' });

export const importLocations = async (req, res) =>
  ok(res, await catalogService.importLocations({ file: req.file, dryRun: toBool(req.query.dryRun ?? req.body?.dryRun) }));

export const publicList = async (req, res) => ok(res, await catalogService.publicList(req.params.type, req.query));

/** GET /catalog/schools?q= → [{ name }] (Đợt 2) */
export const schools = async (req, res) => ok(res, searchSchools(req.query));
