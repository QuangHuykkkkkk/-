import path from 'node:path';
import fs from 'node:fs';
import sharp from 'sharp';
import { createWorker } from 'tesseract.js';
import { STORAGE_DIR } from '../../config/verification.js';

/**
 * Đọc chữ trên giấy phép bằng Tesseract (tiếng Việt + tiếng Anh).
 * Lần chạy đầu tải dữ liệu ngôn ngữ từ CDN (vài MB) và lưu đệm vào storage/.cache.
 * Lỗi OCR không chặn luồng: kết quả chỉ là gợi ý, admin vẫn xem ảnh gốc.
 */

const CACHE_DIR = path.join(STORAGE_DIR, '.cache', 'tesseract');
let workerPromise = null;

const getWorker = () => {
  if (!workerPromise) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    workerPromise = createWorker(['vie', 'eng'], 1, { cachePath: CACHE_DIR }).catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
};

/** Tắt worker OCR (dùng khi tắt server / kết thúc kiểm thử) */
export const shutdownOcr = async () => {
  if (!workerPromise) return;
  const worker = await workerPromise.catch(() => null);
  workerPromise = null;
  await worker?.terminate();
};

// Chỉ một ảnh được nhận dạng tại một thời điểm (worker dùng chung)
let queue = Promise.resolve();

/** @returns {Promise<string|null>} văn bản đọc được, null nếu lỗi */
export const readText = (buffer) => {
  const task = queue.then(async () => {
    try {
      // Tiền xử lý: xoay theo EXIF + ảnh xám. KHÔNG dùng normalise(): với giấy nền trắng nó
      // khuếch đại nhiễu JPEG làm OCR đọc sai hoàn toàn.
      const prepared = await sharp(buffer)
        .rotate()
        .resize({ width: 2000, withoutEnlargement: true })
        .greyscale()
        .png()
        .toBuffer();
      const worker = await getWorker();
      const { data } = await worker.recognize(prepared);
      return data.text;
    } catch (error) {
      console.error('❌ OCR thất bại:', error.message);
      return null;
    }
  });
  queue = task.catch(() => {});
  return task;
};
