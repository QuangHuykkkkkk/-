import prisma from '../../config/prisma.js';

/**
 * Truy vấn hồ sơ ứng tuyển (dùng chung cho ứng tuyển, phỏng vấn, đề nghị nhận việc).
 */

export const ACTIVE_STATUSES = ['SUBMITTED', 'REVIEWING', 'SHORTLISTED', 'INTERVIEWING', 'OFFERED'];

const jobSelect = {
  id: true,
  title: true,
  status: true,
  deadline: true,
  vacancies: true,
  salaryType: true,
  salaryMin: true,
  salaryMax: true,
  isScheduleFlexible: true,
  employerProfileId: true,
  schedules: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
  skills: { include: { skill: { select: { id: true, name: true } } } },
  location: { select: { name: true } },
  employerProfile: { select: { id: true, userId: true, companyName: true, verificationStatus: true } },
};

export const fullInclude = {
  jobPost: { select: jobSelect },
  studentProfile: {
    include: {
      user: { select: { id: true, email: true, fullName: true, phone: true, status: true } },
      skills: { include: { skill: { select: { id: true, name: true } } } },
      availabilities: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
      preferredAreas: { include: { location: { select: { name: true } } } },
    },
  },
  histories: {
    orderBy: { createdAt: 'asc' },
    include: { changedBy: { select: { id: true, fullName: true, email: true, role: { select: { code: true } } } } },
  },
  interviews: { orderBy: { scheduledAt: 'desc' }, include: { rescheduleRequests: { orderBy: { createdAt: 'desc' } } } },
  offers: { orderBy: { createdAt: 'desc' } },
};

const listInclude = {
  jobPost: { select: { id: true, title: true, status: true, employerProfile: { select: { companyName: true, userId: true } } } },
  studentProfile: { include: { user: { select: { id: true, email: true, fullName: true, phone: true } } } },
  interviews: { orderBy: { scheduledAt: 'desc' }, take: 1 },
  offers: { orderBy: { createdAt: 'desc' }, take: 1 },
};

// ----- Hết hạn -----

/** Đề nghị quá hạn chưa trả lời → EXPIRED (hồ sơ quay về danh sách ngắn để NTD quyết định tiếp) */
export const expireOffers = async () => {
  const expired = await prisma.jobOffer.findMany({ where: { status: 'PENDING', expiresAt: { lt: new Date() } }, select: { id: true, applicationId: true } });
  if (!expired.length) return;
  await prisma.$transaction([
    prisma.jobOffer.updateMany({ where: { id: { in: expired.map((o) => o.id) } }, data: { status: 'EXPIRED' } }),
    prisma.application.updateMany({ where: { id: { in: expired.map((o) => o.applicationId) }, status: 'OFFERED' }, data: { status: 'SHORTLISTED' } }),
  ]);
};

// ----- Sinh viên -----

export const findStudentProfile = (userId) =>
  prisma.studentProfile.findUnique({ where: { userId }, include: { user: { select: { id: true, fullName: true, phone: true, status: true } } } });

export const findJobForApply = (id) =>
  prisma.jobPost.findUnique({
    where: { id },
    select: { id: true, title: true, status: true, deadline: true, employerProfile: { select: { userId: true, verificationStatus: true, user: { select: { status: true } } } } },
  });

export const findApplication = (jobPostId, studentProfileId) =>
  prisma.application.findUnique({ where: { jobPostId_studentProfileId: { jobPostId, studentProfileId } } });

export const countAppliedSince = (studentProfileId, since) =>
  prisma.application.count({ where: { studentProfileId, appliedAt: { gte: since } } });

