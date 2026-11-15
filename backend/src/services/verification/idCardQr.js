import jsQR from 'jsqr';
import sharp from 'sharp';
import { parseIdCardQr } from '../../utils/identityCard.js';

/**
 * Đọc mã QR trên CCCD gắn chip / thẻ căn cước (góc trên bên phải mặt trước).
 * QR chứa số CCCD, họ tên, ngày sinh — chính xác hơn đọc chữ bằng OCR.
 * Thử nhiều kích thước và vùng cắt vì QR trên thẻ khá nhỏ so với cả ảnh.
 */

const decodeAt = async (pipeline) => {
  const { data, info } = await pipeline.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const result = jsQR(new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), info.width, info.height, {
    inversionAttempts: 'dontInvert',
  });
  return result?.data ?? null;
};

/** @returns {Promise<ReturnType<typeof parseIdCardQr>>} */
export const readIdCardQr = async (buffer) => {
  try {
    const meta = await sharp(buffer).metadata();
    const rotated = meta.orientation >= 5;
    const width = rotated ? meta.height : meta.width;
    const height = rotated ? meta.width : meta.height;

    const attempts = [];
    for (const target of [1600, 1100, 2400]) {
      attempts.push(() => decodeAt(sharp(buffer).rotate().resize({ width: target, withoutEnlargement: false })));
    }
    // Nửa phải phía trên của thẻ (nơi in QR), phóng to
    attempts.push(() =>
      decodeAt(
        sharp(buffer)
          .rotate()
          .extract({ left: Math.floor(width / 2), top: 0, width: Math.ceil(width / 2), height: Math.ceil(height * 0.6) })
          .resize({ width: 1400 }),
      ),
    );

    for (const attempt of attempts) {
      const text = await attempt();
      const parsed = text ? parseIdCardQr(text) : null;
      if (parsed) return parsed;
    }
    return null;
  } catch (error) {
    console.error('❌ Đọc QR CCCD thất bại:', error.message);
    return null;
  }
};
