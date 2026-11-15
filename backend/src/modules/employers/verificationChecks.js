import { FACE_CONFIG, FREE_EMAIL_DOMAINS, REQUIRED_DOCUMENTS } from '../../config/verification.js';
import { sha256 } from '../../services/secureStorage.js';
import { parseBusinessLicense } from '../../services/verification/documentParser.js';
import { compareFaces, detectFace, detectIdCardFace } from '../../services/verification/face.js';
import { readIdCardQr } from '../../services/verification/idCardQr.js';
import { analyzeImage } from '../../services/verification/imageQuality.js';
import { readText } from '../../services/verification/ocr.js';
import { lookupTaxCode } from '../../services/verification/taxLookup.js';
import { hashToken } from '../../utils/crypto.js';
import { computeIdExpiry, fromIsoDate, normalizeIdNumber, toIsoDate } from '../../utils/identityCard.js';
import { checkTaxCode, normalizeTaxCode } from '../../utils/taxCode.js';
import { companyNameSimilarity, coreCompanyName, personNameSimilarity, removeDiacritics } from '../../utils/vnText.js';
import * as employerRepository from './employer.repository.js';

/**
 * Chuỗi kiểm tra tự động xác minh nhà tuyển dụng — xác minh CẢ HAI:
 *   1. Giấy phép kinh doanh: đơn vị có thật, đang hoạt động, đúng mã số thuế và tên đã khai.
 *   2. Danh tính người đại diện: CCCD thật (QR khớp, còn hạn), là người thật (quét khuôn mặt),
 *      khuôn mặt khớp ảnh CCCD — và chính là người đại diện ghi trên giấy phép.
 *
 * Mỗi kiểm tra cho ra { key, status, message }:
 *   pass — đạt · warn — cần admin xem kỹ · fail — dấu hiệu rủi ro cao · skip — không áp dụng
 * Kiểm tra "blocking" thì từ chối ngay, người dùng phải sửa rồi gửi lại.
 * Các kiểm tra còn lại chỉ chấm mức rủi ro — admin luôn là người duyệt cuối cùng.
 */

export const DOCUMENT_FIELDS = {
  businessLicense: { type: 'BUSINESS_LICENSE', quality: 'document', label: 'Giấy phép kinh doanh' },
  idFront: { type: 'IDENTITY_CARD', quality: 'identityCard', label: 'CCCD mặt trước' },
  idBack: { type: 'IDENTITY_CARD_BACK', quality: 'identityCard', label: 'CCCD mặt sau' },
  workplacePhoto: { type: 'STORE_PHOTO', quality: 'photo', label: 'Ảnh nơi làm việc' },
};

const STEP_LABELS = { front: 'nhìn thẳng', left: 'quay sang trái', right: 'quay sang phải' };

export class CheckList {
  constructor() {
    this.items = [];
    this.blocking = [];
  }

  add(key, status, message, { blocking = false, detail } = {}) {
    this.items.push({ key, status, message, ...(detail !== undefined && { detail }) });
    if (blocking) this.blocking.push({ key, message });
  }

  get riskLevel() {
    if (this.items.some((item) => item.status === 'fail')) return 'HIGH';
    if (this.items.some((item) => item.status === 'warn')) return 'MEDIUM';
    return 'LOW';
  }
}

// ==================================================================
// Giấy tờ + chất lượng ảnh
// ==================================================================

const checkRequiredDocuments = (list, profile, files) => {
  const missing = REQUIRED_DOCUMENTS[profile.employerType].filter((field) => !files[field]);
  if (missing.length > 0) {
    list.add('documents', 'fail', `Còn thiếu: ${missing.map((f) => DOCUMENT_FIELDS[f].label).join(', ')}`, {
      blocking: true,
    });
  } else {
    list.add('documents', 'pass', 'Đã đủ giấy phép kinh doanh và CCCD hai mặt');
  }
};

const checkImageQuality = async (list, files) => {
  const qualities = {};
  let failed = false;
  for (const [field, meta] of Object.entries(DOCUMENT_FIELDS)) {
    const file = files[field];
    if (!file) continue;
    const result = await analyzeImage(file.buffer, meta.quality);
    qualities[field] = result.metrics;
    if (!result.ok) {
      failed = true;
      list.add(`quality_${field}`, 'fail', `${meta.label}: ${result.issues[0]}`, { blocking: true, detail: result.metrics });
    }
  }
  if (!failed) list.add('image_quality', 'pass', 'Ảnh giấy tờ đủ rõ để đọc');
  return qualities;
};

