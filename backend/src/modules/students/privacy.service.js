import prisma from '../../config/prisma.js';
import { change, writeAudit } from '../../services/audit.js';
import { CONTACT_POLICY_TO_API, CONTACT_POLICY_TO_DB } from '../../utils/enums.js';
import { assertValid, parsePaging } from '../../utils/http.js';
import { employerSlug } from '../jobs/job.presenter.js';
import { ensureStudentProfile, getProfile } from './student.service.js';

/**
 * Quyền riêng tư của sinh viên (Đợt 5 — Bước 5.1) và nhật ký "Ai xem hồ sơ của tôi".
 */

export const CHANGE_NOTICE =
  'Các NTD đã nhận đơn của bạn trước đó có thể đã thấy liên hệ. Thay đổi áp dụng cho đơn mới và đơn chưa được NTD mở.';

const POLICY_LABELS = { ON_APPLY: 'Hiện ngay khi nộp đơn', ON_INTERVIEW: 'Hiện khi được mời phỏng vấn' };

const presentPrivacy = (profile) => ({
  contactSharePolicy: CONTACT_POLICY_TO_API[profile.contactSharePolicy],
  isDiscoverable: profile.isDiscoverable,
  /** Hiện khi đổi từ on_apply sang on_interview */
  changeNotice: CHANGE_NOTICE,
});

/** GET /student/privacy */
export const getPrivacy = async (user) => presentPrivacy(await ensureStudentProfile(user.id));

/**
 * PATCH /student/privacy { contactSharePolicy?, isDiscoverable? }
 * - contactSharePolicy: áp dụng cho đơn mới và các đơn đang xử lý mà NTD CHƯA mở.
 * - isDiscoverable = false: không hiện điểm phù hợp ở mọi nơi (kể cả điểm đã tính trước đó).
 * → hồ sơ đầy đủ (GET /student/profile) kèm các trường của GET /student/privacy
 */
export const updatePrivacy = async (user, body = {}) => {
  const profile = await ensureStudentProfile(user.id);
  const fields = {};
  const data = {};
  if (body.contactSharePolicy !== undefined) {
    if (!Object.hasOwn(CONTACT_POLICY_TO_DB, body.contactSharePolicy ?? '')) fields.contactSharePolicy = 'Chọn on_apply hoặc on_interview';
    else data.contactSharePolicy = CONTACT_POLICY_TO_DB[body.contactSharePolicy];
  }
  if (body.isDiscoverable !== undefined) {
    if (typeof body.isDiscoverable !== 'boolean') fields.isDiscoverable = 'isDiscoverable phải là true hoặc false';
    else data.isDiscoverable = body.isDiscoverable;
  }
  if (!Object.keys(fields).length && !Object.keys(data).length) fields.contactSharePolicy = 'Không có thay đổi';
  assertValid(fields);

  const policyChanged = data.contactSharePolicy !== undefined && data.contactSharePolicy !== profile.contactSharePolicy;
  const changes = [
    policyChanged &&
      change('contactSharePolicy', 'Chia sẻ liên hệ', POLICY_LABELS[profile.contactSharePolicy], POLICY_LABELS[data.contactSharePolicy]),
    data.isDiscoverable !== undefined &&
      change('isDiscoverable', 'Tính điểm phù hợp', profile.isDiscoverable ? 'Bật' : 'Tắt', data.isDiscoverable ? 'Bật' : 'Tắt'),
  ].filter(Boolean);

  if (changes.length) {
    await prisma.$transaction(async (tx) => {
      await tx.studentProfile.update({ where: { id: profile.id }, data });
      if (policyChanged) {
        await tx.application.updateMany({
          where: { studentProfileId: profile.id, activeSlot: 1, employerSeenAt: null },
          data: { contactSharePolicy: data.contactSharePolicy },
        });
      }
      const me = await tx.user.findUnique({ where: { id: user.id }, select: { email: true } });
      await writeAudit(tx, { action: 'account.privacy_updated', entity: { type: 'user', id: user.id, label: me.email }, changes });
    });
  }
  const updated = await prisma.studentProfile.findUnique({ where: { id: profile.id } });
  return { ...(await getProfile(user.id)), ...presentPrivacy(updated) };
};

// ---------------- Lượt xem hồ sơ ----------------

/** Mở lại hồ sơ trong khoảng này chỉ tính một lượt xem */
const PROFILE_VIEW_WINDOW_MS = 60 * 60_000;

/**
 * Ghi lượt NTD mở hồ sơ / CV của một đơn.
 * Hồ sơ: các lần mở trong 60 phút tính một lượt. CV: ghi mọi lần mở.
 * @param {'PROFILE'|'CV'} kind
 */
export const recordProfileView = async ({ studentProfileId, employerProfileId, applicationId, kind }) => {
  if (kind === 'PROFILE') {
    const recent = await prisma.profileView.findFirst({
      where: { applicationId, kind, viewedAt: { gt: new Date(Date.now() - PROFILE_VIEW_WINDOW_MS) } },
      select: { id: true },
    });
    if (recent) return;
  }
  await prisma.profileView.create({ data: { studentProfileId, employerProfileId, applicationId, kind } });
};

/** GET /student/profile-views?page=&pageSize= */
export const listProfileViews = async (user, query) => {
  const profile = await ensureStudentProfile(user.id);
  const paging = parsePaging(query, { defaultSize: 20, maxSize: 50 });
  const where = { studentProfileId: profile.id };
  const [rows, total] = await prisma.$transaction([
    prisma.profileView.findMany({
      where,
      orderBy: [{ viewedAt: 'desc' }, { id: 'desc' }],
      skip: paging.skip,
      take: paging.take,
      include: {
        employerProfile: { select: { id: true, companyName: true, user: { select: { status: true } } } },
        application: { select: { id: true, jobPost: { select: { id: true, title: true } } } },
      },
    }),
    prisma.profileView.count({ where }),
  ]);
  return {
    items: rows.map((v) => ({
      id: v.id,
      employer: {
        name: v.employerProfile.companyName,
        /** null: trang NTD không còn công khai */
        slug: v.employerProfile.user.status === 'ACTIVE' ? employerSlug(v.employerProfile) : null,
      },
      job: { title: v.application.jobPost.title },
      applicationId: v.application.id,
      viewedAt: v.viewedAt,
      what: v.kind.toLowerCase(),
    })),
    total,
    page: paging.page,
    pageSize: paging.pageSize,
  };
};
