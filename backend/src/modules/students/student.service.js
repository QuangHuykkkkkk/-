import { COMPLETENESS_ITEMS, REQUIRED_FOR_APPLY, SCHOOLS, STUDENT_CONFIG } from '../../config/students.js';
import { getCatalogLookup } from '../../services/catalogLookup.js';
import { parseSlots, findOverlaps, summarizeSlots } from '../../services/schedule.js';
import ApiError from '../../utils/ApiError.js';
import { dateOnlyToDb, dbToDateOnly } from '../../utils/date.js';
import { CONTACT_POLICY_TO_API, CONTACT_POLICY_TO_DB, dayToApi, dayToDb } from '../../utils/enums.js';
import { assertValid, isUniqueViolation, notFound, toId, toIdList, validationError, versionConflict } from '../../utils/http.js';
import { normalizeText, trimOrNull, trimText } from '../../utils/text.js';
import { assertOwnedFiles, presentFile } from '../files/file.service.js';
import * as repo from './student.repository.js';
import {
  normalizePhone,
  parseExperience,
  parseSkills,
  validateBasic,
  validateBio,
  validateCvTitle,
  validateEducation,
} from './student.validation.js';

/**
 * Hồ sơ sinh viên (Đợt 2 — Bước 1): hồ sơ theo từng thẻ, CV, kinh nghiệm, khu vực / ngành mong muốn,
 * quyền riêng tư liên hệ, lịch rảnh và mức hoàn thiện.
 * Họ tên, SĐT nằm ở bảng users; phần còn lại ở student_profiles và các bảng con.
 */

// ---------------- Nạp hồ sơ ----------------

/** Hồ sơ của sinh viên đang đăng nhập (đăng ký đã tạo sẵn; tài khoản cũ chưa có thì tạo trống) */
export const ensureStudentProfile = async (userId) => {
  const existing = await repo.findProfileByUserId(userId);
  if (existing) return existing;
  try {
    return await repo.createProfile(userId);
  } catch (error) {
    if (isUniqueViolation(error)) return repo.findProfileByUserId(userId);
    throw error;
  }
};

/** Hồ sơ đầy đủ (kèm user, kỹ năng, kinh nghiệm, CV, sở thích, lịch rảnh) */
export const loadFullProfile = async (userId) => {
  const profile = await ensureStudentProfile(userId);
  return repo.findFullProfile(profile.id);
};

// ---------------- Trình bày ----------------

export const presentSlots = (rows = []) =>
  rows
    .map((r) => ({ dayOfWeek: dayToApi(r.dayOfWeek), start: r.startTime, end: r.endTime }))
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.start.localeCompare(b.start));

export const presentCv = (cv) => ({
  id: cv.id,
  title: cv.title,
  fileId: cv.fileId,
  fileName: cv.file?.originalName ?? null,
  mimeType: cv.file?.mimeType ?? null,
  sizeBytes: cv.file?.sizeBytes ?? null,
  isDefault: cv.isDefault && !cv.archivedAt,
  createdAt: cv.createdAt,
  archivedAt: cv.archivedAt,
});

export const presentExperience = (e) => ({
  id: e.id,
  role: e.role,
  organization: e.organization,
  startMonth: e.startMonth,
  endMonth: e.endMonth,
  isCurrent: e.isCurrent,
  description: e.description ?? '',
});

const daysSince = (date) => (date ? Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000) : null);

export const presentAvailability = (full) => {
  const slots = presentSlots(full.availabilities);
  const updatedAt = full.availabilityUpdatedAt ?? null;
  const age = daysSince(updatedAt);
  return {
    slots,
    updatedAt,
    summary: summarizeSlots(slots),
    /** Cập nhật lần cuối quá 120 ngày → nhắc kiểm tra lại theo học kỳ */
    isStale: slots.length > 0 && age !== null && age > STUDENT_CONFIG.availabilityStaleDays,
  };
};

const activeCvs = (full) => full.cvs.filter((c) => !c.archivedAt);

