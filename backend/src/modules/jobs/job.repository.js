import prisma from '../../config/prisma.js';

/**
 * Truy vấn CSDL cho tin tuyển dụng (nhà tuyển dụng, công khai, admin).
 */

export const ACTIVE_STATUSES = ['PENDING', 'PUBLISHED', 'PAUSED'];

/** Quan hệ cần để dựng dữ liệu trả về */
const fullInclude = {
  industry: { select: { id: true, name: true } },
  location: { select: { id: true, name: true } },
  schedules: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
  skills: { include: { skill: { select: { id: true, name: true } } } },
  employerProfile: {
    select: {
      id: true,
      userId: true,
      companyName: true,
      employerType: true,
      website: true,
      description: true,
      companySize: true,
      address: true,
      verificationStatus: true,
      verifiedAt: true,
      user: { select: { email: true } },
    },
  },
  reviewedBy: { select: { id: true, email: true, fullName: true } },
  _count: { select: { applications: true } },
};

const listInclude = {
  industry: { select: { id: true, name: true } },
  location: { select: { id: true, name: true } },
  schedules: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
  employerProfile: { select: { id: true, companyName: true, verificationStatus: true, verifiedAt: true } },
  _count: { select: { applications: true } },
};

// ----- Danh mục -----

export const findProvinces = () =>
  prisma.location.findMany({ where: { level: 'PROVINCE' }, select: { id: true, name: true }, orderBy: { name: 'asc' } });

export const findIndustries = () =>
  prisma.industry.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } });

export const findSkills = () => prisma.skill.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } });

export const countIndustry = (id) => prisma.industry.count({ where: { id, isActive: true } });
export const countProvince = (id) => prisma.location.count({ where: { id } });
export const countSkills = (ids) => prisma.skill.count({ where: { id: { in: ids } } });

// ----- Hết hạn -----

/** Đóng các tin đã quá hạn nộp hồ sơ */
export const closeExpired = () =>
  prisma.jobPost.updateMany({
    where: { status: { in: ['PUBLISHED', 'PAUSED'] }, deadline: { lt: new Date() } },
    data: { status: 'CLOSED', closedAt: new Date() },
  });

// ----- Nhà tuyển dụng -----

export const findEmployerProfile = (userId) => prisma.employerProfile.findUnique({ where: { userId } });

export const listByEmployer = (employerProfileId, status) =>
  prisma.jobPost.findMany({
    where: { employerProfileId, ...(status && { status }) },
    include: listInclude,
    orderBy: { updatedAt: 'desc' },
  });

export const countByStatus = async (employerProfileId) => {
  const rows = await prisma.jobPost.groupBy({ by: ['status'], where: { employerProfileId }, _count: { _all: true } });
  return Object.fromEntries(rows.map((row) => [row.status, row._count._all]));
};

export const countActive = (employerProfileId) =>
  prisma.jobPost.count({ where: { employerProfileId, status: { in: ACTIVE_STATUSES } } });

export const countSubmittedSince = (employerProfileId, since) =>
  prisma.jobPost.count({ where: { employerProfileId, submittedAt: { gte: since } } });

export const findById = (id) => prisma.jobPost.findUnique({ where: { id }, include: fullInclude });

/** Ghi tin + thay toàn bộ ca làm và kỹ năng (trong một transaction) */
const writeRelations = async (tx, id, { schedules, skills }) => {
  await tx.jobPostSchedule.deleteMany({ where: { jobPostId: id } });
  await tx.jobPostSkill.deleteMany({ where: { jobPostId: id } });
  if (schedules.length) {
    await tx.jobPostSchedule.createMany({
      data: schedules.map((s) => ({ jobPostId: id, dayOfWeek: s.dayOfWeek, startTime: s.startTime, endTime: s.endTime })),
    });
  }
  if (skills.length) {
    await tx.jobPostSkill.createMany({ data: skills.map((s) => ({ jobPostId: id, skillId: s.skillId, isRequired: s.isRequired })) });
  }
};

export const createJob = ({ employerProfileId, fields, schedules, skills }) =>
  prisma.$transaction(async (tx) => {
    const job = await tx.jobPost.create({ data: { employerProfileId, ...fields } });
    await writeRelations(tx, job.id, { schedules, skills });
    return job.id;
  });