const checkDuplicateImages = async (list, profile, hashes) => {
  const duplicates = await employerRepository.findDocumentsByHashesFromOthers(Object.values(hashes), profile.id);
  if (duplicates.length > 0) {
    list.add('duplicate_image', 'fail', 'Có ảnh giấy tờ trùng hoàn toàn với hồ sơ của tài khoản khác', {
      detail: { otherProfiles: [...new Set(duplicates.map((d) => d.request.employerProfileId))] },
    });
  } else {
    list.add('duplicate_image', 'pass', 'Ảnh không trùng với hồ sơ của tài khoản khác');
  }
};

// ==================================================================
// 1. Giấy phép kinh doanh + mã số thuế
// ==================================================================

/** Định dạng + tra cứu MST + đối chiếu tên. Trả về kết quả tra cứu để lưu. */
const checkTaxCodeAndLookup = async (list, profile, idNumber) => {
  const taxCode = normalizeTaxCode(profile.taxCode);
  const format = checkTaxCode(taxCode);
  if (!format.valid) {
    list.add('tax_code', 'fail', format.message ?? 'Thiếu mã số thuế', { blocking: true });
    return null;
  }

  if (format.kind === 'personal') {
    // Hộ kinh doanh đăng ký từ 07/2025 dùng số định danh của chủ hộ làm MST → phải trùng CCCD người đại diện
    if (taxCode !== idNumber) {
      list.add('tax_code', 'fail', 'Mã số thuế 12 số phải trùng với số CCCD của chủ hộ kinh doanh', { blocking: true });
    } else {
      list.add('tax_code', 'pass', 'Mã số thuế hộ kinh doanh trùng số CCCD của chủ hộ');
    }
    list.add('tax_lookup', 'skip', 'Mã số thuế 12 số không tra cứu được qua dịch vụ công khai — admin đối chiếu giấy phép');
    return null;
  }

  list.add('tax_code', 'pass', 'Mã số thuế đúng định dạng và chữ số kiểm tra');
  const lookup = await lookupTaxCode(taxCode);

  if (lookup.unavailable) {
    list.add('tax_lookup', 'warn', `Chưa tra cứu được mã số thuế (${lookup.reason}) — admin cần tra cứu thủ công`);
    return null;
  }
  if (!lookup.found) {
    list.add('tax_lookup', 'fail', 'Mã số thuế không tồn tại trong dữ liệu của Cục Thuế', { blocking: true });
    return null;
  }
  if (lookup.active === false) {
    list.add('tax_lookup', 'fail', `Đơn vị không còn hoạt động theo dữ liệu thuế: "${lookup.status}"`, { blocking: true });
    return lookup;
  }
  list.add('tax_lookup', 'pass', `Tra cứu thấy: ${lookup.name}${lookup.status ? ` — ${lookup.status}` : ''}`);

  const similarity = companyNameSimilarity(profile.companyName, lookup.name);
  const percent = Math.round(similarity * 100);
  if (similarity >= 0.8) {
    list.add('tax_name_match', 'pass', `Tên đơn vị khớp với tên đăng ký thuế (${percent}%)`);
  } else if (similarity >= 0.5 || profile.employerType === 'STORE') {
    list.add('tax_name_match', 'warn', `Tên đơn vị chỉ khớp một phần với tên đăng ký thuế "${lookup.name}" (${percent}%)`);
  } else {
    list.add('tax_name_match', 'fail', `Tên đơn vị khác với tên đăng ký thuế "${lookup.name}" (${percent}%)`);
  }
  return lookup;
};

/**
 * Đọc giấy phép: phải có đúng MST đã khai, tên đơn vị, và người đại diện pháp luật / chủ hộ
 * phải là người trên CCCD — đây là bước nối "giấy phép" với "danh tính".
 * @returns {Promise<ReturnType<typeof parseBusinessLicense>|null>}
 */
