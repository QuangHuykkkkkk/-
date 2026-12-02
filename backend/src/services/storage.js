import { createReadStream } from 'node:fs';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { v2 as cloudinary } from 'cloudinary';
import { appUrl, MIME_EXTENSIONS, PUBLIC_DIR, UPLOAD_ROOT } from '../config/uploads.js';
import { randomToken } from '../utils/crypto.js';

/**
 * Lưu trữ tệp: Cloudinary (khi có CLOUDINARY_URL) hoặc ổ đĩa (uploads/).
 *
 * files.storage_key cho biết tệp nằm ở đâu, nên tệp cũ trên ổ đĩa vẫn đọc được sau khi chuyển sang Cloudinary:
 *  - Ổ đĩa:     "public/2026/12/ab12.png" | "private/2026/12/cd34.pdf"
 *  - Cloudinary: "cld:<resource_type>/<type>/<public_id>.<ext>"
 *      resource_type: image (ảnh) | raw (PDF — Cloudinary mặc định chặn phân phối PDF dạng image)
 *      type: upload (công khai, URL CDN) | authenticated (riêng tư, cần URL có chữ ký)
 *
 * Tệp riêng tư không bao giờ trả URL Cloudinary cho client: backend kiểm tra link có hạn của chính mình
 * (/files/:id/content) rồi tự tải tệp từ Cloudinary qua API download có chữ ký và chuyển tiếp nội dung.
 * Chỉ ảnh công khai đi qua CDN — tài khoản Cloudinary mặc định chặn phân phối PDF qua CDN.
 */

const CLD_PREFIX = 'cld:';
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Ổ lưu tệp mới: STORAGE_DRIVER=cloudinary|local; không khai báo → cloudinary nếu có CLOUDINARY_URL */
export const storageDriver = () => {
  const driver = (process.env.STORAGE_DRIVER || '').trim().toLowerCase();
  if (driver === 'local' || driver === 'cloudinary') return driver;
  return process.env.CLOUDINARY_URL ? 'cloudinary' : 'local';
};

let configured = false;
const cld = () => {
  if (!configured) {
    // SDK tự đọc CLOUDINARY_URL (cloudinary://<api_key>:<api_secret>@<cloud_name>)
    if (!process.env.CLOUDINARY_URL) throw new Error('Thiếu CLOUDINARY_URL trong .env');
    cloudinary.config({ secure: true });
    configured = true;
  }
  return cloudinary;
};

const isCloudinaryKey = (key) => key.startsWith(CLD_PREFIX);

/** "cld:image/upload/a/b.png" → { resourceType, type, publicId, format } (publicId của raw gồm cả đuôi tệp) */
const parseCloudinaryKey = (key) => {
  const [resourceType, type, ...rest] = key.slice(CLD_PREFIX.length).split('/');
  const full = rest.join('/');
  if (resourceType === 'raw') return { resourceType, type, publicId: full, format: undefined };
  const dot = full.lastIndexOf('.');
  return { resourceType, type, publicId: full.slice(0, dot), format: full.slice(dot + 1) };
};

const datedFolder = (visibility) => {
  const now = new Date();
  return `${visibility}/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const uploadToCloudinary = (buffer, options) =>
  new Promise((resolve, reject) => {
    const stream = cld().uploader.upload_stream(options, (error, result) => (error ? reject(error) : resolve(result)));
    stream.end(buffer);
  });

/**
 * Lưu tệp mới.
 * @param {{ buffer: Buffer, mimeType: string, visibility: 'public'|'private', folder?: string }} input
 *        folder: thư mục con thay cho năm/tháng (vd. 'demo' cho dữ liệu mẫu)
 * @returns {Promise<string>} storage_key
 */
export const saveFile = async ({ buffer, mimeType, visibility, folder }) => {
  const ext = MIME_EXTENSIONS[mimeType];
  if (!ext) throw new Error(`Không hỗ trợ lưu loại tệp ${mimeType}`);
  const dir = folder ? `${visibility}/${folder}` : datedFolder(visibility);
  const name = randomToken(16);

  if (storageDriver() === 'local') {
    const key = `${dir}/${name}${ext}`;
    await mkdir(path.join(UPLOAD_ROOT, dir), { recursive: true });
    await writeFile(path.join(UPLOAD_ROOT, key), buffer);
    return key;
  }

  const resourceType = IMAGE_TYPES.has(mimeType) ? 'image' : 'raw';
  const type = visibility === PUBLIC_DIR ? 'upload' : 'authenticated';
  const root = (process.env.CLOUDINARY_FOLDER || 'vieclam-sv').replace(/^\/+|\/+$/g, '');
  const publicId = `${root}/${dir}/${name}${resourceType === 'raw' ? ext : ''}`;
  const result = await uploadToCloudinary(buffer, {
    resource_type: resourceType,
    type,
    public_id: publicId,
    overwrite: false,
    unique_filename: false,
    use_filename: false,
  });
  const suffix = resourceType === 'raw' ? '' : `.${result.format}`;
  return `${CLD_PREFIX}${resourceType}/${type}/${result.public_id}${suffix}`;
};

/** URL công khai của tệp; null với tệp riêng tư */
export const publicUrl = (key) => {
  if (!key) return null;
  if (!isCloudinaryKey(key)) return key.startsWith(`${PUBLIC_DIR}/`) ? `${appUrl()}/uploads/${key}` : null;
  const { resourceType, type, publicId, format } = parseCloudinaryKey(key);
  if (type !== 'upload') return null;
  return cld().url(publicId, { resource_type: resourceType, type, format, secure: true });
};

/** Mở luồng đọc nội dung tệp; null nếu không tìm thấy */
export const openFile = async (key) => {
  if (!isCloudinaryKey(key)) {
    const absolutePath = path.join(UPLOAD_ROOT, key);
    // Chặn storage_key lạ trỏ ra ngoài thư mục uploads
    if (!absolutePath.startsWith(UPLOAD_ROOT + path.sep)) return null;
    try {
      if (!(await stat(absolutePath)).isFile()) return null;
    } catch {
      return null;
    }
    return createReadStream(absolutePath);
  }
  const { resourceType, type, publicId, format } = parseCloudinaryKey(key);
  // Tệp riêng tư: tải qua API download (chữ ký + hết hạn sau 60 giây). Không dùng URL CDN có chữ ký vì
  // tài khoản Cloudinary mặc định chặn phân phối PDF qua CDN ("deny or ACL failure"), kể cả dạng raw.
  const url =
    type === 'upload'
      ? cld().url(publicId, { resource_type: resourceType, type, format, secure: true })
      : cld().utils.private_download_url(publicId, format ?? '', {
          resource_type: resourceType,
          type,
          expires_at: Math.floor(Date.now() / 1000) + 60,
        });
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok || !res.body) throw new Error(`Cloudinary trả về ${res.status} khi tải tệp`);
  return Readable.fromWeb(res.body);
};

/** Xoá tệp (dọn dữ liệu kiểm thử, chuyển kho); không lỗi nếu tệp không còn */
export const deleteFile = async (key) => {
  if (!key) return;
  if (!isCloudinaryKey(key)) {
    await unlink(path.join(UPLOAD_ROOT, key)).catch(() => {});
    return;
  }
  const { resourceType, type, publicId } = parseCloudinaryKey(key);
  await cld().uploader.destroy(publicId, { resource_type: resourceType, type, invalidate: true });
};