/** Mức hoàn thiện { pct, missing: [{ key, section, label, benefit }] } — do server tính */
export const computeCompleteness = (full) => {
  const done = {
    basic: Boolean(full.user.fullName && full.user.phone),
    avatar: Boolean(full.avatarFileId),
    education: Boolean(full.school && full.major),
    bio: Boolean(full.bio?.trim()),
    skills: full.skills.length > 0,
    experiences: full.experiences.length > 0,
    cvs: activeCvs(full).length > 0,
    preferences: full.preferredAreas.length > 0 && full.preferredIndustries.length > 0,
    availability: full.availabilities.length > 0,
  };
  let pct = 0;
  const missing = [];
  COMPLETENESS_ITEMS.forEach((item) => {
    if (done[item.key]) pct += item.weight;
    else missing.push({ key: item.key, section: item.section, label: item.label, benefit: item.benefit });
  });
  return { pct, missing, sections: done };
};

/** Trường tối thiểu còn thiếu để ứng tuyển: fullName, phone, schoolName, availability */
export const missingRequired = (full) => {
  const present = {
    fullName: Boolean(full.user.fullName?.trim()),
    phone: Boolean(full.user.phone),
    schoolName: Boolean(full.school?.trim()),
    availability: full.availabilities.length > 0,
  };
  return REQUIRED_FOR_APPLY.filter((key) => !present[key]);
};

/** Email liên hệ: email đã khai, mặc định là email đăng nhập */
export const contactEmailOf = (full) => full.contactEmail || full.user.email;

/** GET /student/profile */
export const presentProfile = async (full) => {
  const { locations, industries } = await getCatalogLookup();
  const completeness = computeCompleteness(full);
  return {
    profile: {
      id: full.id,
      version: full.version,
      fullName: full.user.fullName ?? '',
      dateOfBirth: dbToDateOnly(full.dateOfBirth),
      phone: full.user.phone ?? '',
      loginEmail: full.user.email,
      contactEmail: contactEmailOf(full),
      onlineProfileUrl: full.onlineProfileUrl ?? '',
      avatar: presentFile(full.avatarFile),
      schoolName: full.school ?? '',
      major: full.major ?? '',
      bio: full.bio ?? '',
      contactSharePolicy: CONTACT_POLICY_TO_API[full.contactSharePolicy],
    },
    skills: full.skills.map((s) => ({ skillId: s.skillId, name: s.skill.name, level: s.level })),
    experiences: full.experiences.map(presentExperience),
    cvs: activeCvs(full).map(presentCv),
    archivedCvs: full.cvs.filter((c) => c.archivedAt).map(presentCv),
    preferredLocations: full.preferredAreas.map((a) => {
      const node = locations.get(a.locationId);
      const parent = node?.parentId ? locations.get(node.parentId) : null;
      return { id: a.locationId, name: node?.name ?? null, provinceId: parent?.id ?? null, provinceName: parent?.name ?? null };
    }),
    preferredIndustries: full.preferredIndustries.map((i) => ({ id: i.industryId, name: industries.get(i.industryId)?.name ?? null })),
    availability: presentAvailability(full),
    completeness: { pct: completeness.pct, missing: completeness.missing },
    /** Hồ sơ gần như trống → hiện banner "Điền nhanh trong 2 phút" */
    isNew: completeness.pct < 30,
    config: {
      maxSkills: STUDENT_CONFIG.maxSkills,
      maxActiveCvs: STUDENT_CONFIG.maxActiveCvs,
      maxPreferredLocations: STUDENT_CONFIG.maxPreferredLocations,
      maxPreferredIndustries: STUDENT_CONFIG.maxPreferredIndustries,
      bioMax: STUDENT_CONFIG.bioMax,
    },
  };
};

const respond = async (profileId) => presentProfile(await repo.findFullProfile(profileId));

export const getProfile = async (userId) => presentProfile(await loadFullProfile(userId));

// ---------------- Cập nhật theo thẻ (có version) ----------------

const requireVersion = (body) => {
  const version = Number(body.version);
  if (!Number.isInteger(version)) throw validationError({ version: 'Thiếu version' });
  return version;
};

