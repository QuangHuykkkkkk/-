import prisma from '../../config/prisma.js';

/**
 * Truy vấn hồ sơ sinh viên (Đợt 2 — Bước 1): hồ sơ, kỹ năng, kinh nghiệm, CV, khu vực / ngành mong muốn, lịch rảnh.
 */

export const transaction = (fn) => prisma.$transaction(fn);

export const findProfileByUserId = (userId) => prisma.studentProfile.findUnique({ where: { userId } });

export const createProfile = (userId) => prisma.studentProfile.create({ data: { userId } });

/** Hồ sơ đầy đủ để hiển thị / tính mức hoàn thiện / chụp lại khi nộp đơn */
export const FULL_PROFILE_INCLUDE = Object.freeze({
  user: { select: { id: true, email: true, fullName: true, phone: true } },
  avatarFile: true,
  skills: { include: { skill: { select: { id: true, name: true, isActive: true } } }, orderBy: { createdAt: 'asc' } },
  experiences: { orderBy: [{ isCurrent: 'desc' }, { startMonth: 'desc' }, { id: 'desc' }] },
  cvs: { include: { file: true }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] },
  preferredAreas: { orderBy: { createdAt: 'asc' } },
  preferredIndustries: { orderBy: { createdAt: 'asc' } },
  availabilities: true,
});

export const findFullProfile = (id) => prisma.studentProfile.findUnique({ where: { id }, include: FULL_PROFILE_INCLUDE });

/**
 * Cập nhật hồ sơ, kiểm tra + tăng version. expectedVersion = null → không kiểm tra.
 * @returns {Promise<number>} 0 = xung đột version
 */
export const updateProfile = async (tx, id, expectedVersion, data, { bumpVersion = true } = {}) => {
  const result = await tx.studentProfile.updateMany({
    where: { id, ...(expectedVersion !== null && { version: expectedVersion }) },
    data: { ...data, ...(bumpVersion && { version: { increment: 1 } }) },
  });
  return result.count;
};

export const updateUser = (tx, id, data) => tx.user.update({ where: { id }, data });

export const findUserByPhone = (phone) => prisma.user.findFirst({ where: { phone }, select: { id: true } });

export const findSkills = (ids) => prisma.skill.findMany({ where: { id: { in: ids } }, select: { id: true, isActive: true } });

export const replaceSkills = async (tx, studentProfileId, skills) => {
  await tx.studentSkill.deleteMany({ where: { studentProfileId } });
  if (skills.length) {
    // createdAt tăng dần để giữ thứ tự sinh viên đã chọn
    const base = Date.now();
    await tx.studentSkill.createMany({
      data: skills.map((s, i) => ({ studentProfileId, skillId: s.skillId, level: s.level, createdAt: new Date(base + i) })),
    });
  }
};

// ---------------- Kinh nghiệm ----------------

export const countExperiences = (studentProfileId) => prisma.studentExperience.count({ where: { studentProfileId } });

export const findExperience = (id, studentProfileId) => prisma.studentExperience.findFirst({ where: { id, studentProfileId } });

export const createExperience = (data) => prisma.studentExperience.create({ data });

export const updateExperience = (id, data) => prisma.studentExperience.update({ where: { id }, data });

export const deleteExperience = (id) => prisma.studentExperience.delete({ where: { id } });

// ---------------- CV ----------------

export const findCv = (id, studentProfileId) => prisma.studentCv.findFirst({ where: { id, studentProfileId } });

export const countActiveCvs = (tx, studentProfileId) => tx.studentCv.count({ where: { studentProfileId, archivedAt: null } });

export const findCvByFile = (fileId) => prisma.studentCv.findFirst({ where: { fileId } });

/** Đặt một CV làm mặc định (bỏ mặc định các CV khác) */
export const setDefaultCv = async (tx, studentProfileId, id) => {
  await tx.studentCv.updateMany({ where: { studentProfileId, isDefault: true, id: { not: id } }, data: { isDefault: false } });
  await tx.studentCv.update({ where: { id }, data: { isDefault: true } });
};

/** Không còn CV mặc định đang dùng → chọn CV mới nhất làm mặc định */
export const ensureDefaultCv = async (tx, studentProfileId) => {
  const active = await tx.studentCv.findMany({
    where: { studentProfileId, archivedAt: null },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { id: true, isDefault: true },
  });
  if (!active.length || active.some((c) => c.isDefault)) return;
  await setDefaultCv(tx, studentProfileId, active[0].id);
};

// ---------------- Khu vực / ngành mong muốn ----------------

export const replacePreferences = async (tx, studentProfileId, { locationIds, industryIds }) => {
  await tx.studentPreferredArea.deleteMany({ where: { studentProfileId } });
  await tx.studentPreferredIndustry.deleteMany({ where: { studentProfileId } });
  const base = Date.now();
  if (locationIds.length) {
    await tx.studentPreferredArea.createMany({
      data: locationIds.map((locationId, i) => ({ studentProfileId, locationId, createdAt: new Date(base + i) })),
    });
  }
  if (industryIds.length) {
    await tx.studentPreferredIndustry.createMany({
      data: industryIds.map((industryId, i) => ({ studentProfileId, industryId, createdAt: new Date(base + i) })),
    });
  }
};

// ---------------- Lịch rảnh ----------------

export const replaceAvailability = async (tx, studentProfileId, rows) => {
  await tx.studentAvailability.deleteMany({ where: { studentProfileId } });
  if (rows.length) await tx.studentAvailability.createMany({ data: rows.map((r) => ({ ...r, studentProfileId })) });
};

// ---------------- Tổng quan ----------------

export const countSavedJobs = (studentProfileId) => prisma.savedJob.count({ where: { studentProfileId } });
