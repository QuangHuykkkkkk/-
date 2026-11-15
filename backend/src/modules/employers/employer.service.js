import crypto from 'node:crypto';
import { FACE_CONFIG, FACE_RESULT_TTL_MINUTES, REQUIRED_DOCUMENTS } from '../../config/verification.js';
import { removeFile, saveEncrypted, sha256 } from '../../services/secureStorage.js';
import { parseBusinessLicense, parseIdBack, parseIdFront } from '../../services/verification/documentParser.js';
import { detectIdCardFace } from '../../services/verification/face.js';
import { readIdCardQr } from '../../services/verification/idCardQr.js';
import { analyzeImage } from '../../services/verification/imageQuality.js';
import { readText } from '../../services/verification/ocr.js';
import { lookupTaxCode } from '../../services/verification/taxLookup.js';
import ApiError from '../../utils/ApiError.js';
import { fromIsoDate, normalizeIdNumber, toIsoDate } from '../../utils/identityCard.js';
import { checkTaxCode, normalizeTaxCode } from '../../utils/taxCode.js';
import * as employerRepository from './employer.repository.js';
import { DOCUMENT_FIELDS, runFaceChecks, runVerificationChecks } from './verificationChecks.js';

const HOUR = 60 * 60 * 1000;

/** Trạng thái xác minh trong API (khớp StatusBadge domain "verification" phía frontend) */
const STATUS_TO_API = { UNVERIFIED: 'not_submitted', PENDING: 'pending', VERIFIED: 'verified', REJECTED: 'rejected' };

const str = (value) => (typeof value === 'string' ? value.trim() : '');
const orNull = (value) => str(value) || null;

export const toPublicProfile = (profile) =>
  profile && {
    id: profile.id,
    companyName: profile.companyName,
    employerType: profile.employerType.toLowerCase(),
    taxCode: profile.taxCode,
    website: profile.website,
    description: profile.description,
    companySize: profile.companySize,
    contactName: profile.contactName,
    contactPhone: profile.contactPhone,
    contactEmail: profile.contactEmail,
    address: profile.address,
    verificationStatus: STATUS_TO_API[profile.verificationStatus],
    verifiedAt: profile.verifiedAt,
    updatedAt: profile.updatedAt,
  };

const requireProfile = async (userId) => {
  const profile = await employerRepository.findProfileByUserId(userId);
  if (!profile) {
    throw new ApiError(409, 'PROFILE_REQUIRED', 'Vui lòng hoàn thiện hồ sơ đơn vị trước khi xác minh');
  }
  return profile;
};

const assertCanSubmit = (profile) => {
  if (profile.verificationStatus === 'PENDING') {
    throw new ApiError(409, 'VERIFICATION_PENDING', 'Hồ sơ xác minh đang chờ duyệt');
  }
  if (profile.verificationStatus === 'VERIFIED') {
    throw new ApiError(409, 'ALREADY_VERIFIED', 'Đơn vị đã được xác minh');
  }
};

// ------------------------------------------------------------------
// Hồ sơ đơn vị
// ------------------------------------------------------------------

/** GET /employers/me/profile → { profile } (null nếu chưa tạo) */
export const getProfile = async (userId) => ({
  profile: toPublicProfile(await employerRepository.findProfileByUserId(userId)),
});

/**
 * PUT /employers/me/profile → { profile, verificationReset }
 * - Đang chờ duyệt: không cho sửa tên / loại / MST (thông tin đang được xét).
 * - Đã xác minh mà sửa tên / loại / MST → mất xác minh, phải xác minh lại.
 */
