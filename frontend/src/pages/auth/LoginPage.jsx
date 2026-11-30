import { useId, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ROLE_HOME } from '../../config';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import { isSafeNext, validateEmail } from '../../utils/validators';
import ApiErrorAlert from './ApiErrorAlert';
import PasswordField from './PasswordField';
import SubmitButton from './SubmitButton';
import TextField from './TextField';

const t = vi.auth.login;

/** Câu ngữ cảnh phía trên form, dựa vào trang người dùng định vào. */
const contextMessage = (next) => {
  if (!next) return '';
  if (next.includes('bao-cao=')) return vi.reports.loginContext;
  if (next.startsWith('/sinh-vien')) return t.context.student;
  if (next.startsWith('/ntd')) return t.context.employer;
  if (next.startsWith('/admin')) return t.context.admin;
  if (next.startsWith('/viec-lam') && next.includes('ung-tuyen')) return t.context.apply;
  if (next.startsWith('/viec-lam') && next.includes('luu')) return t.context.save;
  return t.context.default;
};

const validate = (values) => ({
  email: validateEmail(values.email),
  password: values.password ? '' : vi.validation.passwordRequired,
});

/** Đăng nhập. */
export default function LoginPage() {
  useDocumentTitle(t.title);
  const [searchParams] = useSearchParams();
  const rawNext = searchParams.get('next');
  const next = isSafeNext(rawNext) ? rawNext : null;
  const navigate = useNavigate();
  const { login } = useAuth();
  const rememberId = useId();

  const [values, setValues] = useState({ email: '', password: '', remember: false });
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [credentialsError, setCredentialsError] = useState(false);
  const [apiError, setApiError] = useState(null);

  const refs = { email: useRef(null), password: useRef(null) };
  const errors = validate(values);
  const visibleError = (field) => (touched[field] || submitted ? errors[field] : '');

  const setField = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setValues((prev) => ({ ...prev, [field]: value }));
  };
  const touch = (field) => () => setTouched((prev) => ({ ...prev, [field]: true }));

  const handleSubmit = async (event) => {
    event?.preventDefault();
    setSubmitted(true);
    const firstInvalid = ['email', 'password'].find((field) => errors[field]);
    if (firstInvalid) {
      refs[firstInvalid].current?.focus();
      return;
    }

    setSubmitting(true);
    setCredentialsError(false);
    setApiError(null);
    const email = values.email.trim().toLowerCase();
    try {
      const user = await login({ email, password: values.password, remember: values.remember });
      navigate(next ?? ROLE_HOME[user.role] ?? '/', { replace: true });
    } catch (error) {
      if (error.code === 'ACCOUNT_LOCKED') {
        navigate('/tai-khoan-bi-khoa', { state: { lockReason: error.data?.lockReason } });
      } else if (error.code === 'EMAIL_UNVERIFIED') {
        navigate('/xac-thuc-email', { state: { email, resend: true } });
      } else if (error.status === 401) {
        setCredentialsError(true);
      } else {
        setApiError(error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const contextText = contextMessage(next);

  return (
    <>
      <h1 className="h4 fw-bold mb-4">{t.title}</h1>

      {contextText && (
        <div className="alert alert-info d-flex gap-2 py-2 small" role="status">
          <i className="bi bi-info-circle" aria-hidden="true" />
          {contextText}
        </div>
      )}

      {credentialsError && (
        <div className="alert alert-danger d-flex gap-2 py-2 small" role="alert">
          <i className="bi bi-exclamation-circle" aria-hidden="true" />
          {t.invalidCredentials}
        </div>
      )}

      <ApiErrorAlert error={apiError} onRetry={handleSubmit} retrying={submitting} />

      <form onSubmit={handleSubmit} noValidate>
        <TextField
          ref={refs.email}
          label={t.email}
          type="email"
          autoComplete="email"
          inputMode="email"
          value={values.email}
          onChange={setField('email')}
          onBlur={touch('email')}
          error={visibleError('email')}
          required
        />

        <PasswordField
          ref={refs.password}
          label={t.password}
          autoComplete="current-password"
          value={values.password}
          onChange={setField('password')}
          onBlur={touch('password')}
          error={visibleError('password')}
          labelAction={
            <Link to="/quen-mat-khau" className="small">
              {t.forgot}
            </Link>
          }
          required
        />

        <div className="form-check mb-4">
          <input
            id={rememberId}
            type="checkbox"
            className="form-check-input"
            checked={values.remember}
            onChange={setField('remember')}
          />
          <label className="form-check-label" htmlFor={rememberId}>
            {t.remember}
          </label>
        </div>

        <SubmitButton loading={submitting}>{t.submit}</SubmitButton>
      </form>

      <p className="text-center small mt-4 mb-0">
        {t.noAccount} <Link to="/dang-ky">{vi.common.register}</Link>
      </p>
    </>
  );
}
