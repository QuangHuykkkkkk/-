import { useEffect, useId, useRef } from 'react';
import * as employerApi from '../../../api/employerApi';
import vi from '../../../i18n/vi';

const t = vi.verification.upload;
const MAX_MB = 8;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Ô tải ảnh giấy tờ: xem trước + kiểm tra ngay trên server (độ nét, độ sáng, đọc MST / QR).
 *
 * value: null | { file, previewUrl, state: 'checking'|'ok'|'failed'|'error', issues: [], warnings: [], extracted: {} }
 *
 * @param {object} props
 * @param {'businessLicense'|'idFront'|'idBack'|'workplacePhoto'} props.kind
 * @param {string} props.label
 * @param {string} [props.hint]
 * @param {object|null} props.value
 * @param {(value: object|null) => void} props.onChange
 * @param {string} [props.error]   Lỗi hiển thị (ví dụ chưa chọn ảnh khi bấm Tiếp tục)
 */
export default function ImageUploadField({ kind, label, hint, value, onChange, error }) {
  const inputId = useId();
  const inputRef = useRef(null);
  const requestRef = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Giải phóng URL xem trước khi đổi ảnh / rời trang
  const previewUrl = value?.previewUrl;
  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl]);

  const handleFile = async (file) => {
    if (!file) return;
    if (!TYPES.includes(file.type)) {
      onChangeRef.current({ file: null, previewUrl: null, state: 'failed', issues: [t.wrongType], warnings: [], extracted: {} });
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      onChangeRef.current({ file: null, previewUrl: null, state: 'failed', issues: [t.tooLarge(MAX_MB)], warnings: [], extracted: {} });
      return;
    }

    const base = { file, previewUrl: URL.createObjectURL(file), issues: [], warnings: [], extracted: {} };
    const requestId = ++requestRef.current;
    onChangeRef.current({ ...base, state: 'checking' });
    try {
      const result = await employerApi.checkImage(kind, file);
      if (requestId !== requestRef.current) return; // người dùng đã chọn ảnh khác
      onChangeRef.current({
        ...base,
        state: result.ok ? 'ok' : 'failed',
        issues: result.issues ?? [],
        warnings: result.warnings ?? [],
        extracted: result.extracted ?? {},
      });
    } catch (err) {
      if (requestId !== requestRef.current) return;
      onChangeRef.current({ ...base, state: 'error', issues: [], warnings: [err.status === 0 ? t.checkError : err.message] });
    }
  };

  const remove = () => {
    requestRef.current += 1;
    onChange(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const state = value?.state;
  const borderClass =
    state === 'ok' ? 'border-success' : state === 'failed' || error ? 'border-danger' : state === 'error' ? 'border-warning' : '';

  return (
    <div className="mb-4">
      <label htmlFor={inputId} className="form-label fw-semibold mb-1">
        {label}
      </label>
      {hint && <div className="form-text mt-0 mb-2">{hint}</div>}

      <div className={`border rounded-3 p-3 ${borderClass}`} style={{ borderStyle: value?.previewUrl ? 'solid' : 'dashed' }}>
        <div className="d-flex flex-wrap align-items-start gap-3">
          {value?.previewUrl ? (
            <img
              src={value.previewUrl}
              alt={label}
              className="rounded border bg-body-tertiary"
              style={{ width: 180, height: 120, objectFit: 'contain' }}
            />
          ) : (
            <div
              className="rounded bg-body-tertiary d-flex align-items-center justify-content-center text-body-tertiary"
              style={{ width: 180, height: 120 }}
              aria-hidden="true"
            >
              <i className="bi bi-image fs-1" />
            </div>
          )}

          <div className="flex-grow-1" style={{ minWidth: 200 }}>
            <div className="d-flex flex-wrap gap-2 mb-2">
              <label className="btn btn-outline-primary btn-sm mb-0" htmlFor={inputId}>
                <i className="bi bi-camera me-1" aria-hidden="true" />
                {value?.file ? t.change : t.choose}
              </label>
              {value && (
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={remove}>
                  {t.remove}
                </button>
              )}
            </div>
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              accept={TYPES.join(',')}
              capture="environment"
              className="visually-hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />

            <div aria-live="polite">
              {state === 'checking' && (
                <div className="small text-body-secondary d-flex align-items-center gap-2">
                  <span className="spinner-border spinner-border-sm" aria-hidden="true" />
                  {t.checking}
                </div>
              )}
              {state === 'ok' && (
                <div className="small text-success fw-medium">
                  <i className="bi bi-check-circle-fill me-1" aria-hidden="true" />
                  {t.ok}
                </div>
              )}
              {state === 'failed' && (
                <div className="small text-danger fw-medium">
                  <i className="bi bi-x-circle-fill me-1" aria-hidden="true" />
                  {t.failed}
                </div>
              )}
              {value?.issues?.map((issue) => (
                <div key={issue} className="small text-danger mt-1">
                  • {issue}
                </div>
              ))}
              {value?.warnings?.map((warning) => (
                <div key={warning} className="small text-warning-emphasis mt-1">
                  <i className="bi bi-exclamation-triangle me-1" aria-hidden="true" />
                  {warning}
                </div>
              ))}
              {error && !value?.issues?.length && (
                <div className="small text-danger mt-1" role="alert">
                  {error}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
