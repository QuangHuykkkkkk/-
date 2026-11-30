import {
  EKYC_CHALLENGES,
  EKYC_FACE_MAX_DISTANCE,
  EKYC_IMAGE_MAX_BYTES,
  EKYC_IMAGE_TYPES,
  EKYC_MIN_AGE,
  EKYC_MIN_CHALLENGES,
} from '../../config/verification.js';
import { ageAt, checkIdNumber, isExpired, NO_EXPIRY, normalizeName, parseDmy, todayUtc } from '../../utils/cccd.js';

/**
 * Bước "Xác thực CCCD" (eKYC): đọc QR/OCR mặt trước + mặt sau, quét khuôn mặt có liveness (quay trái/phải/lên/xuống)
 * và so khớp với ảnh trên CCCD — chạy ở trình duyệt. Server không tin kết quả client một cách mù quáng:
 * kiểm tra lại số CCCD với ngày sinh/giới tính, tuổi, hạn thẻ, họ tên khớp người đại diện, ảnh đúng loại/dung lượng.
 * Admin vẫn là người quyết định cuối cùng (xem ảnh CCCD + ảnh khuôn mặt cạnh nhau).
 */

const text = (value, max) => (typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, max) : '');

const FRONT_FIELDS = ['idNumber', 'fullName', 'dateOfBirth', 'gender', 'nationality', 'placeOfOrigin', 'placeOfResidence', 'expiryDate'];
const BACK_FIELDS = ['issueDate', 'issuedBy'];
const EDITABLE_FIELDS = new Set([...FRONT_FIELDS, ...BACK_FIELDS]);

const ID_ERRORS = {
  format: 'Số CCCD gồm 12 chữ số',
  province: 'Số CCCD có mã tỉnh không hợp lệ',
  birthYear: 'Số CCCD không khớp với năm sinh',
  gender: 'Số CCCD không khớp với giới tính',
};

/**
 * @param {object} raw            data.ekyc từ client
 * @param {object} context
 * @param {string} context.representativeName
 * @param {string} context.legalName
 * @param {string} context.employerType
 * @param {Record<string, { mimeType: string, sizeBytes: number }>} context.files  id_front / id_back / face_photo đã xác nhận thuộc NTD
 * @returns {{ fields: Record<string, string>, ekyc: object|null }}
 */