/** Ghi student_profiles (+ users) với kiểm tra version; sai version → 409 VERSION_CONFLICT */
const saveVersioned = async (profile, version, profileData, userData = null) => {
  if (version !== profile.version) throw versionConflict(profile.version);
  await repo.transaction(async (tx) => {
    const count = await repo.updateProfile(tx, profile.id, version, profileData);
    if (!count) throw versionConflict((await tx.studentProfile.findUnique({ where: { id: profile.id } }))?.version);
    if (userData) await repo.updateUser(tx, profile.userId, userData);
  });
};

/** PATCH /student/profile/basic { fullName, dateOfBirth, phone, contactEmail, onlineProfileUrl, avatarFileId, version } */
export const updateBasic = async (user, body) => {
  const profile = await ensureStudentProfile(user.id);
  const version = requireVersion(body);
  const fields = validateBasic(body);

  const phone = normalizePhone(body.phone) || null;
  if (phone && !fields.phone) {
    const owner = await repo.findUserByPhone(phone);
    if (owner && owner.id !== user.id) fields.phone = 'Số điện thoại đã được dùng cho tài khoản khác';
  }

  let { avatarFileId } = profile;
  if (body.avatarFileId !== undefined) {
    avatarFileId = toId(body.avatarFileId);
    if (avatarFileId && avatarFileId !== profile.avatarFileId) {
      const owned = await assertOwnedFiles(user.id, [avatarFileId], 'AVATAR');
      if (!owned.has(avatarFileId)) fields.avatarFileId = 'Ảnh đại diện không hợp lệ, vui lòng tải lại';
    }
  }
  assertValid(fields);

  const loginEmail = (await repo.findFullProfile(profile.id)).user.email;
  const contactEmail = trimOrNull(body.contactEmail);
  try {
    await saveVersioned(
      profile,
      version,
      {
        dateOfBirth: body.dateOfBirth ? dateOnlyToDb(body.dateOfBirth) : null,
        // Trùng email đăng nhập → để trống (luôn theo email đăng nhập)
        contactEmail: contactEmail && contactEmail.toLowerCase() !== loginEmail.toLowerCase() ? contactEmail : null,
        onlineProfileUrl: trimOrNull(body.onlineProfileUrl),
        avatarFileId,
      },
      { fullName: trimText(body.fullName), phone },
    );
  } catch (error) {
    if (isUniqueViolation(error)) throw validationError({ phone: 'Số điện thoại đã được dùng cho tài khoản khác' });
    throw error;
  }
  return respond(profile.id);
};

/** PATCH /student/profile/education { schoolName, major, version } */
export const updateEducation = async (user, body) => {
  const profile = await ensureStudentProfile(user.id);
  const version = requireVersion(body);
  assertValid(validateEducation(body));
  await saveVersioned(profile, version, { school: trimOrNull(body.schoolName), major: trimOrNull(body.major) });
  return respond(profile.id);
};

/** PATCH /student/profile/bio { bio, version } */
export const updateBio = async (user, body) => {
  const profile = await ensureStudentProfile(user.id);
  const version = requireVersion(body);
  assertValid(validateBio(body));
  await saveVersioned(profile, version, { bio: trimOrNull(body.bio) });
  return respond(profile.id);
};

// ---------------- Kỹ năng ----------------

/** PUT /student/profile/skills { skills: [{ skillId, level }] } — tối đa 20, level 1–5 hoặc null */
export const replaceSkills = async (user, body) => {
  const profile = await ensureStudentProfile(user.id);
  const { fields, skills } = parseSkills(body);
  assertValid(fields);

  // Kỹ năng đã có được giữ dù Admin đã tắt; kỹ năng mới phải đang dùng
  const current = new Set((await repo.findFullProfile(profile.id)).skills.map((s) => s.skillId));
  const rows = new Map((await repo.findSkills(skills.map((s) => s.skillId))).map((s) => [s.id, s]));
  const invalid = skills.filter((s) => !rows.has(s.skillId) || (!rows.get(s.skillId).isActive && !current.has(s.skillId)));
  if (invalid.length) throw validationError({ skills: 'Có kỹ năng không tồn tại hoặc đã ngừng dùng' }, undefined, { invalidSkillIds: invalid.map((s) => s.skillId) });

  await repo.transaction((tx) => repo.replaceSkills(tx, profile.id, skills));
  return respond(profile.id);
};

