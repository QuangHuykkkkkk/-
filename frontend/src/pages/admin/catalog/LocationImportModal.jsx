import { useId, useState } from 'react';
import { importLocations } from '../../../api/catalogApi';
import { clearCatalogCache } from '../../../components/catalog/catalogCache';
import AppModal from '../../../components/common/AppModal';
import { MAX_UPLOAD_BYTES } from '../../../config';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { parseCsv } from '../../../utils/csv';
import { validateFile } from '../../../utils/validators';

const t = vi.catalog.import;
const HEADER = 'code,name,parent_code,level';
const LEVELS = ['province', 'district', 'ward'];
const PREVIEW_ROWS = 20;
const MAX_ERRORS_SHOWN = 10;

/** Đọc tệp văn bản bằng FileReader */
const readText = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file, 'utf-8');
  });

/**
 * Kiểm tra sơ bộ phía giao diện (server kiểm tra lại đầy đủ, gồm cả mã cha có tồn tại hay không).
 * @returns {{ rows: { line, cells, error }[], headerError: string }}
 */
const checkRows = (table) => {
  const [header, ...dataRows] = table;
  if (!header || header.map((h) => h.toLowerCase()).join(',') !== HEADER) {
    return { rows: [], headerError: t.errors.header };
  }
  if (!dataRows.length) return { rows: [], headerError: t.errors.empty };

  const seen = new Set();
  const rows = dataRows.map((cells, index) => {
    const [code = '', name = '', parentCode = '', level = ''] = cells;
    let error = '';
    if (!/^\d{1,10}$/.test(code)) error = t.errors.code;
    else if (seen.has(code)) error = t.errors.duplicate;
    else if (!name) error = t.errors.name;
    else if (!LEVELS.includes(level)) error = t.errors.level;
    else if (level === 'province' && parentCode) error = t.errors.provinceParent;
    else if (level !== 'province' && !parentCode) error = t.errors.parent;
    seen.add(code);
    return { line: index + 2, cells: [code, name, parentCode, level], error };
  });
  return { rows, headerError: '' };
};

/**
 * Nhập khu vực từ CSV: chọn tệp → xem trước 20 dòng, đếm hợp lệ/lỗi → xác nhận mới gửi lên server.
 * @param {{ show: boolean, onHide: () => void, onImported: () => void }} props
 */