export const updateProfile = async (userId, body) => {
  const data = {
    companyName: str(body.companyName),
    employerType: body.employerType.toUpperCase(),
    taxCode: normalizeTaxCode(body.taxCode) || null,
    website: orNull(body.website),
    description: orNull(body.description),
    companySize: orNull(body.companySize),
    contactName: str(body.contactName),
    contactPhone: str(body.contactPhone).replace(/[\s.]/g, ''),
    contactEmail: orNull(body.contactEmail)?.toLowerCase() ?? null,
    address: str(body.address),
  };

  const current = await employerRepository.findProfileByUserId(userId);
  const identityChanged =
    current &&
    (current.companyName !== data.companyName ||
      current.employerType !== data.employerType ||
      (current.taxCode ?? null) !== data.taxCode);

  if (identityChanged && current.verificationStatus === 'PENDING') {
    throw new ApiError(
      409,
      'VERIFICATION_PENDING',
      'Không thể sửa tên, loại hình hoặc mã số thuế khi hồ sơ xác minh đang chờ duyệt',
    );
  }

  const verificationReset = Boolean(identityChanged && current.verificationStatus === 'VERIFIED');
  if (verificationReset) {
    data.verificationStatus = 'UNVERIFIED';
    data.verifiedAt = null;
  }

  let saved;
  try {
    saved = current
      ? await employerRepository.updateProfile(current.id, data)
      : await employerRepository.createProfile(userId, data);
  } catch (error) {
    if (error.code === 'P2002') {
      throw new ApiError(409, 'TAX_CODE_TAKEN', 'Mã số thuế này đã được một tài khoản khác đăng ký', {}, {
        taxCode: 'Mã số thuế này đã được một tài khoản khác đăng ký. Nếu đây là đơn vị của bạn, hãy liên hệ hỗ trợ.',
      });
    }
    throw error;
  }

  if (verificationReset) {
    await employerRepository.createNotification({
      userId,
      type: 'EMPLOYER_VERIFICATION',
      title: 'Cần xác minh lại đơn vị',
      content: 'Bạn đã thay đổi tên, loại hình hoặc mã số thuế nên đơn vị cần được xác minh lại.',
      link: '/ntd/xac-minh',
    });
  }

  return { profile: toPublicProfile(saved), verificationReset };
};

// ------------------------------------------------------------------
// Xác minh
// ------------------------------------------------------------------

/** GET /employers/me/verification */
export const getVerification = async (userId) => {
  const profile = await employerRepository.findProfileByUserId(userId);
  if (!profile) {
    return { status: 'not_submitted', profileComplete: false, requiredDocuments: [], latestRequest: null };
  }
  const latest = await employerRepository.findLatestRequest(profile.id);
  return {
    status: STATUS_TO_API[profile.verificationStatus],
    verifiedAt: profile.verifiedAt,
    profileComplete: true,
    employerType: profile.employerType.toLowerCase(),
    requiredDocuments: REQUIRED_DOCUMENTS[profile.employerType],
    latestRequest: latest && {
      id: latest.id,
      status: latest.status.toLowerCase(),
      submittedAt: latest.submittedAt,
      reviewedAt: latest.reviewedAt,
      rejectionReason: latest.rejectionReason,
    },
  };
};

const shuffle = (items) => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

/** POST /employers/me/verification/liveness → { token, steps, expiresAt } */
export const startLiveness = async (userId) => {
  const profile = await requireProfile(userId);
  assertCanSubmit(profile);

  const used = await employerRepository.countLivenessSessionsSince(profile.id, new Date(Date.now() - 24 * HOUR));
  if (used >= FACE_CONFIG.maxLivenessSessionsPerDay) {
    throw new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Bạn đã quét khuôn mặt quá nhiều lần hôm nay. Vui lòng thử lại vào ngày mai.');
  }

  const session = await employerRepository.createLivenessSession({
    employerProfileId: profile.id,
    token: crypto.randomBytes(24).toString('hex'),
    steps: shuffle(['front', 'left', 'right']),
    expiresAt: new Date(Date.now() + FACE_CONFIG.livenessTtlSeconds * 1000),
  });
  return { token: session.token, steps: session.steps, expiresAt: session.expiresAt };
};

// Giới hạn kiểm tra ảnh nhanh: 30 lần / 10 phút / tài khoản (OCR và nhận diện khá nặng)
const checkImageHits = new Map();
const throttleCheckImage = (userId) => {
  const now = Date.now();
  const hits = (checkImageHits.get(userId) ?? []).filter((time) => now - time < 10 * 60 * 1000);
  if (hits.length >= 30) {
    throw new ApiError(429, 'TOO_MANY_REQUESTS', 'Bạn kiểm tra ảnh quá nhiều lần. Vui lòng chờ vài phút.');
  }
  hits.push(now);
  checkImageHits.set(userId, hits);
};

