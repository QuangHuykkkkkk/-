import { Prisma } from '@prisma/client';
import prisma from '../../config/prisma.js';
import { statusChange, writeAudit } from '../../services/audit.js';

/**
 * Truy vấn hồ sơ đơn vị và yêu cầu xác minh của nhà tuyển dụng.
 */

const profileInclude = { logoFile: true, industries: { orderBy: { createdAt: 'asc' } } };

export const requestInclude = {
  documents: { include: { file: true }, orderBy: { id: 'asc' } },
  employerProfile: { select: { id: true, companyName: true, userId: true } },
};

// ----- Hồ sơ -----

export const findUserEmail = (userId) => prisma.user.findUnique({ where: { id: userId }, select: { email: true } });

export const findProfileByUserId = (userId) =>
  prisma.employerProfile.findUnique({ where: { userId }, include: profileInclude });

export const findProfileById = (id) => prisma.employerProfile.findUnique({ where: { id }, include: profileInclude });

export const createProfile = (data) => prisma.employerProfile.create({ data, include: profileInclude });

/** Khoá lạc quan: chỉ cập nhật (kèm thay danh sách ngành) khi version khớp. Trả về số bản ghi đã cập nhật. */
export const updateProfileWithVersion = (id, version, data, industryIds) =>
  prisma.$transaction(async (tx) => {
    const { count } = await tx.employerProfile.updateMany({
      where: { id, version },
      data: { ...data, version: { increment: 1 } },
    });
    if (!count) return 0;
    await tx.employerIndustry.deleteMany({ where: { employerProfileId: id } });
    const base = Date.now();
    await tx.employerIndustry.createMany({
      data: industryIds.map((industryId, i) => ({ employerProfileId: id, industryId, createdAt: new Date(base + i) })),
    });
    return count;
  });

export const updateProfile = (id, data) => prisma.employerProfile.update({ where: { id }, data, include: profileInclude });

/** Tin bật "Dùng địa chỉ đơn vị" → đồng bộ địa điểm theo hồ sơ mới */
export const syncJobAddresses = (employerProfileId, { provinceId, wardId, address }) =>
  prisma.jobPost.updateMany({
    where: { employerProfileId, useEmployerAddress: true },
    data: { provinceId, locationId: wardId, workAddress: address },
  });

/** Số tin theo trạng thái + đã từng công khai tin nào chưa (trang Tổng quan) */
export const jobStats = async (employerProfileId) => {
  const [groups, published] = await Promise.all([
    prisma.jobPost.groupBy({ by: ['status'], where: { employerProfileId }, _count: { _all: true } }),
    prisma.jobPost.count({ where: { employerProfileId, publishedAt: { not: null } } }),
  ]);
  return { byStatus: new Map(groups.map((g) => [g.status, g._count._all])), publishedCount: published };
};

// ----- Yêu cầu xác minh -----

export const findRequestsByEmployer = (employerProfileId) =>
  prisma.employerVerificationRequest.findMany({
    where: { employerProfileId },
    include: requestInclude,
    orderBy: { attempt: 'desc' },
  });

export const countRequests = (employerProfileId) => prisma.employerVerificationRequest.count({ where: { employerProfileId } });

/** Tạo lần gửi mới + giấy tờ, chuyển hồ sơ sang "chờ duyệt", xoá nháp — trong một transaction */
export const createRequest = ({ profileId, data, documents }) =>
  prisma.$transaction(async (tx) => {
    const request = await tx.employerVerificationRequest.create({
      data: { ...data, employerProfileId: profileId, documents: { create: documents } },
      include: requestInclude,
    });
    await tx.employerProfile.update({
      where: { id: profileId },
      data: { verificationStatus: 'PENDING', verificationDraft: Prisma.DbNull },
    });
    await writeAudit(tx, {
      action: 'verification.submitted',
      entity: { type: 'verification', id: request.id, label: request.companyName },
      changes: [statusChange('verification', null, 'PENDING')],
      metadata: { attempt: request.attempt },
    });
    return request;
  });
