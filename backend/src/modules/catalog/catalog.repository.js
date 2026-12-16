import prisma from '../../config/prisma.js';

/**
 * Truy vấn danh mục dùng chung cho mọi loại (model Prisma truyền theo tên delegate).
 */

export const delegate = (model) => prisma[model];

export const findAll = (model, where = {}) => prisma[model].findMany({ where });

export const findById = (model, id) => prisma[model].findUnique({ where: { id } });

export const findByCode = (model, code) => prisma[model].findUnique({ where: { code } });

export const create = (model, data) => prisma[model].create({ data });

/** Cập nhật có kiểm tra version (khoá lạc quan). Trả về số bản ghi đã cập nhật (0 = xung đột). */
export const updateWithVersion = async (model, id, version, data) => {
  const result = await prisma[model].updateMany({
    where: { id, version },
    data: { ...data, version: { increment: 1 } },
  });
  return result.count;
};

/** Số tin / sinh viên / hồ sơ đang tham chiếu từng mục — dùng cho cột "Số tin đang dùng" và hộp xác nhận khi tắt */
export const usageCounts = async (type) => {
  const toMap = (rows, key) => new Map(rows.filter((r) => r[key] !== null).map((r) => [r[key], r._count._all]));

  switch (type) {
    case 'industries': {
      const rows = await prisma.jobPost.groupBy({ by: ['industryId'], _count: { _all: true } });
      return { jobCount: toMap(rows, 'industryId') };
    }
    case 'skills': {
      const [jobs, students] = await Promise.all([
        prisma.jobPostSkill.groupBy({ by: ['skillId'], _count: { _all: true } }),
        prisma.studentSkill.groupBy({ by: ['skillId'], _count: { _all: true } }),
      ]);
      return { jobCount: toMap(jobs, 'skillId'), studentCount: toMap(students, 'skillId') };
    }
    case 'job-types': {
      const rows = await prisma.jobPostJobType.groupBy({ by: ['jobTypeId'], _count: { _all: true } });
      return { jobCount: toMap(rows, 'jobTypeId') };
    }
    case 'locations': {
      const [wards, provinces, employers] = await Promise.all([
        prisma.jobPost.groupBy({ by: ['locationId'], _count: { _all: true } }),
        prisma.jobPost.groupBy({ by: ['provinceId'], _count: { _all: true } }),
        prisma.employerProfile.groupBy({ by: ['locationId'], _count: { _all: true } }),
      ]);
      const usage = new Map();
      const add = (map) => map.forEach((n, id) => usage.set(id, (usage.get(id) ?? 0) + n));
      add(toMap(wards, 'locationId'));
      add(toMap(provinces, 'provinceId'));
      add(toMap(employers, 'locationId'));
      return { usageCount: usage };
    }
    case 'report-reasons': {
      const rows = await prisma.report.groupBy({ by: ['reasonId'], _count: { _all: true } });
      return { usageCount: toMap(rows, 'reasonId') };
    }
    default:
      // Loại giấy tờ, lý do báo cáo: Đợt 1 chưa có dữ liệu tham chiếu
      return {};
  }
};

/** Số mục con theo parentId (ngành nghề, khu vực) */
export const childCounts = async (model) => {
  const rows = await prisma[model].groupBy({ by: ['parentId'], _count: { _all: true }, where: { parentId: { not: null } } });
  return new Map(rows.map((r) => [r.parentId, r._count._all]));
};

/** Toàn bộ mã khu vực (cho nhập CSV) */
export const allLocationCodes = () => prisma.location.findMany({ select: { id: true, code: true, level: true } });

export const createManyLocations = (rows) => prisma.location.createMany({ data: rows });