/** Giấy phép: đọc MST, tên, địa chỉ, người đại diện + tra cứu MST trong hồ sơ để người dùng thấy ngay */
const extractLicense = async (profile, file, result) => {
  const text = await readText(file.buffer);
  const parsed = text ? parseBusinessLicense(text) : { taxCodes: [], companyName: null, address: null, representative: null };
  const taxCode = normalizeTaxCode(profile.taxCode);
  const base = taxCode.split('-')[0];

  let taxLookup = null;
  if (checkTaxCode(taxCode).kind === 'enterprise' || checkTaxCode(taxCode).kind === 'branch') {
    const lookup = await lookupTaxCode(taxCode);
    taxLookup = lookup.unavailable
      ? { unavailable: true }
      : { found: lookup.found, name: lookup.name ?? null, address: lookup.address ?? null, status: lookup.status ?? null, active: lookup.active ?? null };
  }

  result.extracted = {
    ...parsed,
    profileTaxCode: profile.taxCode,
    taxCodeMatches: parsed.taxCodes.some((code) => code.split('-')[0] === base),
    taxLookup,
  };

  if (!text || parsed.taxCodes.length === 0) {
    result.warnings.push('Chưa đọc được mã số thuế trên ảnh. Hãy chụp thẳng, rõ phần "Mã số doanh nghiệp / Mã số thuế".');
  } else if (!result.extracted.taxCodeMatches) {
    result.warnings.push(`Mã số đọc được (${parsed.taxCodes.join(', ')}) khác mã số thuế trong hồ sơ (${profile.taxCode}).`);
  }
  if (taxLookup && taxLookup.found === false) result.issues.push('Mã số thuế trong hồ sơ không tồn tại trong dữ liệu Cục Thuế.');
  if (taxLookup?.active === false) result.issues.push(`Đơn vị không còn hoạt động theo dữ liệu thuế: "${taxLookup.status}".`);
  if (result.issues.length) result.ok = false;
};

/** CCCD mặt trước: QR (chính xác) + OCR (quê quán, ngày hết hạn…) + có ảnh chân dung */
const extractIdFront = async (file, result) => {
  const [qr, face, text] = await Promise.all([readIdCardQr(file.buffer), detectIdCardFace(file.buffer), readText(file.buffer)]);
  const ocr = text ? parseIdFront(text) : {};
  if (!face.face) {
    result.ok = false;
    result.issues.push('Không thấy ảnh chân dung trên CCCD. Hãy chụp mặt trước, không che ảnh.');
  }
  // Ưu tiên dữ liệu QR; OCR bổ sung các trường QR không có
  result.extracted = {
    qrRead: Boolean(qr),
    idNumber: qr?.idNumber ?? ocr.idNumber ?? null,
    fullName: qr?.fullName?.toUpperCase() ?? ocr.fullName ?? null,
    dob: toIsoDate(qr?.dob) ?? ocr.dob ?? null,
    gender: qr?.gender ?? ocr.gender ?? null,
    hometown: ocr.hometown ?? null,
    residence: qr?.address ?? ocr.residence ?? null,
    issuedAt: toIsoDate(qr?.issuedAt),
    expiresAt: ocr.expiresAt ?? null,
    noExpiry: ocr.noExpiry ?? false,
  };
  if (!qr) result.warnings.push('Chưa đọc được mã QR trên thẻ. Hãy kiểm tra kỹ các thông tin được điền và sửa nếu sai.');
};

/** CCCD mặt sau: ngày cấp, nơi cấp (+ nơi cư trú, nơi đăng ký khai sinh với thẻ căn cước mới) */
const extractIdBack = async (file, result) => {
  const text = await readText(file.buffer);
  result.extracted = text ? parseIdBack(text) : {};
  if (!text || !result.extracted.issuedAt) {
    result.warnings.push('Chưa đọc được ngày cấp trên mặt sau. Vui lòng tự nhập.');
  }
};

/**
 * POST /employers/me/verification/check-image — kiểm tra nhanh một ảnh ngay khi người dùng chọn file.
 * Không lưu file. Trả về lỗi chất lượng + thông tin đọc được để điền sẵn form.
 */
export const checkImage = async (userId, kind, file) => {
  if (!file) throw new ApiError(400, 'VALIDATION_ERROR', 'Vui lòng chọn ảnh', {}, { file: 'Vui lòng chọn ảnh' });
  const profile = await requireProfile(userId);
  throttleCheckImage(userId);

  const quality = await analyzeImage(file.buffer, DOCUMENT_FIELDS[kind].quality);
  const result = { ok: quality.ok, issues: [...quality.issues], warnings: [], metrics: quality.metrics, extracted: {} };
  if (!quality.ok) return result;

  if (kind === 'businessLicense') await extractLicense(profile, file, result);
  if (kind === 'idFront') await extractIdFront(file, result);
  if (kind === 'idBack') await extractIdBack(file, result);
  return result;
};

/**
 * POST /employers/me/verification/face-check — xác thực khuôn mặt ngay sau khi quét:
 * người thật (đúng động tác) + khớp ảnh trên CCCD mặt trước.
 * Thành công → lưu kết quả vào phiên (dùng lại khi gửi hồ sơ), gia hạn phiên 15 phút.
 * Thất bại → phiên bị huỷ, phải quét lại.
 */
