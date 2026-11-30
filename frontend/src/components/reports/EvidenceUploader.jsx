import { useEffect, useId, useRef, useState } from 'react';
import { uploadFile } from '../../api/filesApi';
import vi from '../../i18n/vi';
import { getFieldErrors } from '../../utils/apiErrors';
import { validateFile } from '../../utils/validators';
import '../common/FileDropzone.css';
import './Reports.css';

const t = vi.reports;
const ACCEPT = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];
let nextKey = 1;

/**
 * Tải nhiều tệp bằng chứng: kéo thả / chọn tệp, tiến trình từng tệp, xem trước ảnh.
 * @param {object} props
 * @param {{ maxEvidence: number, maxEvidenceMb: number }} props.config
 * @param {(state: { ids: number[], uploading: boolean }) => void} props.onChange
 * @param {string} [props.error]
 * @param {boolean} [props.disabled]
 */
export default function EvidenceUploader({ config, onChange, error, disabled }) {
  const id = useId();
  const inputRef = useRef(null);
  const [items, setItems] = useState([]);
  const [dragging, setDragging] = useState(false);
  const itemsRef = useRef(items);
  const controllers = useRef(new Map());
  const alive = useRef(true);
  itemsRef.current = items;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const valid = items.filter((item) => !item.error);
  const full = valid.length >= config.maxEvidence;

  useEffect(() => {
    onChangeRef.current({
      ids: items.filter((item) => item.file).map((item) => item.file.id),
      uploading: items.some((item) => !item.file && !item.error),
    });
  }, [items]);

  // Đóng form: huỷ các lượt tải dở và giải phóng ảnh xem trước
  useEffect(() => {
    alive.current = true;
    const pending = controllers.current;
    return () => {
      alive.current = false;
      pending.forEach((controller) => controller.abort());
      itemsRef.current.forEach((item) => item.preview && URL.revokeObjectURL(item.preview));
    };
  }, []);

  const patch = (key, changes) => alive.current && setItems((list) => list.map((item) => (item.key === key ? { ...item, ...changes } : item)));

  const start = async (file) => {
    const key = nextKey;
    nextKey += 1;
    const invalid = validateFile(file, { maxBytes: config.maxEvidenceMb * 1024 * 1024, accept: ACCEPT });
    const preview = !invalid && file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
    setItems((list) => [...list, { key, name: file.name, progress: 0, preview, file: null, error: invalid || '' }]);
    if (invalid) return;
    const controller = new AbortController();
    controllers.current.set(key, controller);
    try {
      const uploaded = await uploadFile(file, 'report_evidence', (progress) => patch(key, { progress }), controller.signal);
      patch(key, { file: uploaded, progress: 100 });
    } catch (err) {
      if (!controller.signal.aborted) patch(key, { error: getFieldErrors(err).file ?? err?.message ?? vi.files.failed });
    } finally {
      controllers.current.delete(key);
    }
  };

  const addFiles = (fileList) => {
    const room = config.maxEvidence - valid.length;
    [...fileList].slice(0, Math.max(room, 0)).forEach(start);
  };

  const remove = (item) => {
    controllers.current.get(item.key)?.abort();
    if (item.preview) URL.revokeObjectURL(item.preview);
    setItems((list) => list.filter((x) => x.key !== item.key));
  };

  return (
    <div>
      <label htmlFor={id} className="form-label fw-semibold">
        {t.evidence}
      </label>
      <div
        className={`dropzone ${dragging ? 'is-dragging' : ''} ${error ? 'is-invalid' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !full) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) addFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          multiple
          className="visually-hidden"
          accept={ACCEPT.join(',')}
          disabled={disabled || full}
          aria-describedby={`${id}-rule ${id}-note`}
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="text-center small">
          {full ? (
            t.evidenceFull(config.maxEvidence)
          ) : (
            <>
              <i className="bi bi-cloud-arrow-up me-1" aria-hidden="true" />
              {t.evidenceDrop}{' '}
              <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => inputRef.current?.click()} disabled={disabled}>
                {t.evidenceBrowse}
              </button>
            </>
          )}
        </div>
      </div>

      {items.length > 0 && (
        <ul className="list-unstyled d-grid gap-2 mt-2 mb-0">
          {items.map((item) => (
            <li key={item.key} className="d-flex align-items-center gap-2 border rounded p-2">
              {item.preview ? (
                <img src={item.preview} alt="" className="evidence-thumb" />
              ) : (
                <span className="evidence-thumb" aria-hidden="true">
                  <i className={`bi ${item.error ? 'bi-exclamation-triangle' : 'bi-file-earmark-pdf'}`} />
                </span>
              )}
              <div className="flex-grow-1 min-w-0">
                <div className="small text-truncate">{item.name}</div>
                {item.error && (
                  <div className="small text-danger-emphasis" role="alert">
                    {item.error}
                  </div>
                )}
                {!item.error && !item.file && (
                  <div
                    className="progress mt-1"
                    style={{ height: 6 }}
                    role="progressbar"
                    aria-label={vi.files.uploading(item.progress)}
                    aria-valuenow={item.progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div className="progress-bar" style={{ width: `${item.progress}%` }} />
                  </div>
                )}
                {item.file && <div className="small text-success-emphasis">{vi.files.uploaded}</div>}
              </div>
              <button type="button" className="btn btn-sm btn-link text-body" onClick={() => remove(item)} disabled={disabled} aria-label={t.evidenceRemove(item.name)}>
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <div className="invalid-feedback d-block" role="alert">
          {error}
        </div>
      )}
      <div id={`${id}-rule`} className="form-text">
        {t.evidenceRule(config.maxEvidence, config.maxEvidenceMb)}
      </div>
      <div id={`${id}-note`} className="form-text fw-semibold">
        {t.evidenceNote}
      </div>
    </div>
  );
}
