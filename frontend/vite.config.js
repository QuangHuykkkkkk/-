import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Model nhận diện khuôn mặt (bước Xác thực CCCD) lấy thẳng từ node_modules/@vladmandic/face-api/model:
 *  - dev: phục vụ tại /models/face/<tệp>
 *  - build: chép vào dist/models/face/
 * Không cần commit ~12 MB model vào repo, chạy được không cần Internet.
 */
const FACE_MODEL_DIR = fileURLToPath(new URL('./node_modules/@vladmandic/face-api/model', import.meta.url));
const FACE_MODELS = ['tiny_face_detector_model', 'ssd_mobilenetv1_model', 'face_landmark_68_model', 'face_recognition_model'];
const FACE_MODEL_FILES = new Set(FACE_MODELS.flatMap((name) => [`${name}-weights_manifest.json`, `${name}.bin`]));

function faceModels() {
  return {
    name: 'face-models',
    configureServer(server) {
      server.middlewares.use('/models/face', (req, res, next) => {
        const name = path.basename(decodeURIComponent((req.url ?? '').split('?')[0]));
        if (!FACE_MODEL_FILES.has(name)) return next();
        res.setHeader('Content-Type', name.endsWith('.json') ? 'application/json' : 'application/octet-stream');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        fs.createReadStream(path.join(FACE_MODEL_DIR, name)).pipe(res);
      });
    },
    generateBundle() {
      for (const name of FACE_MODEL_FILES) {
        this.emitFile({ type: 'asset', fileName: `models/face/${name}`, source: fs.readFileSync(path.join(FACE_MODEL_DIR, name)) });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), faceModels()],
  server: {
    port: 5173,
  },
});