const checkLicenseText = async (list, profile, body, file) => {
  const text = await readText(file.buffer);
  if (!text) {
    list.add('license_ocr', 'warn', 'Không đọc được chữ trên giấy phép — admin cần đối chiếu thủ công');
    return null;
  }
  const parsed = parseBusinessLicense(text);

  const taxCode = normalizeTaxCode(profile.taxCode);
  const base = taxCode.split('-')[0];
  if (parsed.taxCodes.some((code) => code === taxCode || code.split('-')[0] === base)) {
    list.add('license_tax_code', 'pass', 'Giấy phép có đúng mã số thuế đã khai');
  } else if (parsed.taxCodes.length > 0) {
    list.add('license_tax_code', 'fail', `Mã số trên giấy phép (${parsed.taxCodes.join(', ')}) khác mã số thuế đã khai`);
  } else {
    list.add('license_tax_code', 'warn', 'Không đọc được mã số thuế trên giấy phép — admin cần đối chiếu thủ công');
  }

  const core = coreCompanyName(profile.companyName).split(' ').filter((w) => w.length > 1);
  const normalizedText = ` ${removeDiacritics(text)} `;
  const found = core.filter((word) => normalizedText.includes(` ${word} `)).length;
  if (core.length > 0 && found / core.length >= 0.8) {
    list.add('license_name', 'pass', 'Giấy phép có tên đơn vị đã khai');
  } else {
    list.add('license_name', 'warn', 'Không tìm thấy rõ tên đơn vị trên giấy phép — admin cần đối chiếu');
  }

  if (!parsed.representative) {
    list.add('license_representative', 'warn', 'Chưa đọc được người đại diện trên giấy phép — admin cần đối chiếu với CCCD');
  } else if (personNameSimilarity(parsed.representative, body.representativeName) >= 0.85) {
    list.add('license_representative', 'pass', `Người xác minh CCCD đúng là người đại diện trên giấy phép (${parsed.representative})`);
  } else {
    list.add(
      'license_representative',
      'fail',
      `Người đại diện trên giấy phép (${parsed.representative}) khác người xác minh CCCD (${body.representativeName}) — cần giấy uỷ quyền`,
    );
  }
  return parsed;
};

// ==================================================================
// 2. CCCD
// ==================================================================

/** QR trên CCCD: số CCCD, họ tên, ngày sinh, giới tính, ngày cấp phải khớp thông tin đã khai; thẻ còn hạn */
const checkIdCard = async (list, body, idNumber, file) => {
  const qr = await readIdCardQr(file.buffer);
  if (!qr) {
    list.add('id_qr', 'warn', 'Không đọc được mã QR trên CCCD — admin cần đối chiếu thông tin trên thẻ thủ công');
  } else {
    const mismatches = [];
    if (qr.idNumber !== idNumber) mismatches.push('số CCCD');
    if (personNameSimilarity(body.representativeName, qr.fullName) < 0.85) mismatches.push(`họ tên ("${qr.fullName}")`);
    if (qr.dob && toIsoDate(qr.dob) !== body.dob) mismatches.push('ngày sinh');
    if (qr.gender && body.gender && removeDiacritics(qr.gender) !== removeDiacritics(body.gender)) mismatches.push('giới tính');
    if (qr.issuedAt && toIsoDate(qr.issuedAt) !== body.issuedAt) mismatches.push('ngày cấp');

    if (mismatches.length > 0) {
      list.add('id_qr', 'fail', `Thông tin khai không khớp với mã QR trên CCCD: ${mismatches.join(', ')}`, { blocking: true });
    } else {
      list.add('id_qr', 'pass', 'Số CCCD, họ tên, ngày sinh, giới tính, ngày cấp khớp với mã QR trên thẻ');
    }
  }

  // Hạn sử dụng: theo ngày in trên thẻ, nếu không có thì tính theo mốc tuổi 25/40/60
  const declared = fromIsoDate(body.expiresAt);
  const computed = computeIdExpiry(fromIsoDate(body.dob), fromIsoDate(body.issuedAt));
  const expiry = declared ?? computed;
  if (expiry && expiry < new Date()) {
    list.add('id_expiry', 'fail', `CCCD đã hết hạn từ ${toIsoDate(expiry)}. Vui lòng làm lại CCCD.`, { blocking: true });
  } else if (declared && computed && Math.abs(declared - computed) > 2 * 86400000) {
    list.add('id_expiry', 'warn', `Ngày hết hạn đã khai (${body.expiresAt}) khác ngày hết hạn tính theo tuổi (${toIsoDate(computed)})`);
  } else {
    list.add('id_expiry', 'pass', expiry ? `CCCD còn hạn đến ${toIsoDate(expiry)}` : 'CCCD không thời hạn');
  }
  return { qr, expiry };
};

