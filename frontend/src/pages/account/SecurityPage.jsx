import { useId, useRef, useState } from 'react';
import { changePassword } from '../../api/accountApi';
import LoadError from '../../components/common/LoadError';
import PageHeader from '../../components/common/PageHeader';
import { SUPPORT_CONTACT } from '../../config';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { getFieldErrors } from '../../utils/apiErrors';
import { validateConfirmPassword, validateNewPassword } from '../../utils/validators';
import PasswordChecklist from '../auth/PasswordChecklist';
import PasswordField from '../auth/PasswordField';
import '../auth/auth.css';

const t = vi.account.security;
const EMPTY = { currentPassword: '', newPassword: '', confirm: '' };
const FIELDS = Object.keys(EMPTY);

/** Đăng nhập và bảo mật: email đăng nhập (chỉ xem) và đổi mật khẩu */
export default function SecurityPage() {
  const title = vi.account.items.security.label;
  useDocumentTitle(title);
  const id = useId();
  const { user } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState(EMPTY);
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const refs = { currentPassword: useRef(null), newPassword: useRef(null), confirm: useRef(null) };

  const errors = {
    currentPassword: values.currentPassword ? '' : t.currentRequired,
    newPassword: validateNewPassword(values.newPassword) || (values.newPassword === values.currentPassword ? t.same : ''),
    confirm: validateConfirmPassword(values.newPassword, values.confirm),
  };
  const errorOf = (key) => serverErrors[key] || (submitted ? errors[key] : '');

  const field = (key, label, autoComplete, children, describedBy) => (
    <PasswordField
      ref={refs[key]}
      label={label}
      autoComplete={autoComplete}
      value={values[key]}
      onChange={(e) => {
        setValues((v) => ({ ...v, [key]: e.target.value }));
        setServerErrors((x) => ({ ...x, [key]: undefined }));
      }}
      error={errorOf(key)}
      describedBy={describedBy}
      disabled={busy}
      required
    >
      {children}
    </PasswordField>
  );

  const submit = async (event) => {
    event.preventDefault();
    if (busyRef.current) return;
    setSubmitted(true);
    setFormError('');
    const invalid = FIELDS.find((key) => errors[key]);
    if (invalid) {
      refs[invalid].current?.focus();
      return;
    }
    busyRef.current = true;
    setBusy(true);
    let focusKey = null;
    try {
      const { revokedSessions } = await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        signOutOthers,
      });
      setValues(EMPTY);
      setSubmitted(false);
      toast.success(revokedSessions > 0 ? t.doneRevoked(revokedSessions) : t.done);
    } catch (err) {
      const fields = getFieldErrors(err);
      setServerErrors(fields);
      focusKey = FIELDS.find((key) => fields[key]);
      if (!focusKey) setFormError(err?.message || vi.errors.generic);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
    // Ô đang bị khoá khi gửi: chờ mở khoá rồi mới đặt focus vào ô lỗi
    if (focusKey) setTimeout(() => refs[focusKey].current?.focus(), 0);
  };

  return (
    <>
      <PageHeader title={title} />
      <div className="d-grid gap-3" style={{ maxWidth: 640 }}>
        <section className="card">
          <div className="card-body">
            <label htmlFor={`${id}-email`} className="form-label fw-medium">
              {t.loginEmail}
            </label>
            <input id={`${id}-email`} type="email" className="form-control" value={user.email} readOnly aria-describedby={`${id}-email-hint`} />
            <div id={`${id}-email-hint`} className="form-text">
              {t.loginEmailHint} (<a href={`mailto:${SUPPORT_CONTACT.email}`}>{SUPPORT_CONTACT.email}</a>)
            </div>
          </div>
        </section>

        <section className="card" aria-labelledby={`${id}-password`}>
          <div className="card-body">
            <h2 id={`${id}-password`} className="h5 fw-bold mb-3">
              {t.passwordTitle}
            </h2>
            <form onSubmit={submit} noValidate>
              {/* Giúp trình quản lý mật khẩu lưu đúng tài khoản */}
              <input type="text" name="username" autoComplete="username" value={user.email} readOnly hidden />
              {field('currentPassword', t.current, 'current-password')}
              {field(
                'newPassword',
                t.next,
                'new-password',
                <PasswordChecklist id={`${id}-rules`} password={values.newPassword} />,
                `${id}-rules`,
              )}
              {field('confirm', t.confirm, 'new-password')}
              <div className="form-check mb-3">
                <input
                  id={`${id}-others`}
                  className="form-check-input"
                  type="checkbox"
                  checked={signOutOthers}
                  onChange={(e) => setSignOutOthers(e.target.checked)}
                  disabled={busy}
                />
                <label className="form-check-label" htmlFor={`${id}-others`}>
                  {t.signOutOthers}
                </label>
              </div>
              {formError && <LoadError message={formError} />}
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
                {t.submit}
              </button>
            </form>
          </div>
        </section>
      </div>
    </>
  );
}
