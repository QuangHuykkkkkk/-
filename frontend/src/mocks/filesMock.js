/**
 * Giả lập API tệp (Đợt 1 — Bước 2).
 *
 *   POST /files (multipart: file, purpose)  → { id, url, originalName, mimeType, sizeBytes }
 *        purpose = 'logo' (công khai, có url) | 'verification_document' (riêng tư, url = null)
 *   GET  /files/:id/view-url                → { url, expiresAt }   (link có hạn, mỗi lượt xem được ghi nhật ký)
 *
 * Tệp lưu trong bộ nhớ trình duyệt (URL.createObjectURL); tải lại trang (F5) sẽ mất.
 */

const MAX_BYTES = 10 * 1024 * 1024;
const RULES = {
  logo: ['image/jpeg', 'image/png', 'image/webp'],
  verification_document: ['application/pdf', 'image/jpeg', 'image/png'],
};

let nextId = 5000;
/** id → { meta, blob } */
const store = new Map();
/** Nhật ký xem tài liệu riêng tư */
export const fileViewLog = [];

const publicMeta = (entry) => ({ ...entry.meta, url: entry.meta.purpose === 'logo' ? entry.objectUrl : null });

const register = (blob, { originalName, mimeType, purpose }) => {
  const id = nextId++;
  const objectUrl = URL.createObjectURL(blob);
  const entry = { meta: { id, originalName, mimeType, sizeBytes: blob.size, purpose }, blob, objectUrl };
  store.set(id, entry);
  return entry;
};

export const getFileMeta = (id) => {
  const entry = store.get(Number(id));
  return entry ? publicMeta(entry) : null;
};

// ---------------- Tài liệu mẫu cho hàng đợi Admin ----------------

const escapeXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Ảnh "bản scan" giả bằng SVG */
const scanSvg = (title, lines, tone = '#1d4ed8') => {
  const rows = lines
    .map((line, i) => `<text x="60" y="${250 + i * 46}" font-size="26" fill="#374151">${escapeXml(line)}</text>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="640" viewBox="0 0 900 640">
    <rect width="900" height="640" fill="#fdfcf7"/>
    <rect x="20" y="20" width="860" height="600" fill="none" stroke="${tone}" stroke-width="6"/>
    <text x="450" y="110" text-anchor="middle" font-size="22" fill="#6b7280">CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM</text>
    <text x="450" y="175" text-anchor="middle" font-size="34" font-weight="700" fill="${tone}">${escapeXml(title)}</text>
    ${rows}
    <circle cx="760" cy="520" r="62" fill="none" stroke="#dc2626" stroke-width="5" opacity="0.7"/>
    <text x="760" y="528" text-anchor="middle" font-size="18" fill="#dc2626" opacity="0.8">ĐÃ KÝ</text>
  </svg>`;
};

/** Tệp PDF tối giản (1 trang, 1 dòng chữ) */
const tinyPdf = (text) => {
  const content = `BT /F1 24 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return pdf;
};

/** Tạo tệp mẫu đã "tải lên" (dùng trong dữ liệu seed của hàng đợi xác minh) */
export const seedDocument = (kind, { title, lines = [], tone } = {}) => {
  if (kind === 'pdf') {
    const blob = new Blob([tinyPdf(title)], { type: 'application/pdf' });
    return publicMeta(
      register(blob, { originalName: `${title.toLowerCase().replace(/\s+/g, '-')}.pdf`, mimeType: 'application/pdf', purpose: 'verification_document' }),
    );
  }
  const blob = new Blob([scanSvg(title, lines, tone)], { type: 'image/svg+xml' });
  return publicMeta(
    register(blob, { originalName: `${title.toLowerCase().replace(/\s+/g, '-')}.png`, mimeType: 'image/png', purpose: 'verification_document' }),
  );
};

// ---------------- Handlers ----------------

const fail = (status, code, message, extra = {}) => ({ status, data: { success: false, code, message, ...extra } });

const upload = async ({ body, config }) => {
  const file = body instanceof FormData ? body.get('file') : null;
  const purpose = body instanceof FormData ? body.get('purpose') : null;
  if (!file) return fail(422, 'VALIDATION_ERROR', 'Thiếu tệp', { fields: { file: 'Vui lòng chọn tệp' } });
  if (!RULES[purpose]) return fail(422, 'VALIDATION_ERROR', 'purpose không hợp lệ', { fields: { purpose: 'purpose không hợp lệ' } });
  if (file.size > MAX_BYTES) return fail(422, 'FILE_TOO_LARGE', 'Tệp vượt quá 10 MB', { fields: { file: 'Tệp vượt quá 10 MB' } });
  if (!RULES[purpose].includes(file.type)) {
    return fail(422, 'FILE_TYPE_NOT_ALLOWED', 'Định dạng tệp không được hỗ trợ', { fields: { file: 'Định dạng tệp không được hỗ trợ' } });
  }

  // Giả lập tiến trình tải lên
  for (const fraction of [0.15, 0.4, 0.7, 1]) {
    await new Promise((r) => setTimeout(r, 150));
    config.onUploadProgress?.({ loaded: file.size * fraction, total: file.size, progress: fraction });
  }
  return { status: 201, data: publicMeta(register(file, { originalName: file.name, mimeType: file.type, purpose })) };
};

const viewUrl = ({ params }) => {
  const entry = store.get(Number(params.id));
  if (!entry) return fail(404, 'NOT_FOUND', 'Không tìm thấy tệp');
  fileViewLog.push({ fileId: entry.meta.id, viewedAt: new Date().toISOString() });
  return {
    status: 200,
    data: { url: entry.objectUrl, expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(), mimeType: entry.meta.mimeType },
  };
};

export const filesRoutes = [
  { method: 'POST', path: '/files', handler: upload },
  { method: 'GET', path: '/files/:id/view-url', handler: viewUrl },
];
