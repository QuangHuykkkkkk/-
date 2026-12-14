/**
 * Xử lý ảnh cho bước Xác thực CCCD: đọc tệp → canvas, nén JPEG ≤ 1 MB, tiền xử lý cho OCR, cắt vùng.
 */

export const EKYC_IMAGE_MAX_BYTES = 1024 * 1024;
export const EKYC_ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];

const makeCanvas = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
};

/** Vẽ nguồn (ảnh / video / canvas) vào canvas mới, cạnh dài tối đa maxSide */
export const toCanvas = (source, maxSide = 2000) => {
  const w = source.videoWidth || source.naturalWidth || source.width;
  const h = source.videoHeight || source.naturalHeight || source.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = makeCanvas(w * scale, h * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
};

/** Tệp ảnh → canvas (tự xoay theo EXIF nhờ createImageBitmap) */
export const fileToCanvas = async (file, maxSide = 2000) => {
  if ('createImageBitmap' in window) {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    try {
      return toCanvas(bitmap, maxSide);
    } finally {
      bitmap.close?.();
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không đọc được ảnh'));
      el.src = url;
    });
    return toCanvas(img, maxSide);
  } finally {
    URL.revokeObjectURL(url);
  }
};

const toBlob = (canvas, quality) =>
  new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Không nén được ảnh'))), 'image/jpeg', quality));

/**
 * Nén canvas thành JPEG ≤ maxBytes: giảm chất lượng rồi giảm kích thước dần.
 * @returns {Promise<File>}
 */
export const compressCanvas = async (canvas, name, maxBytes = EKYC_IMAGE_MAX_BYTES) => {
  for (const scale of [1, 0.85, 0.7, 0.55, 0.4]) {
    const target = scale === 1 ? canvas : toCanvas(canvas, Math.max(canvas.width, canvas.height) * scale);
    for (const quality of [0.92, 0.85, 0.75, 0.65]) {
      const blob = await toBlob(target, quality);
      if (blob.size <= maxBytes) return new File([blob], name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
    }
  }
  throw new Error('Ảnh quá lớn, không nén được xuống 1 MB');
};

/** Cắt vùng (tỉ lệ 0–1) và phóng to */
export const cropCanvas = (canvas, { x, y, w, h }, scale = 1) => {
  const sx = canvas.width * x;
  const sy = canvas.height * y;
  const sw = canvas.width * w;
  const sh = canvas.height * h;
  const out = makeCanvas(sw * scale, sh * scale);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
  return out;
};

/** Xoay canvas theo bội số 90° (chiều kim đồng hồ) */
export const rotateCanvas = (canvas, degrees) => {
  if (!degrees) return canvas;
  const quarter = degrees % 180 !== 0;
  const out = makeCanvas(quarter ? canvas.height : canvas.width, quarter ? canvas.width : canvas.height);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
  return out;
};

/** Ảnh cho OCR: rộng ~1800px, thang xám, kéo giãn tương phản (bỏ 2% điểm tối/sáng nhất) */
export const preprocessForOcr = (canvas) => {
  const scale = 1800 / canvas.width;
  const out = makeCanvas(canvas.width * scale, canvas.height * scale);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  const image = ctx.getImageData(0, 0, out.width, out.height);
  const { data } = image;
  const histogram = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) {
    const g = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    data[i] = g;
    histogram[g] += 1;
  }
  const total = data.length / 4;
  let low = 0;
  let high = 255;
  for (let acc = 0; low < 255 && (acc += histogram[low]) < total * 0.02; ) low += 1;
  for (let acc = 0; high > 0 && (acc += histogram[high]) < total * 0.02; ) high -= 1;
  const range = Math.max(1, high - low);
  for (let i = 0; i < data.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((data[i] - low) * 255) / range));
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
  }
  ctx.putImageData(image, 0, 0);
  return out;
};

/** Chụp một khung hình từ video (không lật gương) */
export const snapshotVideo = (video) => toCanvas(video, 1280);