/** Ứng tuyển (hoặc ứng tuyển lại sau khi đã rút) + cập nhật thông tin liên hệ / học tập của sinh viên */
export const apply = ({ existingId, jobPostId, profile, userData, profileData, coverLetter }) =>
  prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: profile.userId }, data: userData });
    await tx.studentProfile.update({ where: { id: profile.id }, data: profileData });
    const application = existingId
      ? await tx.application.update({ where: { id: existingId }, data: { status: 'SUBMITTED', coverLetter, appliedAt: new Date() } })
      : await tx.application.create({ data: { jobPostId, studentProfileId: profile.id, coverLetter } });
    await tx.applicationHistory.create({
      data: { applicationId: application.id, fromStatus: existingId ? 'WITHDRAWN' : null, toStatus: 'SUBMITTED', changedById: profile.userId },
    });
    return application.id;
  });

export const listForStudent = (studentProfileId) =>
  prisma.application.findMany({
    where: { studentProfileId },
    include: {
      jobPost: {
        select: {
          id: true,
          title: true,
          status: true,
          deadline: true,
          salaryType: true,
          salaryMin: true,
          salaryMax: true,
          location: { select: { name: true } },
          employerProfile: { select: { companyName: true } },
        },
      },
      interviews: { orderBy: { scheduledAt: 'desc' }, include: { rescheduleRequests: { orderBy: { createdAt: 'desc' }, take: 1 } } },
      offers: { orderBy: { createdAt: 'desc' } },
    },
    orderBy: { updatedAt: 'desc' },
  });

// ----- Nhà tuyển dụng -----

export const findEmployerProfile = (userId) => prisma.employerProfile.findUnique({ where: { userId } });

export const listForEmployer = async (employerProfileId, { status, jobPostId, q }, { skip, take }) => {
  const where = {
    jobPost: { employerProfileId, ...(jobPostId && { id: jobPostId }) },
    ...(status && { status }),
    ...(q && {
      studentProfile: {
        OR: [{ user: { fullName: { contains: q } } }, { user: { email: { contains: q } } }, { school: { contains: q } }],
      },
    }),
  };
  const [items, total, counts] = await prisma.$transaction([
    prisma.application.findMany({ where, include: listInclude, orderBy: { appliedAt: 'desc' }, skip, take }),
    prisma.application.count({ where }),
    prisma.application.groupBy({
      by: ['status'],
      where: { jobPost: { employerProfileId, ...(jobPostId && { id: jobPostId }) } },
      _count: { _all: true },
    }),
  ]);
  return { items, total, counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
};

export const listEmployerJobs = (employerProfileId) =>
  prisma.jobPost.findMany({
    where: { employerProfileId, status: { not: 'DRAFT' } },
    select: { id: true, title: true, status: true, _count: { select: { applications: true } } },
    orderBy: { updatedAt: 'desc' },
  });

export const findById = (id) => prisma.application.findUnique({ where: { id }, include: fullInclude });

/**
 * Đổi trạng thái hồ sơ + ghi lịch sử (chỉ khi đang ở một trong `from`).
 * @returns {Promise<boolean>}
 */
export const changeStatus = async ({ id, from, to, actorId, note = null, tx = prisma }) => {
  const current = await tx.application.findUnique({ where: { id }, select: { status: true } });
  if (!current || !from.includes(current.status)) return false;
  const { count } = await tx.application.updateMany({ where: { id, status: current.status }, data: { status: to } });
  if (!count) return false;
  await tx.applicationHistory.create({ data: { applicationId: id, fromStatus: current.status, toStatus: to, changedById: actorId, note } });
  return true;
};

/** Khi từ chối hồ sơ: huỷ phỏng vấn sắp tới, thu hồi đề nghị đang chờ */
export const cancelOpenItems = (applicationId) =>
  prisma.$transaction([
    prisma.interview.updateMany({
      where: { applicationId, status: { in: ['SCHEDULED', 'CONFIRMED', 'RESCHEDULE_REQUESTED'] } },
      data: { status: 'CANCELLED' },
    }),
    prisma.jobOffer.updateMany({ where: { applicationId, status: 'PENDING' }, data: { status: 'WITHDRAWN' } }),
  ]);

/** Lịch rảnh / kỹ năng của sinh viên để so khớp */
export const findJobSkills = (jobPostId) => prisma.jobPostSkill.findMany({ where: { jobPostId }, select: { skillId: true, isRequired: true } });
