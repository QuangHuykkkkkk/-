import prisma from '../../config/prisma.js';

/**
 * Truy vấn trang doanh nghiệp công khai — CHỈ nhà tuyển dụng đã xác minh, tài khoản đang hoạt động.
 */

const PUBLIC_WHERE = { verificationStatus: 'VERIFIED', user: { status: 'ACTIVE' } };

/** Tin đang tuyển: đã đăng, còn hạn */
const openJobsWhere = () => ({ status: 'PUBLISHED', deadline: { gte: new Date() } });

const baseSelect = () => ({
  id: true,
  companyName: true,
  employerType: true,
  companySize: true,
  logoUrl: true,
  verifiedAt: true,
  industry: { select: { id: true, name: true } },
  location: { select: { id: true, name: true, level: true, parent: { select: { name: true } } } },
  _count: { select: { jobPosts: { where: openJobsWhere() } } },
});

export const listCompanies = async ({ q, industryId, locationId, hiringOnly }, { skip, take }) => {
  const where = { ...PUBLIC_WHERE };
  if (q) where.companyName = { contains: q };
  if (industryId) where.industryId = industryId;
  if (locationId) where.OR = [{ locationId }, { location: { parentId: locationId } }];
  if (hiringOnly) where.jobPosts = { some: openJobsWhere() };

  const [items, total] = await prisma.$transaction([
    prisma.employerProfile.findMany({ where, select: baseSelect(), orderBy: [{ verifiedAt: 'desc' }], skip, take }),
    prisma.employerProfile.count({ where }),
  ]);
  return { items, total };
};

export const findCompany = (id) =>
  prisma.employerProfile.findFirst({
    where: { id, ...PUBLIC_WHERE },
    select: { ...baseSelect(), website: true, description: true, address: true, createdAt: true },
  });

/** Số liệu uy tín: tổng tin đã đăng, số người đã nhận việc */
export const companyStats = async (employerProfileId) => {
  const [postedJobs, hired] = await prisma.$transaction([
    prisma.jobPost.count({ where: { employerProfileId, publishedAt: { not: null } } }),
    prisma.application.count({ where: { status: 'HIRED', jobPost: { employerProfileId } } }),
  ]);
  return { postedJobs, hired };
};