export default function LocationImportModal({ show, onHide, onImported }) {
  const fileId = useId();
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [check, setCheck] = useState(null);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [apiError, setApiError] = useState(null);

  const reset = () => {
    setFile(null);
    setFileError('');
    setCheck(null);
    setProgress(null);
    setResult(null);
    setApiError(null);
  };

  const close = () => {
    reset();
    onHide();
  };

  const handleFile = async (event) => {
    const selected = event.target.files?.[0] ?? null;
    reset();
    if (!selected) return;
    const error = validateFile(selected, { maxBytes: MAX_UPLOAD_BYTES, accept: ['.csv'] });
    if (error) {
      setFileError(error);
      return;
    }
    setFile(selected);
    setReading(true);
    try {
      setCheck(checkRows(parseCsv(await readText(selected))));
    } catch {
      setFileError(vi.errors.generic);
    } finally {
      setReading(false);
    }
  };

  const validCount = check?.rows.filter((r) => !r.error).length ?? 0;
  const invalidRows = check?.rows.filter((r) => r.error) ?? [];
  const uploading = progress !== null && !result;

  const submit = async () => {
    setApiError(null);
    setProgress(0);
    try {
      const response = await importLocations(file, (event) => {
        setProgress(Math.round(((event.loaded ?? 0) / (event.total || file.size || 1)) * 100));
      });
      setResult(response);
      clearCatalogCache('locations');
      onImported();
      toast.success(t.done(response.valid, response.invalid));
    } catch (error) {
      setProgress(null);
      setApiError(error);
    }
  };

  return (
    <AppModal
      show={show}
      size="lg"
      title={t.title}
      onHide={close}
      busy={uploading}
      footer={
        result ? (
          <button type="button" className="btn btn-primary" onClick={close}>
            {t.close}
          </button>
        ) : (
          <>
            <button type="button" className="btn btn-outline-secondary" onClick={close} disabled={uploading}>
              {vi.common.cancel}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={submit}
              disabled={!file || !check || check.headerError || validCount === 0 || uploading}
            >
              {uploading && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
              {t.confirm}
            </button>
          </>
        )
      }
    >
      <p className="small text-body-secondary mb-1">{t.format}</p>
      <p className="small text-body-secondary">
        <code>{t.example}</code>
      </p>

      {!result && (
        <div className="mb-3">
          <label htmlFor={fileId} className="form-label fw-medium">
            {t.file}
          </label>
          <input
            id={fileId}
            type="file"
            accept=".csv,text/csv"
            className={`form-control ${fileError ? 'is-invalid' : ''}`}
            onChange={handleFile}
            disabled={uploading}
            aria-invalid={fileError ? true : undefined}
            aria-describedby={fileError ? `${fileId}-error` : undefined}
          />
          {fileError && (
            <div id={`${fileId}-error`} className="invalid-feedback" role="alert">
              {fileError}
            </div>
          )}
        </div>
      )}

      {reading && (
        <p className="small text-body-secondary" role="status">
          <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
          {t.reading}
        </p>
      )}

      {check?.headerError && (
        <div className="alert alert-danger py-2" role="alert">
          {check.headerError}
        </div>
      )}

      {check && !check.headerError && !result && (
        <>
          <div className="d-flex flex-wrap gap-2 mb-2" role="status">
            <span className="badge rounded-pill badge-soft badge-soft-success badge-md">
              <i className="bi bi-check-circle" aria-hidden="true" />
              {t.validRows(validCount)}
            </span>
            <span className={`badge rounded-pill badge-soft badge-md ${invalidRows.length ? 'badge-soft-danger' : 'badge-soft-neutral'}`}>
              <i className="bi bi-x-circle" aria-hidden="true" />
              {t.invalidRows(invalidRows.length)}
            </span>
          </div>

          <h3 className="h6 mt-3">{t.preview(Math.min(PREVIEW_ROWS, check.rows.length))}</h3>
          <div className="table-responsive border rounded-3 mb-3" style={{ maxHeight: 280 }}>
            <table className="table table-sm align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th scope="col">{t.line}</th>
                  <th scope="col">code</th>
                  <th scope="col">name</th>
                  <th scope="col">parent_code</th>
                  <th scope="col">level</th>
                  <th scope="col">{vi.catalog.columns.status}</th>
                </tr>
              </thead>
              <tbody>
                {check.rows.slice(0, PREVIEW_ROWS).map((row) => (
                  <tr key={row.line} className={row.error ? 'table-danger' : ''}>
                    <td>{row.line}</td>
                    {row.cells.map((cell, i) => (
                      <td key={i} className={i === 1 ? '' : 'font-monospace'}>
                        {cell || '—'}
                      </td>
                    ))}
                    <td className="small">
                      {row.error ? (
                        <span className="text-danger-emphasis">{row.error}</span>
                      ) : (
                        <span className="text-success-emphasis">{t.statusOk}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {invalidRows.length > 0 && (
            <div className="small">
              <h3 className="h6">{t.errorsTitle}</h3>
              <ul className="mb-0">
                {invalidRows.slice(0, MAX_ERRORS_SHOWN).map((row) => (
                  <li key={row.line}>
                    {t.line} {row.line}: {row.error}
                  </li>
                ))}
                {invalidRows.length > MAX_ERRORS_SHOWN && <li>{t.moreErrors(invalidRows.length - MAX_ERRORS_SHOWN)}</li>}
              </ul>
            </div>
          )}
        </>
      )}

      {uploading && (
        <div className="mt-3">
          <div
            className="progress"
            role="progressbar"
            aria-label={t.uploading(progress)}
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-bar progress-bar-striped progress-bar-animated" style={{ width: `${progress}%` }} />
          </div>
          <div className="small text-body-secondary mt-1">{t.uploading(progress)}</div>
        </div>
      )}

      {apiError && (
        <div className="alert alert-danger mt-3 mb-0" role="alert">
          {apiError.message}
        </div>
      )}

      {result && (
        <div role="status">
          <div className="alert alert-success">{t.done(result.valid, result.invalid)}</div>
          {result.errors?.length > 0 && (
            <div className="small">
              <p className="fw-medium mb-1">{t.serverErrors}</p>
              <ul className="mb-0">
                {result.errors.slice(0, MAX_ERRORS_SHOWN).map((err) => (
                  <li key={`${err.line}-${err.code}`}>
                    {t.line} {err.line}: {err.message}
                  </li>
                ))}
                {result.errors.length > MAX_ERRORS_SHOWN && <li>{t.moreErrors(result.errors.length - MAX_ERRORS_SHOWN)}</li>}
              </ul>
            </div>
          )}
        </div>
      )}
    </AppModal>
  );
}
