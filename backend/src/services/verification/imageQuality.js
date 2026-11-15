import sharp from 'sharp';
import { IMAGE_QUALITY } from '../../config/verification.js';

/**
 * Kiểm tra ảnh có đủ rõ để đọc không: kích thước, độ nét (phương sai Laplacian), độ sáng, lóa sáng.
 * Ảnh được xoay theo EXIF trước khi đo.
 */

const ANALYSIS_WIDTH = 1000;

/** Phương sai của bộ lọc Laplacian 3x3 — ảnh mờ có ít cạnh sắc nên giá trị thấp */
const laplacianVariance = (pixels, width, height) => {
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const value = pixels[i - width] + pixels[i + width] + pixels[i - 1] + pixels[i + 1] - 4 * pixels[i];
      sum += value;
      sumSq += value * value;
      count += 1;
    }
  }
  const mean = sum / count;
  return sumSq / count - mean * mean;
};

/**
 * @param {Buffer} buffer
 * @param {'document'|'identityCard'|'photo'|'selfie'} profile
 * @returns {Promise<{ ok: boolean, issues: string[], metrics: object }>}
 */
export const analyzeImage = async (buffer, profile) => {
  const rules = IMAGE_QUALITY[profile];
  let meta;
  try {
    meta = await sharp(buffer).metadata();
  } catch {
    return { ok: false, issues: ['File không phải ảnh hợp lệ hoặc đã bị hỏng'], metrics: {} };
  }

  const rotated = meta.orientation >= 5;
  const width = rotated ? meta.height : meta.width;
  const height = rotated ? meta.width : meta.height;

  const { data, info } = await sharp(buffer)
    .rotate()
    .resize({ width: Math.min(ANALYSIS_WIDTH, width), withoutEnlargement: true })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let total = 0;
  let glare = 0;
  for (const value of data) {
    total += value;
    if (value >= 250) glare += 1;
  }
  const brightness = total / data.length;
  const glareRatio = glare / data.length;
  const sharpness = laplacianVariance(data, info.width, info.height);

  const issues = [];
  if (Math.min(width, height) < rules.minShortSide) {
    issues.push(`Ảnh quá nhỏ (${width}×${height}px). Cạnh ngắn cần tối thiểu ${rules.minShortSide}px — hãy chụp gần hơn hoặc dùng camera sau.`);
  }
  if (sharpness < rules.minSharpness) {
    issues.push('Ảnh bị mờ, chữ khó đọc. Hãy giữ chắc máy, lấy nét vào giấy tờ rồi chụp lại.');
  }
  if (brightness < IMAGE_QUALITY.minBrightness) issues.push('Ảnh quá tối. Hãy chụp ở nơi đủ sáng.');
  if (brightness > IMAGE_QUALITY.maxBrightness) issues.push('Ảnh quá sáng, bị cháy sáng.');
  // Bản scan nền trắng có nhiều điểm trắng tuyệt đối nhưng không phải lóa → chỉ xét khi ảnh tổng thể không quá trắng
  if (profile !== 'selfie' && glareRatio > IMAGE_QUALITY.maxGlareRatio && brightness < 215) {
    issues.push('Ảnh bị lóa sáng (đèn flash hoặc phản chiếu). Hãy tắt flash và tránh nguồn sáng chiếu thẳng.');
  }

  return {
    ok: issues.length === 0,
    issues,
    metrics: {
      width,
      height,
      sharpness: Math.round(sharpness),
      brightness: Math.round(brightness),
      glare: Number(glareRatio.toFixed(3)),
    },
  };
};

/** Giải mã ảnh thành điểm ảnh RGB (dùng cho nhận diện khuôn mặt) */
export const toRgb = async (buffer, maxWidth = 1280) =>
  sharp(buffer)
    .rotate()
    .resize({ width: maxWidth, withoutEnlargement: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
