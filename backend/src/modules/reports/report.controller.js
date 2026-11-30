import { ok } from '../../utils/http.js';
import * as adminService from './adminReport.service.js';
import * as service from './report.service.js';

const keyOf = (req) => req.get('Idempotency-Key');

export const config = (req, res) => ok(res, service.getConfig());

export const create = async (req, res) =>
  ok(res, await service.create(req.user, req.body, keyOf(req)), {
    status: 201,
    message: 'Đã gửi báo cáo. Chúng tôi sẽ xem xét và thông báo kết quả cho bạn.',
  });

export const listMine = async (req, res) => ok(res, await service.listMine(req.user, req.query));

export const adminList = async (req, res) => ok(res, await adminService.list(req.user, req.query));
export const adminDetail = async (req, res) => ok(res, await adminService.detail(req.user, req.params.id));
export const assign = async (req, res) => ok(res, await adminService.assign(req.user, req.params.id), { message: 'Đã nhận xử lý báo cáo' });
export const addAction = async (req, res) => ok(res, await adminService.addAction(req.user, req.params.id, req.body), { message: 'Đã thêm ghi chú' });
export const resolve = async (req, res) =>
  ok(res, await adminService.resolve(req.user, req.params.id, req.body, keyOf(req)), { message: 'Đã kết luận báo cáo' });
