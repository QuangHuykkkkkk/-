import { useEffect, useId, useRef, useState } from 'react';
import * as reportApi from '../../api/reportApi';
import vi from '../../i18n/vi';
import { disposeOverlay, Modal } from '../../utils/bootstrap';

const t = vi.report;
const REASONS = Object.keys(vi.admin.reports.reasons);

/**
 * Hộp thoại báo cáo vi phạm một tin tuyển dụng / nhà tuyển dụng.
 * @param {object} props
 * @param {boolean} props.show
 * @param {'job'|'employer'} props.targetType
 * @param {number} props.targetId
 * @param {() => void} props.onClose
 * @param {() => void} props.onSent
 */
export default function ReportDialog({ show, targetType, targetId, onClose, onSent }) {
  const ref = useRef(null);
  const instanceRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const ids = { title: useId(), reason: useId(), desc: useId(), evidence: useId() };
  const [values, setValues] = useState({ reason: 'scam', description: '', evidenceUrl: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const element = ref.current;
    const instance = Modal.getOrCreateInstance(element);
    instanceRef.current = instance;
    const hidden = () => onCloseRef.current();
    element.addEventListener('hidden.bs.modal', hidden);
    return () => {
      element.removeEventListener('hidden.bs.modal', hidden);
      disposeOverlay(instance, element);
    };
  }, []);

  useEffect(() => {
    if (show) {
      setValues({ reason: 'scam', description: '', evidenceUrl: '' });
      setErrors({});
      instanceRef.current?.show();
    } else {
      instanceRef.current?.hide();
    }
  }, [show]);

  const set = (field) => (e) => setValues((prev) => ({ ...prev, [field]: e.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await reportApi.createReport({
        targetType,
        targetId,
        reason: values.reason,
        description: values.description,
        ...(values.evidenceUrl.trim() && { evidenceUrl: values.evidenceUrl.trim() }),
      });
      onSent();
    } catch (error) {
      setErrors(error.data?.errors ?? { form: error.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={ref} className="modal fade" tabIndex={-1} aria-labelledby={ids.title} aria-hidden="true">
      <div className="modal-dialog modal-dialog-centered">
        <form className="modal-content" onSubmit={submit} noValidate>
          <div className="modal-header">
            <h2 className="modal-title fs-5" id={ids.title}>
              <i className="bi bi-flag text-danger me-2" aria-hidden="true" />
              {t.title}
            </h2>
            <button type="button" className="btn-close" data-bs-dismiss="modal" aria-label={vi.common.close} disabled={busy} />
          </div>
          <div className="modal-body">
            <p className="small text-body-secondary">{t.intro}</p>
            {errors.form && <div className="alert alert-danger py-2 small">{errors.form}</div>}

            <label htmlFor={ids.reason} className="form-label fw-medium">
              {t.reason}
            </label>
            <select id={ids.reason} className="form-select mb-3" value={values.reason} onChange={set('reason')}>
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {vi.admin.reports.reasons[r]}
                </option>
              ))}
            </select>

            <label htmlFor={ids.desc} className="form-label fw-medium">
              {t.description} <span className="text-danger">*</span>
            </label>
            <textarea
              id={ids.desc}
              className={`form-control ${errors.description ? 'is-invalid' : ''}`}
              rows={4}
              maxLength={1000}
              placeholder={t.descriptionPlaceholder}
              value={values.description}
              onChange={set('description')}
            />
            {errors.description && <div className="invalid-feedback">{errors.description}</div>}
            <div className="form-text text-end">{values.description.length}/1000</div>

            <label htmlFor={ids.evidence} className="form-label fw-medium mt-2">
              {t.evidence}
            </label>
            <input
              id={ids.evidence}
              type="url"
              className={`form-control ${errors.evidenceUrl ? 'is-invalid' : ''}`}
              placeholder={t.evidencePlaceholder}
              value={values.evidenceUrl}
              onChange={set('evidenceUrl')}
            />
            {errors.evidenceUrl && <div className="invalid-feedback">{errors.evidenceUrl}</div>}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline-secondary" data-bs-dismiss="modal" disabled={busy}>
              {vi.common.cancel}
            </button>
            <button type="submit" className="btn btn-danger" disabled={busy || values.description.trim().length < 10}>
              {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
              {t.submit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
