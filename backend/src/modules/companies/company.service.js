import ApiError from '../../utils/ApiError.js';
import { parsePage, searchText } from '../../utils/pagination.js';
import * as companyRepository from './company.repository.js';

/**
 * Trang doanh nghiệp công khai (ai cũng xem được).
 * Không trả email / số điện thoại liên hệ — sinh viên liên hệ qua ứng tuyển trên nền tảng (tránh lừa đảo ngoài hệ thống).
 */

const provinceOf = (location) => {
  if (!location) return null;
  return location.level === 'PROVINCE' ? location.name : (location.parent?.name ?? location.name);
};

const toCard = (c) => ({
  id: c.id,
  name: c.companyName,
  type: c.employerType.toLowerCase(),
  size: c.companySize,
  logoUrl: c.logoUrl,
  industry: c.industry,
  province: provinceOf(c.location),
  verifiedAt: c.verifiedAt,
  openJobs: c._count.jobPosts,
});

/** GET /companies?q=&industryId=&locationId=&hiring=1&page= */
export const listCompanies = async (query) => {
  const paging = parsePage(query, { defaultSize: 12, maxSize: 48 });
  const { items, total } = await companyRepository.listCompanies(
    {
      q: searchText(query.q),
      industryId: Number(query.industryId) || null,
      locationId: Number(query.locationId) || null,
      hiringOnly: query.hiring === '1' || query.hiring === 'true',
    },
    paging,
  );
  return { items: items.map(toCard), total, page: paging.page, pageSize: paging.pageSize };
};

/** GET /companies/:id */
export const getCompany = async (rawId) => {
  const id = Number(String(rawId).split('-').pop());
  const company = Number.isInteger(id) && id > 0 ? await companyRepository.findCompany(id) : null;
  if (!company) throw new ApiError(404, 'COMPANY_NOT_FOUND', 'Doanh nghiệp không tồn tại hoặc chưa được xác minh');
  return {
    ...toCard(company),
    website: company.website,
    description: company.description,
    address: company.address,
    memberSince: company.createdAt,
    stats: await companyRepository.companyStats(company.id),
  };
};