export const validateEkyc = (raw, { representativeName, legalName, employerType, files }) => {
  const fields = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { fields: { ekyc: 'Vui lòng hoàn thành bước xác thực CCCD' }, ekyc: null };
  }
  const front = raw.front ?? {};
  const back = raw.back ?? {};
  const face = raw.face ?? {};

  const info = {
    idNumber: String(front.idNumber ?? '').replace(/\D/g, ''),
    fullName: text(front.fullName, 100),
    dateOfBirth: text(front.dateOfBirth, 10),
    gender: text(front.gender, 5),
    nationality: text(front.nationality, 50) || 'Việt Nam',
    placeOfOrigin: text(front.placeOfOrigin, 255),
    placeOfResidence: text(front.placeOfResidence, 255),
    expiryDate: text(front.expiryDate, 20),
    issueDate: text(back.issueDate, 10),
    issuedBy: text(back.issuedBy, 200),
  };

  // ---- Mặt trước ----
  const idChecks = checkIdNumber(info.idNumber, info);
  const failedId = idChecks.find((c) => !c.passed);
  if (failedId) fields['ekyc.idNumber'] = ID_ERRORS[failedId.key];

  if (!info.fullName) fields['ekyc.fullName'] = 'Chưa đọc được họ tên trên CCCD';
  else if (normalizeName(info.fullName) !== normalizeName(representativeName)) {
    fields['ekyc.fullName'] = 'Họ tên trên CCCD không khớp với họ tên người đại diện đã khai';
  } else if (employerType === 'individual' && normalizeName(info.fullName) !== normalizeName(legalName)) {
    fields['ekyc.fullName'] = 'Cá nhân: tên pháp lý phải đúng họ tên trên CCCD';
  }

  const dob = parseDmy(info.dateOfBirth);
  if (!dob) fields['ekyc.dateOfBirth'] = 'Ngày sinh phải có dạng dd/mm/yyyy';
  else if (ageAt(dob) < EKYC_MIN_AGE) fields['ekyc.dateOfBirth'] = `Người đại diện phải đủ ${EKYC_MIN_AGE} tuổi`;

  if (!['Nam', 'Nữ'].includes(info.gender)) fields['ekyc.gender'] = 'Giới tính phải là Nam hoặc Nữ';
  if (!info.placeOfResidence) fields['ekyc.placeOfResidence'] = 'Chưa có nơi thường trú';

  if (info.expiryDate !== NO_EXPIRY && !parseDmy(info.expiryDate)) {
    fields['ekyc.expiryDate'] = `Ngày hết hạn phải có dạng dd/mm/yyyy hoặc "${NO_EXPIRY}"`;
  } else if (isExpired(info.expiryDate)) {
    fields['ekyc.expiryDate'] = 'CCCD đã hết hạn';
  }

  // ---- Mặt sau ----
  const issued = parseDmy(info.issueDate);
  if (!issued) fields['ekyc.issueDate'] = 'Ngày cấp phải có dạng dd/mm/yyyy';
  else if (issued > todayUtc()) fields['ekyc.issueDate'] = 'Ngày cấp không được sau hôm nay';
  else if (dob && issued <= dob) fields['ekyc.issueDate'] = 'Ngày cấp phải sau ngày sinh';
  if (!info.issuedBy) fields['ekyc.issuedBy'] = 'Chưa có nơi cấp';

  // ---- Khuôn mặt ----
  const challenges = [...new Set(Array.isArray(face.challenges) ? face.challenges.map(String) : [])].filter((c) =>
    EKYC_CHALLENGES.includes(c),
  );
  const distance = Number(face.distance);
  if (face.livenessPassed !== true || challenges.length < EKYC_MIN_CHALLENGES) {
    fields['ekyc.face'] = 'Chưa hoàn thành quét khuôn mặt (quay trái, phải, lên, xuống)';
  } else if (!Number.isFinite(distance) || distance < 0 || distance > EKYC_FACE_MAX_DISTANCE || face.matched !== true) {
    fields['ekyc.face'] = 'Khuôn mặt không khớp với ảnh trên CCCD';
  }

  // ---- Ảnh ----
  for (const [key, label] of [['id_front', 'Ảnh CCCD mặt trước'], ['id_back', 'Ảnh CCCD mặt sau'], ['face_photo', 'Ảnh khuôn mặt']]) {
    const file = files[key];
    if (!file) continue; // thiếu tệp → báo ở missingDocuments
    if (!EKYC_IMAGE_TYPES.includes(file.mimeType)) fields[`documents.${key}`] = `${label} phải là ảnh JPG hoặc PNG`;
    else if (file.sizeBytes > EKYC_IMAGE_MAX_BYTES) fields[`documents.${key}`] = `${label} tối đa 1 MB`;
  }

  if (Object.keys(fields).length) return { fields, ekyc: null };

  const manualEdits = (Array.isArray(raw.manualEdits) ? raw.manualEdits : []).map(String).filter((k) => EDITABLE_FIELDS.has(k));
  const { idNumber, ...stored } = info;
  return {
    fields,
    ekyc: {
      ...stored,
      idNumberLast4: idNumber.slice(-4),
      sources: { qr: raw.sources?.qr === true, ocr: raw.sources?.ocr === true },
      manualEdits: [...new Set(manualEdits)],
      face: {
        livenessPassed: true,
        challenges,
        distance: Math.round(distance * 1000) / 1000,
        threshold: EKYC_FACE_MAX_DISTANCE,
        matched: true,
        completedAt: typeof face.completedAt === 'string' ? face.completedAt.slice(0, 40) : null,
      },
      checks: [
        ...idChecks.filter((c) => c.key !== 'format'),
        { key: 'age', label: `Đủ ${EKYC_MIN_AGE} tuổi`, passed: true, detail: `${ageAt(dob)} tuổi` },
        { key: 'expiry', label: 'CCCD còn hạn', passed: true, detail: info.expiryDate },
        { key: 'name', label: 'Họ tên khớp người đại diện', passed: true },
        { key: 'liveness', label: 'Người thật (quay trái, phải, lên, xuống)', passed: true },
        { key: 'faceMatch', label: 'Khuôn mặt khớp ảnh CCCD', passed: true, detail: `Khoảng cách ${distance.toFixed(3)} (ngưỡng ${EKYC_FACE_MAX_DISTANCE})` },
      ],
      checkedAt: new Date().toISOString(),
    },
  };
};
