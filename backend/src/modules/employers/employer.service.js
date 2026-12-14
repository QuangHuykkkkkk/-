import { EKYC_DOCUMENT_KEYS, VERIFICATION_CONFIG, VERIFICATION_REQUIREMENTS } from '../../config/verification.js';
import {
  chainFromId,
  fullAddress,
  getCatalogLookup,
  normalizeChain,
} from '../../services/catalogLookup.js';
import ApiError from '../../utils/ApiError.js';
import { EMPLOYER_STATUS_TO_API, EMPLOYER_TYPE_TO_API, EMPLOYER_TYPE_TO_DB, REQUEST_STATUS_TO_API } from '../../utils/enums.js';
import { toId, toIdList, validationError, versionConflict } from '../../utils/http.js';
import { trimOrNull, trimText } from '../../utils/text.js';
import { assertOwnedFiles, presentFile } from '../files/file.service.js';
import { employerSlug, presentIndustries } from '../jobs/job.presenter.js';
import { validateEkyc } from './ekyc.validation.js';
import * as repo from './employer.repository.js';
import { validateProfile, validateSubmission } from './employer.validation.js';

/**
 * Hồ sơ đơn vị, tổng quan và xác minh — phía nhà tuyển dụng (Đợt 1 — Bước 2).
 */

// ---------------- Hồ sơ ----------------

/** Hồ sơ của NTD đang đăng nhập; đăng ký không tạo hồ sơ nên tạo trống ở lần đầu */
export const ensureProfile = async (userId) => {
  const existing = await repo.findProfileByUserId(userId);
  if (existing) return existing;
  const user = await repo.findUserEmail(userId);
  try {
    return await repo.createProfile({ userId, companyName: '', contactEmail: user?.email ?? null });
  } catch (error) {
    // Hai request đồng thời cùng tạo → lấy bản đã có
    if (error?.code === 'P2002') return repo.findProfileByUserId(userId);
    throw error;
  }
};

const verifiedInfoOf = (profile) =>
  profile.verifiedAt
    ? { legalName: profile.legalName, taxCode: profile.taxCode, registeredAddress: profile.registeredAddress, verifiedAt: profile.verifiedAt }
    : null;

/** Hồ sơ trả về client (khớp mock verificationMock.profileResponse) */
export const presentProfile = async (profile) => {
  const { locations, industries } = await getCatalogLookup();
  return {
    id: profile.id,
    slug: employerSlug(profile),
    version: profile.version,
    logo: presentFile(profile.logoFile),
    displayName: profile.companyName,
    employerType: EMPLOYER_TYPE_TO_API[profile.employerType],
    industries: presentIndustries(profile, industries),
    description: profile.description ?? '',
    website: profile.website ?? '',
    location: chainFromId(locations, profile.locationId),
    addressLine: profile.address ?? '',
    contactEmail: profile.contactEmail ?? '',
    contactPhone: profile.contactPhone ?? '',
    representativeName: profile.contactName ?? '',
    representativeTitle: profile.representativeTitle ?? '',
    verificationStatus: EMPLOYER_STATUS_TO_API[profile.verificationStatus],
    verifiedAt: profile.verifiedAt,
    verifiedInfo: verifiedInfoOf(profile),
  };
};

export const isProfileComplete = (profile) =>
  Boolean(
    profile.companyName &&
      profile.employerType &&
      profile.industries.length > 0 &&
      profile.locationId &&
      profile.address &&
      (profile.contactPhone || profile.contactEmail),
  );

/** GET /employer/profile */
export const getProfile = async (userId) => presentProfile(await ensureProfile(userId));

