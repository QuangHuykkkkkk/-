import bcrypt from 'bcryptjs';
import { PASSWORD_SALT_ROUNDS } from '../../config/auth.js';
import prisma from '../../config/prisma.js';
import { change, writeAudit } from '../../services/audit.js';
import { listSessions, revokeSessions } from '../../services/sessions.js';
import ApiError from '../../utils/ApiError.js';
import { assertValid, isUniqueViolation, notFound, validationError, versionConflict } from '../../utils/http.js';
import { trimOrNull, trimText } from '../../utils/text.js';
import { invalidatePasswordResetToken } from '../auth/auth.repository.js';
import { checkNewPassword } from '../auth/auth.validation.js';
import { ensureProfile } from '../employers/employer.service.js';
import { EMAIL_REGEX, PHONE_REGEX } from '../employers/employer.validation.js';
import { ensureStudentProfile } from '../students/student.service.js';

/**
 * Tài khoản của tôi (Đợt 5 — Bước 5.1): đổi mật khẩu, thông tin liên hệ, phiên đăng nhập.
 */

const findMe = (id) => prisma.user.findUnique({ where: { id } });

const userEntity = (user) => ({ type: 'user', id: user.id, label: user.email });

/**
 * POST /me/password { currentPassword, newPassword, signOutOthers }
 * → { revokedSessions } | 400 WRONG_PASSWORD { fields: { currentPassword } } | 422 { fields }
 */
export const changePassword = async (user, body = {}) => {
  const fields = {};
  if (typeof body.currentPassword !== 'string' || !body.currentPassword) fields.currentPassword = 'Vui lòng nhập mật khẩu hiện tại';
  checkNewPassword(body.newPassword, fields, 'newPassword');
  if (!fields.newPassword && body.newPassword === body.currentPassword) fields.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại';
  assertValid(fields);

  const me = await findMe(user.id);
  if (!(await bcrypt.compare(body.currentPassword, me.passwordHash))) {
    throw new ApiError(400, 'WRONG_PASSWORD', 'Mật khẩu hiện tại không đúng', {
      fields: { currentPassword: 'Mật khẩu hiện tại không đúng' },
    });
  }
  const passwordHash = await bcrypt.hash(body.newPassword, PASSWORD_SALT_ROUNDS);
  const signOutOthers = body.signOutOthers !== false;
  return prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: me.id }, data: { passwordHash } });
    // Liên kết đặt lại mật khẩu đã gửi trước đó không còn dùng được
    await invalidatePasswordResetToken(tx, me.id);
    const revokedSessions =
      signOutOthers && user.sessionId ? await revokeSessions(tx, me.id, { exceptSessionId: user.sessionId }) : 0;
    await writeAudit(tx, {
      action: 'account.password_changed',
      entity: userEntity(me),
      summary: revokedSessions ? `Đổi mật khẩu, đăng xuất ${revokedSessions} thiết bị khác` : 'Đổi mật khẩu',
    });
    return { revokedSessions };
  });
};

// ---------------- Liên hệ ----------------

/** GET /me/contact — SV: đồng bộ thẻ Thông tin cơ bản của hồ sơ; NTD: thông tin liên hệ của đơn vị */
export const getContact = async (user) => {
  const me = await findMe(user.id);
  if (user.role === 'student') {
    const profile = await ensureStudentProfile(user.id);
    return {
      loginEmail: me.email,
      contactEmail: profile.contactEmail || me.email,
      phone: me.phone ?? '',
      version: profile.version,
      note: 'Thay đổi chỉ áp dụng cho đơn mới; đơn đã gửi giữ thông tin tại lúc nộp.',
    };
  }
  const profile = await ensureProfile(user.id);
  return {
    loginEmail: me.email,
    contactEmail: profile.contactEmail ?? '',
    phone: profile.contactPhone ?? '',
    version: profile.version,
    note: 'Thông tin này dùng chung với hồ sơ đơn vị.',
  };
};

const PHONE_TAKEN = 'Số điện thoại đã được dùng cho tài khoản khác';

