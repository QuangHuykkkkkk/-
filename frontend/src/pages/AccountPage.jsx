import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import * as accountApi from '../api/accountApi';
import ConfirmDialog from '../components/common/ConfirmDialog';
import PageHeader from '../components/common/PageHeader';
import useAuth from '../hooks/useAuth';
import useDocumentTitle from '../hooks/useDocumentTitle';
import useToast from '../hooks/useToast';
import vi from '../i18n/vi';
import { formatDate, formatDateTime } from '../utils/format';
import { validateConfirmPassword, validateNewPassword } from '../utils/validators';
import ApiErrorAlert from './auth/ApiErrorAlert';
import PasswordChecklist from './auth/PasswordChecklist';
import PasswordField from './auth/PasswordField';
import SubmitButton from './auth/SubmitButton';
import TextField from './auth/TextField';

const t = vi.account;
const EMPTY_PASSWORDS = { currentPassword: '', newPassword: '', confirmPassword: '' };

function InfoRow({ label, children }) {
  return (
    <div className="row py-2 border-bottom">
      <dt className="col-sm-4 fw-normal text-body-secondary">{label}</dt>
      <dd className="col-sm-8 mb-0">{children}</dd>
    </div>
  );
}

/** Thông tin cơ bản: họ tên, số điện thoại */
function ProfileForm({ account, onSaved }) {
  const toast = useToast();
  const { setUser } = useAuth();
  const [values, setValues] = useState({ fullName: account.fullName ?? '', phone: account.phone ?? '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const dirty = values.fullName !== (account.fullName ?? '') || values.phone !== (account.phone ?? '');

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const saved = await accountApi.updateAccount({ fullName: values.fullName, phone: values.phone });
      setValues({ fullName: saved.fullName ?? '', phone: saved.phone ?? '' });
      // Tên hiển thị trên thanh trên cùng: họ tên → tên đơn vị → phần trước @ của email
      setUser?.((prev) =>
        prev ? { ...prev, displayName: saved.fullName || saved.employer?.companyName || saved.email.split('@')[0] } : prev,
      );
      onSaved(saved);
      toast.success(t.saved);
    } catch (error) {
      setErrors(error.data?.errors ?? { form: error.message });
    } finally {
      setBusy(false);
    }
  };

  const set = (field) => (e) => setValues((prev) => ({ ...prev, [field]: e.target.value }));

  return (
    <form onSubmit={submit} noValidate>
      {errors.form && <div className="alert alert-danger py-2 small">{errors.form}</div>}
      <TextField
        label={t.fullName}
        value={values.fullName}
        onChange={set('fullName')}
        error={errors.fullName}
        hint={account.role === 'employer' ? t.fullNameHint.employer : t.fullNameHint.default}
        autoComplete="name"
        maxLength={100}
      />
      <TextField
        label={t.phone}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder={t.phonePlaceholder}
        value={values.phone}
        onChange={set('phone')}
        error={errors.phone}
        hint={t.phoneHint}
        maxLength={15}
      />
      <SubmitButton loading={busy} className="btn btn-primary" disabled={busy || !dirty}>
        {t.save}
      </SubmitButton>
    </form>
  );
}