// ---------------- Kinh nghiệm ----------------

export const createExperience = async (user, body) => {
  const profile = await ensureStudentProfile(user.id);
  const { fields, data } = parseExperience(body);
  assertValid(fields);
  if ((await repo.countExperiences(profile.id)) >= STUDENT_CONFIG.maxExperiences) {
    throw new ApiError(422, 'MAX_EXPERIENCES', `Tối đa ${STUDENT_CONFIG.maxExperiences} mục kinh nghiệm`);
  }
  const created = await repo.createExperience({ ...data, studentProfileId: profile.id });
  return { ...(await respond(profile.id)), created: presentExperience(created) };
};

const loadExperience = async (profile, idParam) => {
  const id = toId(idParam);
  const row = id ? await repo.findExperience(id, profile.id) : null;
  if (!row) throw notFound('Không tìm thấy mục kinh nghiệm');
  return row;
};

export const updateExperience = async (user, idParam, body) => {
  const profile = await ensureStudentProfile(user.id);
  const row = await loadExperience(profile, idParam);
  const { fields, data } = parseExperience(body);
  assertValid(fields);
  await repo.updateExperience(row.id, data);
  return respond(profile.id);
};

export const deleteExperience = async (user, idParam) => {
  const profile = await ensureStudentProfile(user.id);
  const row = await loadExperience(profile, idParam);
  await repo.deleteExperience(row.id);
  return respond(profile.id);
};

// ---------------- CV ----------------

const maxCvsError = () =>
  new ApiError(422, 'MAX_CVS', `Bạn chỉ dùng được tối đa ${STUDENT_CONFIG.maxActiveCvs} CV. Hãy lưu trữ bớt CV cũ.`, {
    max: STUDENT_CONFIG.maxActiveCvs,
  });

/** POST /student/cvs { fileId, title } — tệp tải trước qua POST /files (purpose = cv). CV đầu tiên tự thành mặc định. */
export const createCv = async (user, body) => {
  const profile = await ensureStudentProfile(user.id);
  const fileId = toId(body.fileId);
  const fields = {};
  const owned = fileId ? await assertOwnedFiles(user.id, [fileId], 'CV') : new Map();
  if (!owned.has(fileId)) fields.fileId = 'Tệp CV không hợp lệ, vui lòng tải lại (chỉ nhận PDF ≤ 10 MB)';
  else if (await repo.findCvByFile(fileId)) fields.fileId = 'Tệp này đã được thêm vào danh sách CV';

  const fallbackTitle = owned.get(fileId)?.originalName?.replace(/\.pdf$/i, '') ?? '';
  const title = trimText(body.title) || fallbackTitle.slice(0, 150) || 'CV của tôi';
  const titleError = validateCvTitle(title);
  if (titleError) fields.title = titleError;
  assertValid(fields);

  const created = await repo.transaction(async (tx) => {
    if ((await repo.countActiveCvs(tx, profile.id)) >= STUDENT_CONFIG.maxActiveCvs) throw maxCvsError();
    const cv = await tx.studentCv.create({ data: { studentProfileId: profile.id, fileId, title } });
    await repo.ensureDefaultCv(tx, profile.id);
    return cv;
  });
  const payload = await respond(profile.id);
  return { ...payload, created: payload.cvs.find((c) => c.id === created.id) };
};

const loadCv = async (profile, idParam) => {
  const id = toId(idParam);
  const cv = id ? await repo.findCv(id, profile.id) : null;
  if (!cv) throw notFound('Không tìm thấy CV');
  return cv;
};

/** PATCH /student/cvs/:id { title?, isDefault: true? } */
export const updateCv = async (user, idParam, body) => {
  const profile = await ensureStudentProfile(user.id);
  const cv = await loadCv(profile, idParam);
  const fields = {};
  if (body.title !== undefined) {
    const error = validateCvTitle(body.title);
    if (error) fields.title = error;
  }
  if (body.isDefault !== undefined && body.isDefault !== true) fields.isDefault = 'Chỉ có thể đặt làm mặc định (isDefault: true)';
  if (body.isDefault === true && cv.archivedAt) fields.isDefault = 'CV đã lưu trữ không đặt làm mặc định được';
  assertValid(fields);

  await repo.transaction(async (tx) => {
    if (body.title !== undefined) await tx.studentCv.update({ where: { id: cv.id }, data: { title: trimText(body.title) } });
    if (body.isDefault === true) await repo.setDefaultCv(tx, profile.id, cv.id);
  });
  return respond(profile.id);
};