/** PATCH /me/contact { contactEmail, phone, version } → như GET | 409 VERSION_CONFLICT | 422 { fields } */
export const updateContact = async (user, body = {}) => {
  const fields = {};
  const version = Number(body.version);
  if (!Number.isInteger(version)) fields.version = 'Thiếu version';
  const contactEmail = trimText(body.contactEmail);
  if (contactEmail && (!EMAIL_REGEX.test(contactEmail) || contactEmail.length > 191)) fields.contactEmail = 'Email chưa đúng định dạng';
  const phone = trimOrNull(String(body.phone ?? '').replace(/[\s.-]/g, ''));
  if (phone && !PHONE_REGEX.test(phone)) fields.phone = 'Số điện thoại gồm 10 số, bắt đầu bằng 0';
  assertValid(fields);

  const me = await findMe(user.id);
  const isStudent = user.role === 'student';
  const profile = isStudent ? await ensureStudentProfile(user.id) : await ensureProfile(user.id);
  const before = await getContact(user);
  const model = isStudent ? 'studentProfile' : 'employerProfile';
  // SV: trùng email đăng nhập → để trống (luôn theo email đăng nhập), giống trang Hồ sơ
  const storedEmail = isStudent && contactEmail.toLowerCase() === me.email.toLowerCase() ? null : contactEmail || null;

  try {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx[model].updateMany({
        where: { id: profile.id, version },
        data: { contactEmail: storedEmail, ...(!isStudent && { contactPhone: phone }), version: { increment: 1 } },
      });
      if (!count) throw versionConflict((await tx[model].findUnique({ where: { id: profile.id } }))?.version);
      if (isStudent) await tx.user.update({ where: { id: me.id }, data: { phone } });
      const after = { contactEmail: contactEmail || (isStudent ? me.email : ''), phone: phone ?? '' };
      // Nhật ký chỉ ghi trường nào đổi, không lưu email / SĐT
      const changed = [
        change('contactEmail', 'email liên hệ', before.contactEmail, after.contactEmail),
        change('phone', 'số điện thoại', before.phone, after.phone),
      ].filter(Boolean);
      if (changed.length) {
        await writeAudit(tx, {
          action: 'account.contact_updated',
          entity: userEntity(me),
          summary: `Cập nhật ${changed.map((c) => c.label).join(', ')}`,
        });
      }
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw validationError({ phone: PHONE_TAKEN });
    throw error;
  }
  return getContact(user);
};

// ---------------- Phiên đăng nhập ----------------

/** GET /me/sessions */
export const mySessions = (user) => listSessions(user.id, user.sessionId);

const revoke = (user, options) =>
  prisma.$transaction(async (tx) => {
    const count = await revokeSessions(tx, user.id, options);
    if (count) {
      const me = await tx.user.findUnique({ where: { id: user.id } });
      await writeAudit(tx, { action: 'account.sessions_revoked', entity: userEntity(me), summary: `Đăng xuất ${count} thiết bị` });
    }
    return count;
  });

/** POST /me/sessions/revoke-others → { revokedSessions } */
export const revokeOthers = async (user) => {
  if (!user.sessionId) throw new ApiError(409, 'SESSION_UNKNOWN', 'Không xác định được thiết bị hiện tại, vui lòng đăng nhập lại');
  return { revokedSessions: await revoke(user, { exceptSessionId: user.sessionId }) };
};

/** DELETE /me/sessions/:id → { revokedSessions } | 409 CURRENT_SESSION */
export const revokeOne = async (user, sessionId) => {
  if (sessionId === user.sessionId) {
    throw new ApiError(409, 'CURRENT_SESSION', 'Đây là thiết bị bạn đang dùng. Hãy dùng nút Đăng xuất.');
  }
  const revokedSessions = /^[0-9a-f-]{36}$/i.test(sessionId) ? await revoke(user, { sessionId }) : 0;
  if (!revokedSessions) throw notFound('Phiên đăng nhập không còn hiệu lực');
  return { revokedSessions };
};