/** PUT /employer/profile { ..., version } */
export const updateProfile = async (userId, body) => {
  const profile = await ensureProfile(userId);
  if (!Number.isInteger(Number(body.version))) throw validationError({ version: 'Thiếu version' });
  if (Number(body.version) !== profile.version) throw versionConflict(profile.version);

  const fields = validateProfile(body);
  const { locations, industries } = await getCatalogLookup();

  const currentIndustryIds = profile.industries.map((x) => x.industryId);
  let industryIds = currentIndustryIds;
  if (body.industryIds !== undefined) {
    const ids = toIdList(body.industryIds);
    if (ids.some((id) => !currentIndustryIds.includes(id) && !industries.get(id)?.isActive)) {
      fields.industryIds = 'Có ngành không hợp lệ hoặc đã ngừng dùng';
    }
    // Đã chọn ngành cha thì gồm mọi ngành con → không lưu lặp
    industryIds = ids.filter((id) => !ids.includes(industries.get(id)?.parentId));
  }

  let logoFileId = profile.logoFileId;
  if (body.logo !== undefined) {
    logoFileId = toId(body.logo?.id);
    if (logoFileId && logoFileId !== profile.logoFileId) {
      const owned = await assertOwnedFiles(userId, [logoFileId], 'LOGO');
      if (!owned.has(logoFileId)) fields.logo = 'Logo không hợp lệ, vui lòng tải lại';
    }
  }
  if (Object.keys(fields).length) throw validationError(fields);

  const chain = body.location === undefined ? chainFromId(locations, profile.locationId) : normalizeChain(locations, body.location);
  const address = body.addressLine === undefined ? profile.address : trimOrNull(body.addressLine);
  const data = {
    companyName: trimText(body.displayName),
    ...(body.employerType !== undefined && { employerType: EMPLOYER_TYPE_TO_DB[body.employerType] }),
    logoFileId,
    ...(body.description !== undefined && { description: trimOrNull(body.description) }),
    ...(body.website !== undefined && { website: trimOrNull(body.website) }),
    locationId: chain.wardId ?? chain.provinceId,
    address,
    ...(body.contactEmail !== undefined && { contactEmail: trimOrNull(body.contactEmail) }),
    ...(body.contactPhone !== undefined && { contactPhone: trimOrNull(String(body.contactPhone).replace(/\s/g, '')) }),
    ...(body.representativeName !== undefined && { contactName: trimOrNull(body.representativeName) }),
    ...(body.representativeTitle !== undefined && { representativeTitle: trimOrNull(body.representativeTitle) }),
  };

  const count = await repo.updateProfileWithVersion(profile.id, profile.version, data, industryIds);
  if (!count) throw versionConflict((await repo.findProfileById(profile.id))?.version);

  if (data.locationId !== profile.locationId || address !== profile.address) {
    await repo.syncJobAddresses(profile.id, { ...chain, address });
  }
  return presentProfile(await repo.findProfileById(profile.id));
};

/** GET /employer/overview */
export const getOverview = async (userId) => {
  const profile = await ensureProfile(userId);
  const { byStatus, publishedCount } = await repo.jobStats(profile.id);
  return {
    verificationStatus: EMPLOYER_STATUS_TO_API[profile.verificationStatus],
    profileComplete: isProfileComplete(profile),
    firstJobPosted: publishedCount > 0,
    jobCounts: {
      open: byStatus.get('PUBLISHED') ?? 0,
      pending_review: byStatus.get('PENDING') ?? 0,
      changes_requested: byStatus.get('CHANGES_REQUESTED') ?? 0,
    },
  };
};

// ---------------- Trình bày yêu cầu xác minh (dùng chung với Admin) ----------------

/** Dữ liệu đã khai của một lần gửi (định dạng của wizard) */
export const requestData = (request, locations) => {
  const registeredLocation = chainFromId(locations, request.locationId);
  return {
    employerType: EMPLOYER_TYPE_TO_API[request.employerType],
    legalName: request.companyName,
    taxCode: request.taxCode ?? '',
    registeredLocation,
    addressLine: request.address ?? '',
    representativeName: request.representativeName ?? '',
    representativeTitle: request.representativeTitle ?? '',
    idNumberLast4: request.idNumberLast4 ?? '',
    registeredAddress: fullAddress(locations, request.address, registeredLocation),
  };
};

export const presentRequest = (request, locations) => ({
  id: request.id,
  employerId: request.employerProfileId,
  employerName: request.employerProfile?.companyName ?? request.companyName,
  attempt: request.attempt,
  status: REQUEST_STATUS_TO_API[request.status],
  submittedAt: request.submittedAt,
  decidedAt: request.reviewedAt,
  decisionReason: request.decisionReason,
  fixGuidance: request.fixGuidance,
  flaggedFields: Array.isArray(request.flaggedFields) ? request.flaggedFields : [],
  data: requestData(request, locations),
  ekyc: request.ekyc ?? null,
  documents: Object.fromEntries(request.documents.map((d) => [d.documentKey, presentFile(d.file)])),
});

// ---------------- Xác minh — phía NTD ----------------

/** GET /employer/verification */
export const getVerification = async (userId) => {
  const profile = await ensureProfile(userId);
  const [{ locations }, requests] = await Promise.all([getCatalogLookup(), repo.findRequestsByEmployer(profile.id)]);
  const history = requests.map((r) => presentRequest(r, locations));
  return {
    status: EMPLOYER_STATUS_TO_API[profile.verificationStatus],
    current: history[0] ?? null,
    history,
    draft: profile.verificationDraft ?? null,
    requirements: VERIFICATION_REQUIREMENTS,
    config: VERIFICATION_CONFIG,
    verifiedAt: profile.verifiedAt,
    verifiedInfo: verifiedInfoOf(profile),
  };
};

/** Chỉ giữ giấy tờ thuộc NTD; thông tin tệp lấy từ CSDL */
const ownedDocuments = async (userId, documents) => {
  const entries = Object.entries(documents && typeof documents === 'object' ? documents : {})
    .map(([key, file]) => [String(key).slice(0, 50), toId(file?.id)])
    .filter(([, id]) => id);
  const owned = await assertOwnedFiles(userId, entries.map(([, id]) => id), 'VERIFICATION_DOCUMENT');
  return Object.fromEntries(entries.filter(([, id]) => owned.has(id)).map(([key, id]) => [key, owned.get(id)]));
};