/** Đổi mật khẩu — kiểm tra phía client giống quy tắc backend */
function PasswordForm({ onChanged }) {
  const toast = useToast();
  const formId = useId();
  const [values, setValues] = useState(EMPTY_PASSWORDS);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const set = (field) => (e) => setValues((prev) => ({ ...prev, [field]: e.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!values.currentPassword) next.currentPassword = vi.validation.passwordRequired;
    const newError = validateNewPassword(values.newPassword);
    if (newError) next.newPassword = newError;
    const confirmError = validateConfirmPassword(values.newPassword, values.confirmPassword);
    if (confirmError) next.confirmPassword = confirmError;
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      await accountApi.changePassword(values);
      setValues(EMPTY_PASSWORDS);
      toast.success(t.passwordChanged);
      onChanged();
    } catch (error) {
      setErrors(error.data?.errors ?? { form: error.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <p className="small text-body-secondary">{t.passwordNote}</p>
      {errors.form && <div className="alert alert-danger py-2 small">{errors.form}</div>}
      <PasswordField
        label={t.currentPassword}
        autoComplete="current-password"
        value={values.currentPassword}
        onChange={set('currentPassword')}
        error={errors.currentPassword}
        labelAction={
          <Link to="/quen-mat-khau" className="small">
            {t.forgot}
          </Link>
        }
      />
      <PasswordField
        label={t.newPassword}
        autoComplete="new-password"
        value={values.newPassword}
        onChange={set('newPassword')}
        error={errors.newPassword}
        describedBy={`${formId}-rules`}
        maxLength={72}
      >
        <PasswordChecklist id={`${formId}-rules`} password={values.newPassword} />
      </PasswordField>
      <PasswordField
        label={t.confirmPassword}
        autoComplete="new-password"
        value={values.confirmPassword}
        onChange={set('confirmPassword')}
        error={errors.confirmPassword}
        maxLength={72}
      />
      <SubmitButton loading={busy} className="btn btn-primary">
        {t.changePassword}
      </SubmitButton>
    </form>
  );
}

/**
 * Trang "Tài khoản" — dùng chung cho sinh viên, nhà tuyển dụng, admin
 * (/sinh-vien/tai-khoan, /ntd/tai-khoan, /admin/tai-khoan).
 */
export default function AccountPage() {
  useDocumentTitle(t.title);
  const toast = useToast();
  const [state, setState] = useState({ loading: true, error: null, account: null });
  const [confirmLogout, setConfirmLogout] = useState(false);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      setState({ loading: false, error: null, account: await accountApi.getAccount() });
    } catch (error) {
      setState({ loading: false, error, account: null });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const logoutOthers = async () => {
    setConfirmLogout(false);
    try {
      const { revoked } = await accountApi.logoutOthers();
      toast.success(t.loggedOutOthers(revoked));
      load();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const header = <PageHeader title={t.title} subtitle={t.subtitle} />;
  if (state.error) {
    return (
      <>
        {header}
        <ApiErrorAlert error={state.error} onRetry={load} />
      </>
    );
  }
  if (!state.account) {
    return (
      <>
        {header}
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      </>
    );
  }

  const { account } = state;
  const company = account.employer;

  return (
    <>
      {header}
      <div className="row g-4" style={{ maxWidth: 1100 }}>
        <div className="col-lg-7 d-flex flex-column gap-4">
          <section className="card">
            <div className="card-body">
              <h2 className="h5 fw-semibold mb-3">{t.sectionInfo}</h2>
              <dl className="mb-4 small">
                <InfoRow label={t.email}>
                  <span className="fw-medium">{account.email}</span>
                  <div className="text-body-tertiary">{t.emailHint}</div>
                </InfoRow>
                <InfoRow label={t.role}>{vi.roles[account.role]}</InfoRow>
                {company && (
                  <InfoRow label={t.company}>
                    <span className="fw-medium">{company.companyName}</span>
                    <div>
                      {company.verificationStatus === 'verified' ? (
                        <Link to={`/nha-tuyen-dung/${company.id}`} target="_blank">
                          {t.companyLink}
                          <i className="bi bi-box-arrow-up-right ms-1" aria-hidden="true" />
                        </Link>
                      ) : (
                        <span className="text-body-tertiary">{t.companyNotPublic}</span>
                      )}
                    </div>
                  </InfoRow>
                )}
                <InfoRow label={t.createdAt}>{formatDate(account.createdAt)}</InfoRow>
                <InfoRow label={t.lastLoginAt}>{account.lastLoginAt ? formatDateTime(account.lastLoginAt) : '—'}</InfoRow>
              </dl>
              <ProfileForm account={account} onSaved={(saved) => setState((prev) => ({ ...prev, account: saved }))} />
            </div>
          </section>

          <section className="card">
            <div className="card-body">
              <h2 className="h5 fw-semibold mb-3">{t.sectionSessions}</h2>
              <p className="mb-1">
                <i className="bi bi-laptop me-2 text-primary" aria-hidden="true" />
                {t.sessions(account.activeSessions)}
              </p>
              <p className="small text-body-secondary">{t.sessionsHint}</p>
              <button
                type="button"
                className="btn btn-outline-danger"
                disabled={account.activeSessions <= 1}
                onClick={() => setConfirmLogout(true)}
              >
                <i className="bi bi-box-arrow-right me-1" aria-hidden="true" />
                {t.logoutOthers}
              </button>
            </div>
          </section>
        </div>

        <div className="col-lg-5">
          <section className="card">
            <div className="card-body">
              <h2 className="h5 fw-semibold mb-3">{t.sectionPassword}</h2>
              <PasswordForm onChanged={load} />
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        show={confirmLogout}
        title={t.logoutOthersTitle}
        description={t.logoutOthersText}
        confirmLabel={t.logoutOthers}
        tone="danger"
        onConfirm={logoutOthers}
        onCancel={() => setConfirmLogout(false)}
      />
    </>
  );
}
