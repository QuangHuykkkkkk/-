import { appUrl, MIME_LABELS, UPLOAD_RULES, VIEW_URL_TTL_SECONDS } from '../../config/uploads.js';
import prisma from '../../config/prisma.js';
import { writeAudit } from '../../services/audit.js';
import { openFile, publicUrl, saveFile } from '../../services/storage.js';
import ApiError from '../../utils/ApiError.js';
import { hashToken, safeEqual } from '../../utils/crypto.js';
import { notFound, validationError } from '../../utils/http.js';
import * as fileRepository from './file.repository.js';

const PURPOSE_TO_API = Object.fromEntries(Object.entries(UPLOAD_RULES).map(([api, rule]) => [rule.db, api]));

/** Nhận diện loại tệp theo "magic bytes" — không tin Content-Type do trình duyệt gửi */
const sniffMime = (buffer) => {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buffer.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
};

/** Thông tin tệp trả về client: { id, url, originalName, mimeType, sizeBytes, purpose } */
export const presentFile = (file) =>
  file
    ? {
        id: file.id,
        /** URL công khai (logo, ảnh đại diện — ổ đĩa hoặc CDN Cloudinary); tệp riêng tư: null, xem qua view-url */
        url: publicUrl(file.storageKey),
        originalName: file.originalName,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        purpose: PURPOSE_TO_API[file.purpose],
      }
    : null;

/** Tên tệp gốc an toàn để lưu CSDL / header (bỏ đường dẫn, ký tự điều khiển) */
const cleanName = (name) =>
  String(name || 'tep')
    .replace(/^.*[\\/]/, '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .slice(0, 255) || 'tep';

/** multer giải mã tên tệp theo latin1 → đổi lại UTF-8 để giữ tiếng Việt */
const decodeLatin1 = (name) => {
  try {
    return Buffer.from(name, 'latin1').toString('utf8');
  } catch {
    return name;
  }
};

/** POST /files (multipart: file, purpose) */
export const upload = async ({ user, file, purpose }) => {
  const rule = Object.hasOwn(UPLOAD_RULES, purpose) ? UPLOAD_RULES[purpose] : null;
  if (!rule) throw validationError({ purpose: `purpose phải là một trong: ${Object.keys(UPLOAD_RULES).join(', ')}` });
  if (rule.roles && !rule.roles.includes(user.role)) {
    throw new ApiError(403, 'FORBIDDEN', 'Bạn không được tải loại tệp này');
  }
  if (!file) throw validationError({ file: 'Vui lòng chọn tệp' });

  const mimeType = sniffMime(file.buffer);
  if (!mimeType || !rule.mimeTypes.includes(mimeType)) {
    const allowed = rule.mimeTypes.map((m) => MIME_LABELS[m]).join(', ');
    const error = validationError({ file: `Chỉ nhận tệp ${allowed}` }, 'Định dạng tệp không được hỗ trợ');
    error.code = 'FILE_TYPE_NOT_ALLOWED';
    throw error;
  }

  let storageKey;
  try {
    storageKey = await saveFile({ buffer: file.buffer, mimeType, visibility: rule.visibility });
  } catch (error) {
    // Cloudinary từ chối nội dung (vd. ảnh hỏng dù phần đầu tệp đúng định dạng) → lỗi của tệp, không phải lỗi máy chủ
    if (error?.http_code === 400) {
      const invalid = validationError({ file: 'Tệp bị hỏng hoặc không đọc được, vui lòng chọn tệp khác' }, 'Không đọc được tệp');
      invalid.code = 'FILE_INVALID';
      throw invalid;
    }
    throw error;
  }

  const saved = await fileRepository.createFile({
    ownerId: user.id,
    purpose: rule.db,
    originalName: cleanName(decodeLatin1(file.originalname)),
    mimeType,
    sizeBytes: file.size,
    storageKey,
  });
  return presentFile(saved);
};

// ---------------- Link xem tài liệu riêng tư (có chữ ký, có hạn) ----------------

const sign = (id, expires) => hashToken(`file-view:${id}:${expires}`);

/** Đơn ứng tuyển cho phép NTD xem CV này (CV đính kèm đơn vào tin của mình — Đợt 3); null = không được xem */
const cvApplicationOf = async (user, file, applicationId) => {
  if (user.role !== 'employer' || !applicationId || file.purpose !== 'CV') return null;
  const application = await fileRepository.findApplicationForEmployer(applicationId, user.id);
  if (!application) return null;
  return application.cv?.fileId === file.id || application.profileSnapshot?.cv?.fileId === file.id ? application : null;
};

const VIEW_SUMMARY = {
  VERIFICATION_DOCUMENT: 'Xem giấy tờ xác minh',
  REPORT_EVIDENCE: 'Xem bằng chứng báo cáo',
  CV: 'Xem CV',
};

/**
 * GET /files/:id/view-url[?applicationId=] — chủ tệp, Admin, hoặc NTD xem CV của đơn ứng tuyển vào tin của mình.
 * Xem tệp của người khác được ghi lại: NTD xem CV → profile_views, Admin → nhật ký hoạt động (file.viewed).
 */
export const createViewUrl = async ({ user, id, applicationId = null }) => {
  const file = await fileRepository.findFileById(id);
  if (!file) throw notFound('Không tìm thấy tệp');
  if (file.ownerId !== user.id) {
    if (user.role === 'admin') {
      await writeAudit(prisma, {
        action: 'file.viewed',
        entity: { type: 'file', id: file.id, label: file.originalName },
        summary: VIEW_SUMMARY[file.purpose] ?? 'Xem tài liệu riêng tư',
        metadata: { ownerId: file.ownerId, purpose: PURPOSE_TO_API[file.purpose] },
        actor: { id: user.id },
      });
    } else {
      const application = await cvApplicationOf(user, file, applicationId);
      if (!application) throw new ApiError(403, 'FORBIDDEN', 'Bạn không có quyền xem tệp này');
      await fileRepository.logCvView(application);
    }
  }

  const expires = Math.floor(Date.now() / 1000) + VIEW_URL_TTL_SECONDS;
  return {
    url: `${appUrl()}/api/v1/files/${file.id}/content?expires=${expires}&sig=${sign(file.id, expires)}`,
    expiresAt: new Date(expires * 1000).toISOString(),
    mimeType: file.mimeType,
  };
};

/** GET /files/:id/content?expires&sig — dùng trong <img>/<iframe> nên không cần header Authorization */
export const resolveSignedContent = async ({ id, expires, sig }) => {
  const exp = Number(expires);
  if (!Number.isInteger(exp) || exp < Date.now() / 1000 || !sig || !safeEqual(sign(id, exp), String(sig))) {
    throw new ApiError(403, 'LINK_EXPIRED', 'Liên kết xem tài liệu không hợp lệ hoặc đã hết hạn');
  }
  const file = await fileRepository.findFileById(id);
  if (!file) throw notFound('Không tìm thấy tệp');
  const stream = await openFile(file.storageKey);
  if (!stream) throw notFound('Không tìm thấy tệp');
  return { file, stream };
};

/**
 * Kiểm tra các tệp do người dùng gửi kèm (logo, giấy tờ): tồn tại, đúng chủ, đúng mục đích.
 * @returns {Promise<Map<number, object>>} id → bản ghi tệp
 */
export const assertOwnedFiles = async (ownerId, ids, purposeDb) => {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const files = await fileRepository.findFilesByIds(unique);
  const valid = files.filter((f) => f.ownerId === ownerId && f.purpose === purposeDb);
  return new Map(valid.map((f) => [f.id, f]));
};
