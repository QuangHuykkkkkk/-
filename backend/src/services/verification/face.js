import { createRequire } from 'node:module';
import path from 'node:path';
import sharp from 'sharp';
import { FACE_CONFIG } from '../../config/verification.js';
import { toRgb } from './imageQuality.js';

/**
 * Nhận diện và so khớp khuôn mặt chạy ngay trên server (face-api + TensorFlow.js WASM, không cần GPU).
 *
 * Giới hạn: đủ để chặn ảnh không có mặt, mặt không khớp CCCD, hoặc chỉ gửi một ảnh tĩnh.
 * KHÔNG chống được video giả/deepfake tinh vi — khi cần mức đó, tích hợp nhà cung cấp eKYC
 * (FPT.AI, VNPT eKYC…) bằng cách viết provider mới có cùng hai hàm detectFace / compareFaces
 * và đặt FACE_PROVIDER trong .env.
 */

const require = createRequire(import.meta.url);
let modelsPromise = null;

const loadModels = () => {
  if (!modelsPromise) {
    modelsPromise = (async () => {
      const tf = require('@tensorflow/tfjs');
      require('@tensorflow/tfjs-backend-wasm');
      const faceapi = require('@vladmandic/face-api/dist/face-api.node-wasm.js');
      await tf.setBackend('wasm');
      await tf.ready();
      const modelDir = path.join(path.dirname(require.resolve('@vladmandic/face-api/package.json')), 'model');
      await faceapi.nets.ssdMobilenetv1.loadFromDisk(modelDir);
      await faceapi.nets.faceLandmark68Net.loadFromDisk(modelDir);
      await faceapi.nets.faceRecognitionNet.loadFromDisk(modelDir);
      return { tf, faceapi };
    })().catch((error) => {
      modelsPromise = null;
      throw error;
    });
  }
  return modelsPromise;
};

/**
 * Hướng quay đầu từ 68 điểm mốc: vị trí đầu mũi giữa hai mép má trong ảnh (0..1).
 * Ảnh camera KHÔNG lật gương: người dùng quay sang trái của họ → mũi lệch về bên phải ảnh → giá trị > 0.5.
 */
const yawOf = (landmarks) => {
  const p = landmarks.positions;
  const width = p[16].x - p[0].x;
  return width > 0 ? (p[30].x - p[0].x) / width : 0.5;
};

const poseOf = (yaw) => {
  if (yaw >= FACE_CONFIG.frontYaw[0] && yaw <= FACE_CONFIG.frontYaw[1]) return 'front';
  if (yaw >= 1 - FACE_CONFIG.turnedYaw) return 'left';
  if (yaw <= FACE_CONFIG.turnedYaw) return 'right';
  return 'unclear';
};

/**
 * Tìm khuôn mặt lớn nhất trong ảnh.
 * @returns {Promise<{ count: number, face: null | { descriptor: Float32Array, yaw: number, pose: string, score: number, box: object } }>}
 */
export const detectFace = async (buffer, { minConfidence = 0.5 } = {}) => {
  const { tf, faceapi } = await loadModels();
  const { data, info } = await toRgb(buffer);
  const tensor = tf.tensor3d(new Uint8Array(data), [info.height, info.width, 3], 'int32');
  try {
    const results = await faceapi
      .detectAllFaces(tensor, new faceapi.SsdMobilenetv1Options({ minConfidence }))
      .withFaceLandmarks()
      .withFaceDescriptors();
    if (results.length === 0) return { count: 0, face: null };
    const largest = results.reduce((a, b) => (b.detection.box.area > a.detection.box.area ? b : a));
    const yaw = yawOf(largest.landmarks);
    return {
      count: results.length,
      face: {
        descriptor: largest.descriptor,
        yaw: Number(yaw.toFixed(3)),
        pose: poseOf(yaw),
        score: Number(largest.detection.score.toFixed(3)),
        box: largest.detection.box,
      },
    };
  } finally {
    tf.dispose(tensor);
  }
};

/**
 * Tìm ảnh chân dung trên CCCD. Ảnh chân dung khá nhỏ so với cả thẻ nên nếu không thấy,
 * thử lại trên nửa trái của thẻ (vị trí in ảnh trên CCCD và thẻ căn cước) đã phóng to.
 */
export const detectIdCardFace = async (buffer) => {
  const whole = await detectFace(buffer, { minConfidence: 0.3 });
  if (whole.face) return whole;
  const meta = await sharp(buffer).rotate().toBuffer({ resolveWithObject: true });
  const { width, height } = meta.info;
  const leftHalf = await sharp(meta.data)
    .extract({ left: 0, top: 0, width: Math.round(width * 0.5), height })
    .resize({ width: 1000 })
    .jpeg({ quality: 92 })
    .toBuffer();
  return detectFace(leftHalf, { minConfidence: 0.3 });
};

const euclidean =(a, b) => Math.sqrt(a.reduce((sum, value, i) => sum + (value - b[i]) ** 2, 0));

/**
 * So khớp hai descriptor.
 * @returns {{ distance: number, similarity: number, verdict: 'match'|'review'|'mismatch' }}
 * similarity (0–100) chỉ để hiển thị cho dễ hiểu; quyết định dựa trên distance.
 */
export const compareFaces = (a, b) => {
  const distance = euclidean(a, b);
  const similarity = Math.max(0, Math.min(100, Math.round((1 - distance / 1.2) * 100)));
  let verdict = 'mismatch';
  if (distance <= FACE_CONFIG.matchDistance) verdict = 'match';
  else if (distance <= FACE_CONFIG.reviewDistance) verdict = 'review';
  return { distance: Number(distance.toFixed(3)), similarity, verdict };
};

/** Nạp model sẵn khi khởi động server để lần xác minh đầu tiên không bị chậm */
export const warmUp = () =>
  loadModels().catch((error) => console.error('❌ Không tải được model nhận diện khuôn mặt:', error.message));
