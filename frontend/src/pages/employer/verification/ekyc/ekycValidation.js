import { ageAt, checkIdNumber, isExpired, MIN_AGE, NO_EXPIRY, normalizeName, parseDmy, todayUtc } from './cccd';

/** Khớp backend config/verification.js */
export const EKYC_DOCUMENT_KEYS = ['id_front', 'id_back', 'face_photo'];
export const EKYC_CHALLENGES = ['left', 'right', 'up', 'down'];
export const FACE_MAX_DISTANCE = 0.6;

export const emptyEkyc = () => ({
  front: {},
  back: {},
  sources: {},
  fieldSources: {},
  manualEdits: [],
  scans: {},
  face: null,
});

/**
 * Danh sách kiểm tra tự động (hiện cho NTD, khớp những gì server kiểm tra lại).
 * @returns {{ key: string, label: string, passed: boolean|null, detail?: string }[]}  passed = null: chưa đủ dữ liệu
 */
export const buildChecks = (ekyc, { representativeName }) => {
  const front = ekyc?.front ?? {};
  const checks = front.idNumber
    ? checkIdNumber(front.idNumber, front).filter((c) => c.key !== 'format' || !c.passed)
    : [{ key: 'province', label: 'Mã tỉnh nơi đăng ký khai sinh hợp lệ', passed: null }];

  const dob = parseDmy(front.dateOfBirth);
  checks.push({
    key: 'age',
    label: `Đủ ${MIN_AGE} tuổi`,
    passed: dob ? ageAt(dob) >= MIN_AGE : null,
    detail: dob ? `${ageAt(dob)} tuổi` : undefined,
  });
  checks.push({
    key: 'expiry',
    label: 'CCCD còn hạn',
    passed: front.expiryDate ? !isExpired(front.expiryDate) : null,
    detail: front.expiryDate || undefined,
  });
  checks.push({
    key: 'name',
    label: 'Họ tên khớp người đại diện đã khai',
    passed: front.fullName ? normalizeName(front.fullName) === normalizeName(representativeName) : null,
  });

  const readings = ekyc?.idReadings ?? [];
  const frontId = readings.find((r) => r.side === 'front')?.value;
  const backId = readings.find((r) => r.side === 'back')?.value;
  if (frontId && backId) {
    checks.push({ key: 'sameCard', label: 'Mặt trước và mặt sau cùng một thẻ', passed: frontId === backId });
  }
  if (ekyc?.face) {
    checks.push({ key: 'liveness', label: 'Người thật (quay trái, phải, lên, xuống)', passed: ekyc.face.livenessPassed === true });
    checks.push({
      key: 'faceMatch',
      label: 'Khuôn mặt khớp ảnh trên CCCD',
      passed: ekyc.face.matched === true,
      detail: Number.isFinite(ekyc.face.distance) ? `Độ tương đồng ${similarity(ekyc.face.distance)}%` : undefined,
    });
  }
  return checks;
};

/** Hiển thị dễ hiểu: khoảng cách 0 → 100%, bằng ngưỡng 0.6 → 50%, ≥ 1.2 → 0% */
export const similarity = (distance) => Math.max(0, Math.min(100, Math.round((1 - distance / (2 * FACE_MAX_DISTANCE)) * 100)));

/**
 * Lỗi của bước Xác thực CCCD (khoá giống lỗi server: ekyc.<field>, documents.<key>, idNumber).
 * @returns {Record<string, string>}
 */
export const validateEkycStep = (ekyc, documents, { representativeName, legalName, employerType }) => {
  const errors = {};
  const front = ekyc?.front ?? {};
  const back = ekyc?.back ?? {};

  if (!documents?.id_front) errors['documents.id_front'] = 'Vui lòng chọn ảnh CCCD mặt trước';
  if (!documents?.id_back) errors['documents.id_back'] = 'Vui lòng chọn ảnh CCCD mặt sau';
  if (!documents?.id_front || !documents?.id_back) return errors;

  const failedId = checkIdNumber(front.idNumber, front).find((c) => !c.passed);
  if (failedId) {
    errors['ekyc.idNumber'] = {
      format: 'Số CCCD gồm 12 chữ số',
      province: 'Số CCCD có mã tỉnh không hợp lệ',
      birthYear: 'Số CCCD không khớp với năm sinh',
      gender: 'Số CCCD không khớp với giới tính',
    }[failedId.key];
  }
  const readings = ekyc?.idReadings ?? [];
  const frontId = readings.find((r) => r.side === 'front')?.value;
  const backId = readings.find((r) => r.side === 'back')?.value;
  if (frontId && backId && frontId !== backId) errors['documents.id_back'] = 'Mặt sau không cùng thẻ với mặt trước (số CCCD khác nhau)';

  if (!front.fullName) errors['ekyc.fullName'] = 'Vui lòng nhập họ tên như trên CCCD';
  else if (normalizeName(front.fullName) !== normalizeName(representativeName)) {
    errors['ekyc.fullName'] = 'Họ tên trên CCCD không khớp với họ tên người đại diện đã khai';
  } else if (employerType === 'individual' && normalizeName(front.fullName) !== normalizeName(legalName)) {
    errors['ekyc.fullName'] = 'Cá nhân: tên pháp lý phải đúng họ tên trên CCCD';
  }

  const dob = parseDmy(front.dateOfBirth);
  if (!dob) errors['ekyc.dateOfBirth'] = 'Ngày sinh có dạng dd/mm/yyyy';
  else if (ageAt(dob) < MIN_AGE) errors['ekyc.dateOfBirth'] = `Người đại diện phải đủ ${MIN_AGE} tuổi`;
  if (!['Nam', 'Nữ'].includes(front.gender)) errors['ekyc.gender'] = 'Chọn giới tính';
  if (!String(front.placeOfResidence ?? '').trim()) errors['ekyc.placeOfResidence'] = 'Vui lòng nhập nơi thường trú';
  if (front.expiryDate !== NO_EXPIRY && !parseDmy(front.expiryDate)) {
    errors['ekyc.expiryDate'] = `Có dạng dd/mm/yyyy hoặc "${NO_EXPIRY}"`;
  } else if (isExpired(front.expiryDate)) {
    errors['ekyc.expiryDate'] = 'CCCD đã hết hạn';
  }

  const issued = parseDmy(back.issueDate);
  if (!issued) errors['ekyc.issueDate'] = 'Ngày cấp có dạng dd/mm/yyyy';
  else if (issued > todayUtc()) errors['ekyc.issueDate'] = 'Ngày cấp không được sau hôm nay';
  else if (dob && issued <= dob) errors['ekyc.issueDate'] = 'Ngày cấp phải sau ngày sinh';
  if (!String(back.issuedBy ?? '').trim()) errors['ekyc.issuedBy'] = 'Vui lòng nhập nơi cấp';

  if (!documents?.face_photo || !ekyc?.face?.livenessPassed) errors['ekyc.face'] = 'Vui lòng quét khuôn mặt bằng webcam';
  else if (!ekyc.face.matched) errors['ekyc.face'] = 'Khuôn mặt không khớp với ảnh trên CCCD — vui lòng quét lại';

  return errors;
};