export const updateJob = (id, { fields, schedules, skills }) =>
  prisma.$transaction(async (tx) => {
    await tx.jobPost.update({ where: { id }, data: fields });
    if (schedules && skills) await writeRelations(tx, id, { schedules, skills });
    return id;
  });

/** Đổi trạng thái chỉ khi tin đang ở một trong các trạng thái cho phép (tránh hai thao tác chồng nhau) */
export const transition = async (id, fromStatuses, data) => {
  const { count } = await prisma.jobPost.updateMany({ where: { id, status: { in: fromStatuses } }, data });
  return count > 0;
};

export const deleteJob = (id) => prisma.jobPost.delete({ where: { id } });

export const notifyAdmins = async ({ title, content, link }) => {
  const admins = await prisma.user.findMany({ where: { role: { code: 'ADMIN' }, status: 'ACTIVE' }, select: { id: true } });
  if (admins.length) {
    await prisma.notification.createMany({
      data: admins.map((a) => ({ userId: a.id, type: 'JOB_POST_REVIEWED', title, content, link })),
    });
  }
};

export const notifyUser = (userId, { title, content, link }) =>
  prisma.notification.create({ data: { userId, type: 'JOB_POST_REVIEWED', title, content, link } });

// ----- Công khai -----

/** Chỉ tin đang tuyển của nhà tuyển dụng ĐÃ XÁC MINH, còn hạn */
const publicWhere = (filters) => {
  const where = {
    status: 'PUBLISHED',
    deadline: { gte: new Date() },
    employerProfile: { verificationStatus: 'VERIFIED', user: { status: 'ACTIVE' } },
  };
  if (filters.q) where.title = { contains: filters.q };
  if (filters.locationId) where.locationId = filters.locationId;
  if (filters.industryId) where.industryId = filters.industryId;
  if (filters.employerId) where.employerProfileId = filters.employerId;
  if (filters.salaryType) where.salaryType = filters.salaryType;
  if (filters.workArrangement) where.workArrangement = filters.workArrangement;
  if (filters.days?.length) {
    where.OR = [{ isScheduleFlexible: true }, { schedules: { some: { dayOfWeek: { in: filters.days } } } }];
  }
  return where;
};

const SORTS = {
  newest: [{ publishedAt: 'desc' }],
  deadline: [{ deadline: 'asc' }],
  salary: [{ salaryMax: { sort: 'desc', nulls: 'last' } }, { salaryMin: { sort: 'desc', nulls: 'last' } }],
};

export const listPublic = async (filters, { skip, take }) => {
  const where = publicWhere(filters);
  const [items, total] = await prisma.$transaction([
    prisma.jobPost.findMany({ where, include: listInclude, orderBy: SORTS[filters.sort] ?? SORTS.newest, skip, take }),
    prisma.jobPost.count({ where }),
  ]);
  return { items, total };
};

export const findPublicById = (id) =>
  prisma.jobPost.findFirst({
    where: {
      id,
      status: { in: ['PUBLISHED', 'PAUSED', 'CLOSED'] },
      employerProfile: { verificationStatus: 'VERIFIED', user: { status: 'ACTIVE' } },
    },
    include: fullInclude,
  });

export const incrementView = (id) => prisma.jobPost.update({ where: { id }, data: { viewCount: { increment: 1 } } });

// ----- Quản trị viên -----

export const listForAdmin = async ({ status, q }, { skip, take }) => {
  const where = {
    ...(status ? { status } : { status: { not: 'DRAFT' } }),
    ...(q && { OR: [{ title: { contains: q } }, { employerProfile: { companyName: { contains: q } } }] }),
  };
  const [items, total] = await prisma.$transaction([
    prisma.jobPost.findMany({
      where,
      include: listInclude,
      // Chờ duyệt: cũ nhất trước; còn lại: mới cập nhật trước
      orderBy: status === 'PENDING' ? { submittedAt: 'asc' } : { updatedAt: 'desc' },
      skip,
      take,
    }),
    prisma.jobPost.count({ where }),
  ]);
  return { items, total };
};