/** POST /student/cvs/:id/archive — không xoá; các đơn đã gửi vẫn giữ CV này */
export const archiveCv = async (user, idParam) => {
  const profile = await ensureStudentProfile(user.id);
  const cv = await loadCv(profile, idParam);
  if (!cv.archivedAt) {
    await repo.transaction(async (tx) => {
      await tx.studentCv.update({ where: { id: cv.id }, data: { archivedAt: new Date(), isDefault: false } });
      await repo.ensureDefaultCv(tx, profile.id);
    });
  }
  return respond(profile.id);
};

/** POST /student/cvs/:id/restore — 422 MAX_CVS khi đã đủ 5 CV đang dùng */
export const restoreCv = async (user, idParam) => {
  const profile = await ensureStudentProfile(user.id);
  const cv = await loadCv(profile, idParam);
  if (cv.archivedAt) {
    await repo.transaction(async (tx) => {
      if ((await repo.countActiveCvs(tx, profile.id)) >= STUDENT_CONFIG.maxActiveCvs) throw maxCvsError();
      await tx.studentCv.update({ where: { id: cv.id }, data: { archivedAt: null } });
      await repo.ensureDefaultCv(tx, profile.id);
    });
  }
  return respond(profile.id);
};

// ---------------- Khu vực, ngành mong muốn, quyền riêng tư ----------------

/** PUT /student/preferences { locationIds (quận/huyện), industryIds } — mỗi loại tối đa 5 */
export const updatePreferences = async (user, body) => {
  const profile = await ensureStudentProfile(user.id);
  const { locations, industries } = await getCatalogLookup();
  const full = await repo.findFullProfile(profile.id);
  const currentLocations = new Set(full.preferredAreas.map((a) => a.locationId));
  const currentIndustries = new Set(full.preferredIndustries.map((i) => i.industryId));

  const locationIds = toIdList(body.locationIds ?? []);
  const industryIds = toIdList(body.industryIds ?? []);
  const fields = {};
  if (locationIds.length > STUDENT_CONFIG.maxPreferredLocations) fields.locationIds = `Tối đa ${STUDENT_CONFIG.maxPreferredLocations} khu vực`;
  else if (locationIds.some((id) => locations.get(id)?.level !== 'DISTRICT' || (!locations.get(id).isActive && !currentLocations.has(id)))) {
    fields.locationIds = 'Khu vực phải là quận/huyện đang dùng';
  }
  if (industryIds.length > STUDENT_CONFIG.maxPreferredIndustries) fields.industryIds = `Tối đa ${STUDENT_CONFIG.maxPreferredIndustries} ngành`;
  else if (industryIds.some((id) => !industries.has(id) || (!industries.get(id).isActive && !currentIndustries.has(id)))) {
    fields.industryIds = 'Có ngành không tồn tại hoặc đã ngừng dùng';
  }
  assertValid(fields);

  await repo.transaction((tx) => repo.replacePreferences(tx, profile.id, { locationIds, industryIds }));
  return respond(profile.id);
};

/** PATCH /student/privacy { contactSharePolicy: 'on_apply' | 'on_interview' } — chỉ áp dụng cho đơn nộp sau này */
export const updatePrivacy = async (user, body) => {
  const profile = await ensureStudentProfile(user.id);
  const policy = CONTACT_POLICY_TO_DB[body.contactSharePolicy];
  if (!policy) throw validationError({ contactSharePolicy: 'Chọn on_apply hoặc on_interview' });
  await repo.transaction((tx) => repo.updateProfile(tx, profile.id, null, { contactSharePolicy: policy }, { bumpVersion: false }));
  return respond(profile.id);
};

// ---------------- Lịch rảnh ----------------

