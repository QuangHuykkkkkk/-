import { useEffect, useId, useRef, useState } from 'react';
import { uploadFile } from '../../api/filesApi';
import { MAX_UPLOAD_BYTES } from '../../config';
import vi from '../../i18n/vi';
import { getFieldErrors } from '../../utils/apiErrors';
import { validateFile } from '../../utils/validators';
import './FileDropzone.css';

const t = vi.files;

const formatSize = (bytes = 0) => (bytes >= 1024 * 1024 ? t.sizeMb(bytes / 1024 / 1024) : t.sizeKb(Math.max(1, Math.round(bytes / 1024))));

/**
 * Ô tải tệp: kéo thả hoặc bấm chọn, kiểm tra loại/dung lượng, thanh tiến trình (onUploadProgress),
 * xem trước (ảnh: thumbnail, PDF: icon + tên tệp), nút thay / xoá.
 * Ảnh xem trước dùng URL.createObjectURL của tệp vừa chọn — tài liệu riêng tư không cần link công khai.
 *
 * @param {object} props
 * @param {string} props.label
 * @param {{ id: number, url?: string|null, originalName: string, mimeType: string, sizeBytes: number }|null} props.value
 * @param {(file: object|null) => void} props.onChange
 * @param {'logo'|'verification_document'} props.purpose
 * @param {string[]} props.accept        Phần mở rộng, ví dụ ['.jpg', '.png']
 * @param {string} [props.hint]
 * @param {boolean} [props.round=false]  Xem trước hình tròn (logo)
 * @param {string} [props.error]
 * @param {boolean} [props.flagged=false] Admin đánh dấu cần sửa → viền vàng
 * @param {React.ReactNode} [props.badge] Nhãn cạnh tiêu đề (ví dụ "Cần sửa")
 * @param {boolean} [props.required]
 * @param {boolean} [props.disabled]
 */
export default function FileDropzone({
  label,
  value,
  onChange,
  purpose,
  accept,
  hint,
  round = false,
  error,
  flagged = false,
  badge,
  required,
  disabled,
}) {
  const inputId = useId();
  const inputRef = useRef(null);
  const abortRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(null);
  const [localError, setLocalError] = useState('');
  const [localPreview, setLocalPreview] = useState(null);

  // Thu hồi URL xem trước cũ để không rò rỉ bộ nhớ
  useEffect(() => () => localPreview && URL.revokeObjectURL(localPreview), [localPreview]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const start = async (file) => {
    const invalid = validateFile(file, { maxBytes: MAX_UPLOAD_BYTES, accept });
    if (invalid) {
      setLocalError(invalid);
      return;
    }
    setLocalError('');
    setProgress(0);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const uploaded = await uploadFile(file, purpose, setProgress, controller.signal);
      setLocalPreview(file.type.startsWith('image/') ? URL.createObjectURL(file) : null);
      onChange(uploaded);
    } catch (err) {
      if (err.code !== 'ERR_CANCELED') setLocalError(getFieldErrors(err).file ?? err.message ?? t.failed);
    } finally {
      setProgress(null);
    }
  };

  const pick = () => inputRef.current?.click();

  const handleDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    if (disabled || progress !== null) return;
    const file = event.dataTransfer.files?.[0];
    if (file) start(file);
  };

  const remove = () => {
    setLocalPreview(null);
    setLocalError('');
    onChange(null);
  };

  const message = localError || error;
  const isImage = value?.mimeType?.startsWith('image/');
  const previewSrc = localPreview ?? value?.url ?? null;
  const describedBy = [message ? `${inputId}-error` : null, hint ? `${inputId}-hint` : null].filter(Boolean).join(' ') || undefined;

  return (
    <div>
      <div className="d-flex align-items-center gap-2 mb-2">
        <label htmlFor={inputId} className="form-label fw-medium mb-0">
          {label}
          {required && <span className="text-danger" aria-hidden="true"> *</span>}
        </label>
        {badge}
      </div>

      <div
        className={`dropzone ${dragging ? 'is-dragging' : ''} ${message ? 'is-invalid' : ''} ${flagged ? 'is-flagged' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className="visually-hidden"
          accept={accept.join(',')}
          disabled={disabled || progress !== null}
          aria-invalid={message ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ''; // cho phép chọn lại cùng tệp
            if (file) start(file);
          }}
        />

        {progress !== null ? (
          <div className="py-3" role="status">
            <div className="small mb-2">{t.uploading(progress)}</div>
            <div className="progress" role="progressbar" aria-label={t.uploading(progress)} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
              <div className="progress-bar" style={{ width: `${progress}%` }} />
            </div>
          </div>
        ) : value ? (
          <div className="d-flex align-items-center gap-3 flex-wrap">
            {isImage && previewSrc ? (
              <img src={previewSrc} alt="" className={`dropzone-thumb ${round ? 'is-round' : ''}`} />
            ) : isImage ? (
              <span className={round ? 'dropzone-placeholder-round' : 'dropzone-pdf'} aria-hidden="true">
                <i className="bi bi-image" />
              </span>
            ) : (
              <span className="dropzone-pdf" aria-hidden="true">
                <i className="bi bi-file-earmark-pdf" />
              </span>
            )}
            <div className="flex-grow-1 min-w-0">
              <div className="fw-medium text-truncate">{value.originalName}</div>
              <div className="small text-body-secondary">
                {isImage ? '' : `${t.pdf} · `}
                {formatSize(value.sizeBytes)} · <span className="text-success-emphasis">{t.uploaded}</span>
              </div>
            </div>
            <div className="d-flex gap-2">
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={pick} disabled={disabled} aria-label={t.replaceFile(value.originalName)}>
                <i className="bi bi-arrow-repeat me-1" aria-hidden="true" />
                {t.replace}
              </button>
              <button type="button" className="btn btn-sm btn-outline-danger" onClick={remove} disabled={disabled} aria-label={t.removeFile(value.originalName)}>
                <i className="bi bi-trash me-1" aria-hidden="true" />
                {t.remove}
              </button>
            </div>
          </div>
        ) : (
          <div className="dropzone-empty">
            {round ? (
              <span className="dropzone-placeholder-round" aria-hidden="true">
                <i className="bi bi-shop" />
              </span>
            ) : (
              <i className="bi bi-cloud-arrow-up fs-2 text-body-secondary" aria-hidden="true" />
            )}
            <div>
              {dragging ? t.dropActive : t.drop}{' '}
              {!dragging && (
                <button type="button" className="btn btn-link p-0 align-baseline" onClick={pick} disabled={disabled}>
                  {t.browse}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {message && (
        <div id={`${inputId}-error`} className="invalid-feedback d-block" role="alert">
          {message}
        </div>
      )}
      {hint && (
        <div id={`${inputId}-hint`} className="form-text">
          {hint}
        </div>
      )}
    </div>
  );
}
