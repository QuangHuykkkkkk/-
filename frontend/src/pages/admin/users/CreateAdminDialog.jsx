import { useEffect, useId, useRef, useState } from 'react';
import * as adminApi from '../../../api/adminApi';
import vi from '../../../i18n/vi';
import { disposeOverlay, Modal } from '../../../utils/bootstrap';
import PasswordField from '../../auth/PasswordField';
import TextField from '../../auth/TextField';

const t = vi.admin.users;

/**
 * Hộp thoại tạo tài khoản quản trị viên.
 * @param {{ show: boolean, onClose: () => void, onCreated: (user: object) => void }} props
 */
export default function CreateAdminDialog({ show, onClose, onCreated }) {
  const ref = useRef(null);
  const instanceRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const titleId = useId();
  const [values, setValues] = useState({ email: '', fullName: '', password: '' });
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
      setValues({ email: '', fullName: '', password: '' });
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
      const user = await adminApi.createAdmin(values);
      onCreated(user);
    } catch (error) {
      setErrors(error.data?.errors ?? { form: error.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={ref} className="modal fade" tabIndex={-1} aria-labelledby={titleId} aria-hidden="true">
      <div className="modal-dialog modal-dialog-centered">
        <form className="modal-content" onSubmit={submit} noValidate>
          <div className="modal-header">
            <h2 className="modal-title fs-5" id={titleId}>
              {t.createTitle}
            </h2>
            <button type="button" className="btn-close" data-bs-dismiss="modal" aria-label={vi.common.close} disabled={busy} />
          </div>
          <div className="modal-body">
            <p className="small text-body-secondary">{t.createText}</p>
            {errors.form && <div className="alert alert-danger py-2 small">{errors.form}</div>}
            <TextField label={t.email} type="email" autoComplete="off" value={values.email} onChange={set('email')} error={errors.email} required />
            <TextField label={t.fullName} value={values.fullName} onChange={set('fullName')} error={errors.fullName} maxLength={100} required />
            <PasswordField
              label={t.password}
              autoComplete="new-password"
              value={values.password}
              onChange={set('password')}
              error={errors.password}
              required
            >
              <div className="form-text">{t.passwordHint}</div>
            </PasswordField>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline-secondary" data-bs-dismiss="modal" disabled={busy}>
              {vi.common.cancel}
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
              {t.create}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
