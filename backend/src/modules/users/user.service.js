import bcrypt from 'bcryptjs';
import { PASSWORD_SALT_ROUNDS } from '../../config/auth.js';
import ApiError from '../../utils/ApiError.js';
import { markLocked, markUnlocked } from '../../utils/lockedUsers.js';
import { parsePage, searchText } from '../../utils/pagination.js';
import * as userRepository from './user.repository.js';
import { ROLES, STATUSES } from './user.validation.js';

/**
 * Admin quản lý người dùng: xem, khoá / mở khoá, đổi vai trò, tạo tài khoản admin.
 * An toàn: không tự khoá / tự đổi vai trò; luôn còn ít nhất một admin đang hoạt động.
 */

const lower = (value) => value?.toLowerCase() ?? null;

const toItem = (user) => ({
  id: user.id,
  email: user.email,
  fullName: user.fullName,
  phone: user.phone,
  role: lower(user.role.code),
  status: lower(user.status),
  emailVerifiedAt: user.emailVerifiedAt,
  lockedReason: user.lockedReason,
  lockedAt: user.lockedAt,
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
  employer: user.employerProfile
    ? {
        id: user.employerProfile.id,
        companyName: user.employerProfile.companyName,
        verificationStatus: lower(user.employerProfile.verificationStatus),
      }
    : null,
});

const loadUser = async (id) => {
  const user = await userRepository.findUserDetail(Number(id));
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy người dùng');
  return user;
};

/** Không được hạ quyền / khoá admin đang hoạt động cuối cùng */
const assertNotLastAdmin = async (user) => {
  if (user.role.code === 'ADMIN' && user.status === 'ACTIVE' && (await userRepository.countActiveAdmins()) <= 1) {
    throw new ApiError(409, 'LAST_ADMIN', 'Không thể thực hiện: đây là quản trị viên đang hoạt động cuối cùng');
  }
};

/** GET /admin/users?q=&role=&status=&page= */
export const list = async (query) => {
  const paging = parsePage(query);
  const filters = {
    q: searchText(query.q),
    role: ROLES.includes(query.role) ? query.role.toUpperCase() : null,
    status: STATUSES.includes(query.status) ? query.status.toUpperCase() : null,
  };
  const { items, total } = await userRepository.listUsers(filters, paging);
  return { items: items.map(toItem), total, page: paging.page, pageSize: paging.pageSize };
};

/** GET /admin/users/:id */
export const detail = async (id) => {
  const user = await loadUser(id);
  const employer = user.employerProfile;
  const [jobs, history] = await Promise.all([
    employer ? userRepository.jobCountsByStatus(employer.id) : Promise.resolve({}),
    userRepository.recentAuditFor(user.id),
  ]);
  return {
    ...toItem(user),
    updatedAt: user.updatedAt,
    reportsSubmitted: user._count.submittedReports,
    employer: employer && {
      id: employer.id,
      companyName: employer.companyName,
      employerType: lower(employer.employerType),
      taxCode: employer.taxCode,
      contactPhone: employer.contactPhone,
      address: employer.address,
      verificationStatus: lower(employer.verificationStatus),
      verifiedAt: employer.verifiedAt,
      totalJobs: employer._count.jobPosts,
      reportsReceived: employer._count.reports,
      verificationRequests: employer._count.verificationRequests,
      jobs,
    },
    history: history.map((log) => ({
      id: log.id,
      action: log.action,
      summary: log.summary,
      actor: log.actor ? log.actor.fullName || log.actor.email : null,
      createdAt: log.createdAt,
    })),
  };
};

/** POST /admin/users — tạo tài khoản quản trị viên (đã kích hoạt) */
export const createAdmin = async ({ email, password, fullName }) => {
  const normalized = email.trim().toLowerCase();
  if (await userRepository.findUserByEmail(normalized)) {
    throw new ApiError(409, 'EMAIL_TAKEN', 'Email này đã được đăng ký', {}, { email: 'Email này đã được đăng ký' });
  }
  const role = await userRepository.findRoleByCode('ADMIN');
  if (!role) throw new Error('Chưa có vai trò ADMIN trong CSDL. Hãy chạy: npm run prisma:seed');
  const user = await userRepository.createAdmin({
    email: normalized,
    passwordHash: await bcrypt.hash(password, PASSWORD_SALT_ROUNDS),
    fullName: fullName.trim(),
    roleId: role.id,
    status: 'ACTIVE',
    emailVerifiedAt: new Date(),
  });
  return toItem(user);
};

/** POST /admin/users/:id/lock { reason } */
export const lock = async (actorId, id, reason) => {
  const user = await loadUser(id);
  if (user.id === actorId) throw new ApiError(409, 'CANNOT_LOCK_SELF', 'Bạn không thể tự khoá tài khoản của mình');
  if (user.status === 'LOCKED') throw new ApiError(409, 'ALREADY_LOCKED', 'Tài khoản đã bị khoá');
  await assertNotLastAdmin(user);
  await userRepository.lockUser(user.id, reason.trim());
  markLocked(user.id);
  return { user: toItem({ ...user, status: 'LOCKED', lockedReason: reason.trim(), lockedAt: new Date() }), before: user };
};

/** POST /admin/users/:id/unlock */
export const unlock = async (id) => {
  const user = await loadUser(id);
  if (user.status !== 'LOCKED') throw new ApiError(409, 'NOT_LOCKED', 'Tài khoản không bị khoá');
  const status = user.emailVerifiedAt ? 'ACTIVE' : 'UNVERIFIED';
  await userRepository.unlockUser(user.id, status);
  markUnlocked(user.id);
  return { user: toItem({ ...user, status, lockedReason: null, lockedAt: null }), before: user };
};

/** POST /admin/users/:id/role { role } — người dùng phải đăng nhập lại để nhận vai trò mới */
export const changeRole = async (actorId, id, role) => {
  const user = await loadUser(id);
  if (user.id === actorId) throw new ApiError(409, 'CANNOT_CHANGE_SELF', 'Bạn không thể tự đổi vai trò của mình');
  const code = role.toUpperCase();
  if (user.role.code === code) throw new ApiError(409, 'SAME_ROLE', 'Người dùng đã có vai trò này');
  if (user.role.code === 'ADMIN') await assertNotLastAdmin(user);
  const roleRow = await userRepository.findRoleByCode(code);
  await userRepository.changeRole(user.id, roleRow.id, { createStudentProfile: code === 'STUDENT' && !user.studentProfile });
  return { user: toItem({ ...user, role: { code } }), before: user };
};