export const faceCheck = async (userId, token, files) => {
  const profile = await requireProfile(userId);
  assertCanSubmit(profile);
  const session = await employerRepository.findLivenessSession(String(token));
  if (session?.faceCheckedAt) {
    throw new ApiError(409, 'FACE_ALREADY_CHECKED', 'Phiên quét này đã được xác thực. Vui lòng quét lại nếu muốn thử lần nữa.');
  }

  const { list, verdict, similarity, distance } = await runFaceChecks({
    profile,
    session,
    idFront: files.idFront,
    selfies: files.selfies,
  });

  if (list.blocking.length > 0) {
    if (session && session.employerProfileId === profile.id) await employerRepository.consumeLivenessSession(session.id);
    throw new ApiError(422, 'FACE_CHECK_FAILED', list.blocking[0].message, { issues: list.blocking });
  }

  const expiresAt = new Date(Date.now() + FACE_RESULT_TTL_MINUTES * 60 * 1000);
  await employerRepository.saveFaceResult(session.id, {
    faceCheckedAt: new Date(),
    expiresAt,
    faceResult: {
      verdict,
      similarity,
      distance,
      idFrontHash: sha256(files.idFront.buffer),
      selfieHashes: files.selfies.map((file) => sha256(file.buffer)),
      checks: list.items,
    },
  });
  return { status: verdict, similarity, expiresAt };
};

/**
 * POST /employers/me/verification — gửi hồ sơ xác minh.
 * Kiểm tra tự động trước; lỗi chặn → 422 kèm danh sách cần sửa, không lưu file nào.
 */
export const submitVerification = async (userId, body, files) => {
  const profile = await requireProfile(userId);
  assertCanSubmit(profile);

  const session = await employerRepository.findLivenessSession(String(body.livenessToken));
  const { list, qualities, hashes, taxLookup, license, expiry, faceMatchScore, idHash } = await runVerificationChecks({
    profile,
    body,
    files,
    session,
  });

  // Mỗi phiên quét chỉ dùng một lần, kể cả khi kiểm tra thất bại (buộc quét lại)
  if (session && session.employerProfileId === profile.id) await employerRepository.consumeLivenessSession(session.id);

  if (list.blocking.length > 0) {
    throw new ApiError(422, 'VERIFICATION_CHECK_FAILED', list.blocking[0].message, { issues: list.blocking });
  }

  // Lưu file đã mã hoá. Lỗi giữa chừng → xoá các file đã ghi.
  const saved = [];
  try {
    for (const [field, meta] of Object.entries(DOCUMENT_FIELDS)) {
      const file = files[field];
      if (!file) continue;
      saved.push({
        documentType: meta.type,
        fileUrl: await saveEncrypted(file.buffer),
        fileName: `${field}${file.mimetype === 'image/png' ? '.png' : file.mimetype === 'image/webp' ? '.webp' : '.jpg'}`,
        mimeType: file.mimetype,
        fileSize: file.size,
        sha256: hashes[field],
        quality: qualities[field] ?? null,
      });
    }
    for (const [index, file] of files.selfies.entries()) {
      saved.push({
        documentType: 'FACE_SELFIE',
        fileUrl: await saveEncrypted(file.buffer),
        fileName: `selfie-${index + 1}-${session.steps[index]}.jpg`,
        mimeType: file.mimetype,
        fileSize: file.size,
      });
    }

    const idNumber = normalizeIdNumber(body.idNumber);
    const created = await employerRepository.createVerificationRequest({
      profileId: profile.id,
      request: {
        companyName: profile.companyName,
        employerType: profile.employerType,
        taxCode: profile.taxCode,
        representativeName: str(body.representativeName),
        representativeIdHash: idHash,
        representativeIdLast4: idNumber.slice(-4),
        representativeDob: fromIsoDate(body.dob),
        representativeGender: str(body.gender),
        representativeHometown: str(body.hometown),
        representativeAddress: str(body.residence),
        idIssuedAt: fromIsoDate(body.issuedAt),
        idIssuedBy: orNull(body.issuedBy),
        idExpiresAt: expiry,
        licenseRepresentative: license?.representative ?? null,
        consentAt: new Date(),
        contactPhone: profile.contactPhone,
        contactEmail: profile.contactEmail,
        address: profile.address,
        note: orNull(body.note),
        riskLevel: list.riskLevel,
        checks: list.items,
        faceMatchScore,
        taxLookupName: taxLookup?.name ?? null,
        taxLookupAddress: taxLookup?.address ?? null,
        taxLookupStatus: taxLookup?.status ?? null,
      },
      documents: saved,
      adminNotification: {
        title: 'Hồ sơ xác minh mới',
        content: `${profile.companyName} vừa gửi hồ sơ xác minh (rủi ro: ${list.riskLevel.toLowerCase()}).`,
      },
    });

    return { requestId: created.id, status: 'pending' };
  } catch (error) {
    await Promise.all(saved.map((doc) => removeFile(doc.fileUrl).catch(() => {})));
    throw error;
  }
};
