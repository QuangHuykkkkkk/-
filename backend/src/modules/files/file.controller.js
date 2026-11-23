import { notFound, ok, toId } from '../../utils/http.js';
import * as fileService from './file.service.js';

export const upload = async (req, res) => {
  const data = await fileService.upload({ user: req.user, file: req.file, purpose: req.body?.purpose });
  ok(res, data, { status: 201, message: 'Tải tệp lên thành công' });
};

export const viewUrl = async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw notFound('Không tìm thấy tệp');
  ok(res, await fileService.createViewUrl({ user: req.user, id, ip: req.ip, applicationId: toId(req.query.applicationId) }));
};

export const content = async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw notFound('Không tìm thấy tệp');
  const { file, absolutePath } = await fileService.resolveSignedContent({ id, ...req.query });
  res.set({
    'Content-Type': file.mimeType,
    'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.sendFile(absolutePath, (error) => {
    if (error && !res.headersSent) res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Không tìm thấy tệp' });
  });
};
