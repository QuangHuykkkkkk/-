import { pipeline } from 'node:stream/promises';
import { notFound, ok, toId } from '../../utils/http.js';
import * as fileService from './file.service.js';

export const upload = async (req, res) => {
  const data = await fileService.upload({ user: req.user, file: req.file, purpose: req.body?.purpose });
  ok(res, data, { status: 201, message: 'Tải tệp lên thành công' });
};

export const viewUrl = async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw notFound('Không tìm thấy tệp');
  ok(res, await fileService.createViewUrl({ user: req.user, id, applicationId: toId(req.query.applicationId) }));
};

export const content = async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw notFound('Không tìm thấy tệp');
  const { file, stream } = await fileService.resolveSignedContent({ id, ...req.query });
  res.set({
    'Content-Type': file.mimeType,
    'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  // Nội dung đến từ ổ đĩa hoặc Cloudinary; lỗi giữa chừng → ngắt kết nối (header đã gửi)
  await pipeline(stream, res).catch((error) => {
    if (error.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error('❌ Gửi nội dung tệp thất bại:', error.message);
  });
};
