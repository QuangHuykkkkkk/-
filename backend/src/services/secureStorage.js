import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { STORAGE_DIR } from '../config/verification.js';

/**
 * Lưu file nhạy cảm (CCCD, ảnh khuôn mặt, giấy phép) đã mã hoá AES-256-GCM trong storage/.
 * - Không phục vụ qua URL tĩnh: chỉ đọc được qua API có kiểm tra quyền admin.
 * - Khoá lấy từ FILE_ENCRYPTION_KEY (64 ký tự hex). Thiếu → suy ra từ JWT_SECRET (chỉ nên dùng khi phát triển).
 * Định dạng file: [12 byte IV][16 byte auth tag][dữ liệu mã hoá]
 */

const DIR = path.join(STORAGE_DIR, 'verification');
let warned = false;

const getKey = () => {
  const hex = process.env.FILE_ENCRYPTION_KEY;
  if (hex && /^[0-9a-f]{64}$/i.test(hex)) return Buffer.from(hex, 'hex');
  if (!warned) {
    warned = true;
    console.warn('⚠ Chưa đặt FILE_ENCRYPTION_KEY: đang dùng khoá suy ra từ JWT_SECRET (không dùng cho production).');
  }
  return crypto.createHash('sha256').update(`file-encryption:${process.env.JWT_SECRET}`).digest();
};

/** Chỉ chấp nhận tên file do hệ thống sinh ra — chặn đọc file ngoài thư mục (../) */
const resolveKey = (storageKey) => {
  if (!/^[0-9a-f]{32}\.bin$/.test(storageKey)) throw new Error('storageKey không hợp lệ');
  return path.join(DIR, storageKey);
};

/** @returns {Promise<string>} storageKey để lưu trong CSDL */
export const saveEncrypted = async (buffer) => {
  await fs.mkdir(DIR, { recursive: true });
  const storageKey = `${crypto.randomBytes(16).toString('hex')}.bin`;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  await fs.writeFile(resolveKey(storageKey), Buffer.concat([iv, cipher.getAuthTag(), encrypted]));
  return storageKey;
};

export const readDecrypted = async (storageKey) => {
  const data = await fs.readFile(resolveKey(storageKey));
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
};

export const removeFile = async (storageKey) => {
  await fs.rm(resolveKey(storageKey), { force: true });
};

export const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