/** Không lưu số CCCD đầy đủ: chỉ giữ 4 số cuối */
const stripIdNumber = (data) => {
  const { idNumber, ...rest } = data;
  const digits = String(idNumber ?? '').replace(/\D/g, '');
  return digits.length >= 4 ? { ...rest, idNumberLast4: digits.slice(-4) } : rest;
};

const DRAFT_MAX_BYTES = 20_000;

/** PUT /employer/verification/draft { step, data } */
export const saveDraft = async (userId, body) => {
  const profile = await ensureProfile(userId);
  if (profile.verificationStatus === 'PENDING') {
    throw new ApiError(409, 'ALREADY_PENDING', 'Hồ sơ xác minh đang chờ duyệt, không sửa nháp được');
  }
  const input = body?.data && typeof body.data === 'object' && !Array.isArray(body.data) ? body.data : {};
  // Phiên eKYC (kết quả đọc CCCD, ảnh CCCD, ảnh khuôn mặt) không lưu vào nháp: mỗi lần gửi phải quét lại
  const raw = { ...input };
  delete raw.ekyc;
  const documents = await ownedDocuments(userId, raw.documents);
  const data = {
    ...stripIdNumber(raw),
    documents: Object.fromEntries(
      Object.entries(documents)
        .filter(([key]) => !EKYC_DOCUMENT_KEYS.includes(key))
        .map(([key, file]) => [key, presentFile(file)]),
    ),
  };
  if (JSON.stringify(data).length > DRAFT_MAX_BYTES) throw validationError({ data: 'Dữ liệu nháp quá lớn' });

  const draft = { step: Math.min(Math.max(Number.parseInt(body?.step, 10) || 0, 0), 10), data, savedAt: new Date().toISOString() };
  await repo.updateProfile(profile.id, { verificationDraft: draft });
  return draft;
};

/** POST /employer/verification/submit { data } (bỏ trống data = dùng bản nháp) */
export const submitVerification = async (userId, body) => {
  const profile = await ensureProfile(userId);
  if (profile.verificationStatus === 'PENDING') {
    throw new ApiError(409, 'ALREADY_PENDING', 'Hồ sơ xác minh đang chờ duyệt');
  }
  const data = body?.data ?? profile.verificationDraft?.data ?? {};
  const { fields, missingDocuments } = validateSubmission(data);

  const { locations } = await getCatalogLookup();
  const chain = normalizeChain(locations, data.registeredLocation);
  if (!fields.registeredLocation && !chain.wardId) fields.registeredLocation = 'Khu vực không hợp lệ, vui lòng chọn lại';

  // Giấy tờ phải là tệp do chính NTD tải lên với mục đích verification_document
  const required = VERIFICATION_REQUIREMENTS[data.employerType] ?? [];
  const documents = await ownedDocuments(userId, data.documents);
  for (const { key } of required) {
    if (!missingDocuments.includes(key) && !documents[key]) missingDocuments.push(key);
  }

  // eKYC: kiểm tra lại kết quả đọc CCCD + quét khuôn mặt; số CCCD đã khai phải trùng số trên thẻ
  const { fields: ekycFields, ekyc } = validateEkyc(data.ekyc, {
    representativeName: data.representativeName,
    legalName: data.legalName,
    employerType: data.employerType,
    files: documents,
  });
  Object.assign(fields, ekycFields);
  const cardId = String(data.ekyc?.front?.idNumber ?? '').replace(/\D/g, '');
  if (!fields.idNumber && cardId && trimText(data.idNumber) !== cardId) fields.idNumber = 'Số CCCD không khớp với số đọc được trên thẻ';

  if (Object.keys(fields).length || missingDocuments.length) {
    throw validationError(fields, 'Hồ sơ xác minh chưa đầy đủ', { missingDocuments });
  }

  const idDigits = trimText(data.idNumber);
  const request = await repo.createRequest({
    profileId: profile.id,
    data: {
      attempt: (await repo.countRequests(profile.id)) + 1,
      companyName: trimText(data.legalName),
      employerType: EMPLOYER_TYPE_TO_DB[data.employerType],
      taxCode: trimOrNull(data.taxCode),
      representativeName: trimText(data.representativeName),
      representativeTitle: trimOrNull(data.representativeTitle),
      idNumberLast4: idDigits ? idDigits.slice(-4) : trimText(data.idNumberLast4),
      contactPhone: profile.contactPhone,
      contactEmail: profile.contactEmail,
      locationId: chain.wardId,
      address: trimText(data.addressLine),
      ekyc,
    },
    // Chỉ lưu giấy tờ bắt buộc của loại hình đã chọn
    documents: required.map(({ key }) => ({ documentKey: key, fileId: documents[key].id })),
  });

  return { status: 'pending', current: presentRequest(request, locations) };
};