const availabilityPayload = (full) => ({ ...presentAvailability(full), completeness: (({ pct, missing }) => ({ pct, missing }))(computeCompleteness(full)) });

/** GET /student/availability */
export const getAvailability = async (user) => availabilityPayload(await loadFullProfile(user.id));

/**
 * PUT /student/availability { slots: [{ dayOfWeek, start, end }] } — thay cả lịch một lần.
 * Khung chồng nhau → 422 OVERLAP { slots: [[a, b], ...] } (frontend tự gộp trước khi gửi).
 * Ca qua đêm phải tách thành 2 khung (22:00–23:59 hôm đó và 00:00–02:00 hôm sau).
 */
export const replaceAvailability = async (user, body) => {
  const profile = await ensureStudentProfile(user.id);
  if (!Array.isArray(body.slots)) throw validationError({ slots: 'Danh sách khung giờ không hợp lệ' });
  if (body.slots.length > STUDENT_CONFIG.maxAvailabilitySlots) {
    throw validationError({ slots: `Tối đa ${STUDENT_CONFIG.maxAvailabilitySlots} khung giờ` });
  }
  const { slots, errors } = parseSlots(body.slots);
  if (errors.length) throw validationError({ slots: errors[0].message }, undefined, { slotErrors: errors });

  const overlaps = findOverlaps(slots);
  if (overlaps.length) {
    throw new ApiError(422, 'OVERLAP', 'Có khung giờ chồng nhau, vui lòng gộp lại', { slots: overlaps });
  }

  await repo.transaction(async (tx) => {
    await repo.replaceAvailability(
      tx,
      profile.id,
      slots.map((s) => ({ dayOfWeek: dayToDb(s.dayOfWeek), startTime: s.start, endTime: s.end })),
    );
    await repo.updateProfile(tx, profile.id, null, { availabilityUpdatedAt: new Date() }, { bumpVersion: false });
  });
  return availabilityPayload(await repo.findFullProfile(profile.id));
};

// ---------------- Danh mục trường ----------------

/** GET /catalog/schools?q= → [{ name }] (tối đa 10, tìm không dấu) */
export const searchSchools = (query = {}) => {
  const q = normalizeText(query.q ?? '');
  const words = q.split(' ').filter(Boolean);
  return SCHOOLS.filter((name) => {
    const n = normalizeText(name);
    return words.every((w) => n.includes(w));
  })
    .slice(0, 10)
    .map((name) => ({ name }));
};

// ---------------- Dùng cho ứng tuyển ----------------

/** Đầu vào tính điểm phù hợp */
export const matchInput = (full, lookup) => {
  const preferredDistrictIds = full.preferredAreas.map((a) => a.locationId);
  return {
    skillIds: full.skills.map((s) => s.skillId),
    availability: presentSlots(full.availabilities),
    preferredDistrictIds,
    preferredProvinceIds: [...new Set(preferredDistrictIds.map((id) => lookup.locations.get(id)?.parentId).filter(Boolean))],
    preferredIndustryIds: full.preferredIndustries.map((i) => i.industryId),
    completenessPct: computeCompleteness(full).pct,
  };
};

/** Bản chụp hồ sơ lưu vào đơn tại lúc nộp */
export const buildProfileSnapshot = (full, cv) => ({
  fullName: full.user.fullName ?? '',
  contactEmail: contactEmailOf(full),
  phone: full.user.phone ?? '',
  avatarUrl: presentFile(full.avatarFile)?.url ?? null,
  dateOfBirth: dbToDateOnly(full.dateOfBirth),
  onlineProfileUrl: full.onlineProfileUrl ?? '',
  schoolName: full.school ?? '',
  major: full.major ?? '',
  bio: full.bio ?? '',
  skills: full.skills.map((s) => ({ skillId: s.skillId, name: s.skill.name, level: s.level })),
  experiences: full.experiences.map(presentExperience),
  availability: presentSlots(full.availabilities),
  cv: cv ? { id: cv.id, title: cv.title, fileId: cv.fileId, fileName: cv.file?.originalName ?? null, sizeBytes: cv.file?.sizeBytes ?? null } : null,
  capturedAt: new Date().toISOString(),
});

export { activeCvs };