const checkIdReuse = async (list, profile, idHash) => {
  const others = await employerRepository.countOtherProfilesWithIdHash(idHash, profile.id);
  if (others > 0) {
    list.add('id_reuse', 'warn', `CCCD này đang là người đại diện của ${others} tài khoản nhà tuyển dụng khác`);
  } else {
    list.add('id_reuse', 'pass', 'CCCD chưa được dùng cho tài khoản khác');
  }
};

// ==================================================================
// 3. Khuôn mặt — chạy ngay sau khi quét (endpoint face-check)
// ==================================================================

const validSession = (list, profile, session) => {
  if (!session || session.employerProfileId !== profile.id) {
    list.add('liveness', 'fail', 'Phiên quét khuôn mặt không hợp lệ. Vui lòng quét lại.', { blocking: true });
    return false;
  }
  if (session.usedAt || session.expiresAt < new Date()) {
    list.add('liveness', 'fail', 'Phiên quét khuôn mặt đã hết hạn. Vui lòng quét lại.', { blocking: true });
    return false;
  }
  return true;
};

const checkLiveness = async (list, session, selfies) => {
  const steps = session.steps;
  if (selfies.length !== steps.length) {
    list.add('liveness', 'fail', `Cần đủ ${steps.length} ảnh quét khuôn mặt`, { blocking: true });
    return null;
  }
  if (new Set(selfies.map((file) => sha256(file.buffer))).size !== selfies.length) {
    list.add('liveness', 'fail', 'Các ảnh quét bị trùng nhau. Vui lòng quét lại bằng camera.', { blocking: true });
    return null;
  }

  const faces = [];
  for (const [index, step] of steps.entries()) {
    const label = `Bước ${index + 1} (${STEP_LABELS[step]})`;
    const quality = await analyzeImage(selfies[index].buffer, 'selfie');
    if (!quality.ok) {
      list.add('liveness', 'fail', `${label}: ${quality.issues[0]}`, { blocking: true });
      return null;
    }
    const { count, face } = await detectFace(selfies[index].buffer);
    if (!face) {
      list.add('liveness', 'fail', `${label}: không thấy khuôn mặt. Hãy để mặt vừa khung hình, đủ sáng.`, { blocking: true });
      return null;
    }
    if (count > 1) {
      list.add('liveness', 'fail', `${label}: có nhiều người trong khung hình`, { blocking: true });
      return null;
    }
    if (face.pose !== step) {
      list.add('liveness', 'fail', `${label}: chưa đúng động tác. Vui lòng quét lại và làm theo hướng dẫn.`, {
        blocking: true,
        detail: { expected: step, yaw: face.yaw },
      });
      return null;
    }
    faces.push({ step, ...face });
  }

  for (let i = 1; i < faces.length; i += 1) {
    if (compareFaces(faces[0].descriptor, faces[i].descriptor).distance > FACE_CONFIG.reviewDistance + 0.05) {
      list.add('liveness', 'fail', 'Các ảnh quét không phải cùng một người', { blocking: true });
      return null;
    }
  }

  list.add('liveness', 'pass', 'Quét khuôn mặt đúng các động tác yêu cầu, cùng một người thật');
  return faces;
};

/**
 * Xác thực khuôn mặt: người thật (động tác ngẫu nhiên) + khớp ảnh chân dung trên CCCD.
 * @returns {Promise<{ list: CheckList, verdict: 'match'|'review'|'mismatch'|null, similarity: number|null, distance: number|null }>}
 */
export const runFaceChecks = async ({ profile, session, idFront, selfies }) => {
  const list = new CheckList();
  const result = { list, verdict: null, similarity: null, distance: null };
  if (!validSession(list, profile, session)) return result;
  if (!idFront) {
    list.add('face_match', 'fail', 'Vui lòng tải ảnh CCCD mặt trước trước khi quét khuôn mặt', { blocking: true });
    return result;
  }

  const idFace = await detectIdCardFace(idFront.buffer);
  if (!idFace.face) {
    list.add('face_match', 'fail', 'Không thấy ảnh chân dung trên CCCD mặt trước. Hãy chụp rõ, không che ảnh.', {
      blocking: true,
    });
    return result;
  }

  const faces = await checkLiveness(list, session, selfies);
  if (!faces) return result;

  const front = faces.find((face) => face.step === 'front') ?? faces[0];
  const match = compareFaces(front.descriptor, idFace.face.descriptor);
  Object.assign(result, { verdict: match.verdict, similarity: match.similarity, distance: match.distance });
  const detail = { distance: match.distance, similarity: match.similarity };

  if (match.verdict === 'match') {
    list.add('face_match', 'pass', `Khuôn mặt khớp với ảnh trên CCCD (${match.similarity}%)`, { detail });
  } else if (match.verdict === 'review') {
    list.add('face_match', 'warn', `Khuôn mặt chỉ khớp một phần với ảnh CCCD (${match.similarity}%) — admin cần xem kỹ`, {
      detail,
    });
  } else {
    list.add('face_match', 'fail', 'Khuôn mặt không khớp với ảnh trên CCCD', { blocking: true, detail });
  }
  return result;
};

