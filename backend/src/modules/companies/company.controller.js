import * as companyService from './company.service.js';

const ok = (res, message, data) => res.json({ success: true, message, data });

export const list = async (req, res) => ok(res, 'Danh sách doanh nghiệp', await companyService.listCompanies(req.query));

export const get = async (req, res) => ok(res, 'Thông tin doanh nghiệp', await companyService.getCompany(req.params.id));
