import prisma from '../../config/prisma.js';

/**
 * Truy vấn danh mục kèm số lượt đang được dùng (để biết có xoá được không).
 */

const CONFIG = {
  industries: {
    model: 'industry',
    usage: { employerProfiles: true, jobPosts: true },
    where: {},
  },
  skills: {
    model: 'skill',
    usage: { students: true, jobPosts: true },
    where: {},
  },
  locations: {
    model: 'location',
    usage: { employerProfiles: true, jobPosts: true, studentPreferredAreas: true, verificationRequests: true, children: true },
    where: { level: 'PROVINCE' },
  },
};

const usageOf = (row) => Object.values(row._count ?? {}).reduce((a, b) => a + b, 0);
const toItem = (row) => {
  const { _count: count, ...rest } = row;
  return { ...rest, usage: usageOf(row), usageDetail: count };
};

export const list = async (type, q) => {
  const { model, usage, where } = CONFIG[type];
  const rows = await prisma[model].findMany({
    where: { ...where, ...(q && { name: { contains: q } }) },
    include: { _count: { select: usage } },
    orderBy: { name: 'asc' },
  });
  return rows.map(toItem);
};

export const findById = async (type, id) => {
  const { model, usage, where } = CONFIG[type];
  const row = await prisma[model].findFirst({ where: { id, ...where }, include: { _count: { select: usage } } });
  return row && toItem(row);
};

export const findByName = (type, name) => prisma[CONFIG[type].model].findFirst({ where: { name, ...CONFIG[type].where } });

export const create = (type, data) => prisma[CONFIG[type].model].create({ data });
export const update = (type, id, data) => prisma[CONFIG[type].model].update({ where: { id }, data });
export const remove = (type, id) => prisma[CONFIG[type].model].delete({ where: { id } });
