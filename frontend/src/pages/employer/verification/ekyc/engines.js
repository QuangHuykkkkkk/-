import { cropCanvas, preprocessForOcr, rotateCanvas, toCanvas } from './imageTools';

/**
 * Các "động cơ" nặng của bước Xác thực CCCD — chỉ tải khi cần (dynamic import), dùng chung giữa các lần quét:
 *  - jsQR: đọc mã QR trên CCCD
 *  - tesseract.js: OCR tiếng Việt (tải dữ liệu ngôn ngữ ~ vài MB ở lần đầu)
 *  - @vladmandic/face-api: phát hiện khuôn mặt, 68 điểm mốc, vector đặc trưng (model phục vụ tại /models/face)
 */

// ---------------- QR ----------------

/**
 * Các vùng thử: cả ảnh, 4 góc phóng to (QR của thẻ 2021 ở góc trên phải mặt trước, thẻ 2024 ở mặt sau),
 * rồi 4 góc hẹp — hoa văn nền quanh mã làm jsQR bỏ sót khi vùng quét quá rộng.
 */
const QR_REGIONS = [
  null,
  { x: 0.5, y: 0, w: 0.5, h: 0.6 },
  { x: 0, y: 0, w: 0.5, h: 0.6 },
  { x: 0.5, y: 0.4, w: 0.5, h: 0.6 },
  { x: 0, y: 0.4, w: 0.5, h: 0.6 },
  { x: 0.66, y: 0, w: 0.34, h: 0.45 },
  { x: 0, y: 0, w: 0.34, h: 0.45 },
  { x: 0.66, y: 0.55, w: 0.34, h: 0.45 },
  { x: 0, y: 0.55, w: 0.34, h: 0.45 },
];

export const readQr = async (canvas) => {
  const { default: jsQR } = await import('jsqr');
  for (const region of QR_REGIONS) {
    const target = region ? cropCanvas(canvas, region, Math.min(2, 1400 / (canvas.width * region.w))) : toCanvas(canvas, 1400);
    const ctx = target.getContext('2d', { willReadFrequently: true });
    const { data, width, height } = ctx.getImageData(0, 0, target.width, target.height);
    const code = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' });
    if (code?.data) return code.data;
  }
  return null;
};

// ---------------- OCR ----------------

let ocrWorker = null;

const getOcrWorker = () => {
  ocrWorker ??= import('tesseract.js')
    .then(({ createWorker }) => createWorker(['vie', 'eng'], 1))
    .catch((error) => {
      ocrWorker = null;
      throw error;
    });
  return ocrWorker;
};

/** OCR toàn bộ mặt thẻ → chuỗi nhiều dòng */
export const recognizeText = async (canvas) => {
  const worker = await getOcrWorker();
  const { data } = await worker.recognize(preprocessForOcr(canvas));
  return data?.text ?? '';
};

// ---------------- Khuôn mặt ----------------

const MODEL_URL = `${import.meta.env.BASE_URL}models/face`;
let faceApi = null;

export const loadFaceApi = () => {
  faceApi ??= (async () => {
    const faceapi = await import('@vladmandic/face-api');
    try {
      await faceapi.tf.setBackend('webgl');
    } catch {
      // Không có WebGL → dùng backend mặc định (chậm hơn)
    }
    await faceapi.tf.ready();
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);
    return faceapi;
  })().catch((error) => {
    faceApi = null;
    throw error;
  });
  return faceApi;
};

const largest = (detections) =>
  detections.reduce((best, d) => (!best || d.detection.box.area > best.detection.box.area ? d : best), null);

/**
 * Ảnh chân dung trên thẻ: SSD MobileNet (bắt được mặt nhỏ) → vector đặc trưng của khuôn mặt lớn nhất.
 * @returns {Promise<{ descriptor: Float32Array, count: number } | null>}
 */
export const detectCardFace = async (canvas) => {
  const faceapi = await loadFaceApi();
  const options = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.35 });
  let found = await faceapi.detectAllFaces(canvas, options).withFaceLandmarks().withFaceDescriptors();
  if (!found.length && canvas.width < 1600) {
    found = await faceapi.detectAllFaces(toCanvas(canvas, 1600), options).withFaceLandmarks().withFaceDescriptors();
  }
  const best = largest(found);
  return best ? { descriptor: best.descriptor, count: found.length } : null;
};

/**
 * Các chiều xoay của ảnh thẻ, chiều có khả năng đúng nhất đứng trước: chấm theo độ tin cậy nhận ra chân dung
 * (mặt đứng thẳng cho điểm cao nhất); không thấy mặt ở chiều nào (mặt sau) → ưu tiên chiều để thẻ nằm ngang.
 * @returns {Promise<HTMLCanvasElement[]>}
 */
export const rankOrientations = async (canvas) => {
  const faceapi = await loadFaceApi();
  const options = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.35 });
  const ranked = [];
  for (const degrees of canvas.height > canvas.width ? [90, 270, 0, 180] : [0, 180, 90, 270]) {
    const rotated = rotateCanvas(canvas, degrees);
    const faces = await faceapi.detectAllFaces(rotated, options);
    ranked.push({ canvas: rotated, score: Math.max(0, ...faces.map((f) => f.score)) });
  }
  return ranked.sort((a, b) => b.score - a.score).map((r) => r.canvas);
};

/** Khung hình webcam: tất cả khuôn mặt + 68 điểm mốc (nhanh, dùng mỗi khung) */
export const detectLiveFaces = async (video) => {
  const faceapi = await loadFaceApi();
  return faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })).withFaceLandmarks();
};

/** Vector đặc trưng của khuôn mặt lớn nhất trong khung hình / ảnh chụp */
export const describeFace = async (input) => {
  const faceapi = await loadFaceApi();
  const found = await faceapi
    .detectAllFaces(input, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 }))
    .withFaceLandmarks()
    .withFaceDescriptors();
  return largest(found)?.descriptor ?? null;
};

export const faceDistance = (a, b) => {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
};

/**
 * Tư thế đầu ước lượng từ 68 điểm mốc (toạ độ ảnh gốc, chưa lật gương):
 *  - yaw: vị trí chóp mũi (30) giữa hai mép hàm (0 ↔ 16); ~0.5 khi nhìn thẳng.
 *    Người dùng quay sang TRÁI của họ → mũi lệch sang PHẢI ảnh gốc → yaw tăng.
 *  - pitch: vị trí chóp mũi giữa đường mắt và cằm (8); ngẩng lên → giảm, cúi xuống → tăng.
 */
export const headPose = (landmarks) => {
  const p = landmarks.positions;
  const jawSpan = p[16].x - p[0].x || 1;
  const eyeY = p.slice(36, 48).reduce((sum, pt) => sum + pt.y, 0) / 12;
  const faceHeight = p[8].y - eyeY || 1;
  return { yaw: (p[30].x - p[0].x) / jawSpan, pitch: (p[30].y - eyeY) / faceHeight };
};