/**
 * Khi gửi hồ sơ: dùng lại kết quả xác thực khuôn mặt đã lưu trong phiên,
 * với điều kiện ảnh CCCD mặt trước và ảnh quét gửi lên đúng là các ảnh đã xác thực.
 */
const applyFaceResult = (list, profile, session, files) => {
  if (!validSession(list, profile, session)) return null;
  const stored = session.faceCheckedAt ? session.faceResult : null;
  if (!stored) {
    list.add('liveness', 'fail', 'Bạn chưa xác thực khuôn mặt. Vui lòng quét khuôn mặt.', { blocking: true });
    return null;
  }
  const sameImages =
    stored.idFrontHash === sha256(files.idFront.buffer) &&
    files.selfies.length === stored.selfieHashes.length &&
    files.selfies.every((file, i) => sha256(file.buffer) === stored.selfieHashes[i]);
  if (!sameImages) {
    list.add('liveness', 'fail', 'Ảnh CCCD hoặc ảnh khuôn mặt đã thay đổi sau khi xác thực. Vui lòng quét lại.', {
      blocking: true,
    });
    return null;
  }
  for (const item of stored.checks) list.add(item.key, item.status, item.message, { detail: item.detail });
  return stored.similarity;
};

const checkContactEmail = (list, profile) => {
  const domain = profile.contactEmail?.split('@')[1]?.toLowerCase();
  if (!domain) return;
  if (FREE_EMAIL_DOMAINS.includes(domain)) {
    list.add('email_domain', 'skip', 'Email liên hệ dùng dịch vụ miễn phí');
    return;
  }
  let websiteHost = '';
  try {
    websiteHost = profile.website ? new URL(profile.website).hostname.replace(/^www\./, '') : '';
  } catch {
    websiteHost = '';
  }
  const sameAsWebsite = websiteHost && (websiteHost === domain || websiteHost.endsWith(`.${domain}`));
  list.add(
    'email_domain',
    'pass',
    sameAsWebsite ? `Email liên hệ cùng tên miền với website (${domain})` : `Email liên hệ dùng tên miền riêng (${domain})`,
  );
};

// ==================================================================

/**
 * Chạy toàn bộ kiểm tra khi gửi hồ sơ.
 * @param {object} args
 * @param {object} args.profile  EmployerProfile (bản ghi CSDL)
 * @param {object} args.body     Dữ liệu form đã qua submitValidation
 * @param {object} args.files    { businessLicense, idFront, idBack, workplacePhoto?, selfies: File[] }
 * @param {object|null} args.session VerificationLivenessSession (đã xác thực khuôn mặt)
 */
export const runVerificationChecks = async ({ profile, body, files, session }) => {
  const list = new CheckList();
  const idNumber = normalizeIdNumber(body.idNumber);
  const result = {
    list,
    qualities: {},
    hashes: {},
    taxLookup: null,
    license: null,
    expiry: null,
    faceMatchScore: null,
    idHash: hashToken(idNumber),
  };

  checkRequiredDocuments(list, profile, files);
  if (list.blocking.length) return result;

  result.qualities = await checkImageQuality(list, files);
  if (list.blocking.length) return result;

  for (const field of Object.keys(DOCUMENT_FIELDS)) {
    if (files[field]) result.hashes[field] = sha256(files[field].buffer);
  }

  result.faceMatchScore = applyFaceResult(list, profile, session, files);
  if (list.blocking.length) return result;

  await checkDuplicateImages(list, profile, result.hashes);
  result.taxLookup = await checkTaxCodeAndLookup(list, profile, idNumber);
  result.expiry = (await checkIdCard(list, body, idNumber, files.idFront)).expiry;
  await checkIdReuse(list, profile, result.idHash);
  if (list.blocking.length) return result;

  result.license = await checkLicenseText(list, profile, body, files.businessLicense);
  checkContactEmail(list, profile);
  return result;
};
