import { useId, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import { validateConfirmPassword, validateEmail, validateNewPassword } from '../../utils/validators';
import ApiErrorAlert from './ApiErrorAlert';
import PasswordChecklist from './PasswordChecklist';
import PasswordField from './PasswordField';
import SubmitButton from './SubmitButton';
import TextField from './TextField';
import './auth.css';

const t = vi.auth.register;

const ROLE_OPTIONS = [
  { value: 'student', title: t.roleStudentTitle, description: t.roleStudentDesc, icon: 'bi-mortarboard' },
  { value: 'employer', title: t.roleEmployerTitle, description: t.roleEmployerDesc, icon: 'bi-shop' },
];

const ROLE_PARAM = { ntd: 'employer', sv: 'student' };

const validate = (values) => ({
  email: validateEmail(values.email),
  password: validateNewPassword(values.password),
  confirm: validateConfirmPassword(values.password, values.confirm),
  terms: values.terms ? '' : vi.validation.termsRequired,
});

/** Đăng ký — 2 bước trên cùng một trang: chọn vai trò → nhập thông tin. */
export default function RegisterPage() {
  useDocumentTitle(t.title);
  const [searchParams] = useSearchParams();
  const presetRole = ROLE_PARAM[searchParams.get('vai-tro')] ?? '';
  const navigate = useNavigate();
  const { register } = useAuth();
  const formId = useId();

  const [step, setStep] = useState(presetRole ? 2 : 1);
  const [role, setRole] = useState(presetRole);
  const [roleError, setRoleError] = useState('');
  const [values, setValues] = useState({ email: '', password: '', confirm: '', terms: false });
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [emailTaken, setEmailTaken] = useState(false);
  const [apiError, setApiError] = useState(null);

  const refs = { email: useRef(null), password: useRef(null), confirm: useRef(null), terms: useRef(null) };
  const errors = validate(values);
  const visibleError = (field) => (touched[field] || submitted ? errors[field] : '');

  const setField = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setValues((prev) => ({ ...prev, [field]: value }));
    if (field === 'email') setEmailTaken(false);
  };
  const touch = (field) => () => setTouched((prev) => ({ ...prev, [field]: true }));

  const goToForm = () => {
    if (!role) {
      setRoleError(vi.validation.roleRequired);
      return;
    }
    setRoleError('');
    setStep(2);
  };

  const handleSubmit = async (event) => {
    event?.preventDefault();
    setSubmitted(true);
    const firstInvalid = ['email', 'password', 'confirm', 'terms'].find((field) => errors[field]);
    if (firstInvalid) {
      refs[firstInvalid].current?.focus();
      return;
    }

    setSubmitting(true);
    setApiError(null);
    try {
      const email = values.email.trim().toLowerCase();
      await register({ email, password: values.password, role });
      navigate('/xac-thuc-email', { state: { email } });
    } catch (error) {
      if (error.status === 409 || error.code === 'EMAIL_TAKEN') {
        setEmailTaken(true);
        refs.email.current?.focus();
      } else {
        setApiError(error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const emailError = emailTaken ? (
    <>
      {t.emailTaken} <Link to="/dang-nhap">{vi.common.login}</Link> ·{' '}
      <Link to="/quen-mat-khau">{vi.auth.login.forgot}</Link>
    </>
  ) : (
    visibleError('email')
  );

  const selectedRole = ROLE_OPTIONS.find((option) => option.value === role);

  return (
    <>
      <p className="small text-body-secondary mb-1">{t.step(step)}</p>
      <h1 className="h4 fw-bold mb-4">{t.title}</h1>

      {step === 1 && (
        <>
          <fieldset>
            <legend className="fs-6 fw-semibold mb-3">{t.chooseRole}</legend>
            <div className="d-grid gap-3">
              {ROLE_OPTIONS.map((option) => (
                <div key={option.value}>
                  <input
                    type="radio"
                    className="btn-check"
                    name={`${formId}-role`}
                    id={`${formId}-${option.value}`}
                    value={option.value}
                    checked={role === option.value}
                    onChange={() => {
                      setRole(option.value);
                      setRoleError('');
                    }}
                    aria-describedby={`${formId}-role-note`}
                  />
                  <label className="card role-card p-3" htmlFor={`${formId}-${option.value}`}>
                    <span className="d-flex align-items-center gap-3">
                      <span className="role-card-icon" aria-hidden="true">
                        <i className={`bi ${option.icon}`} />
                      </span>
                      <span className="flex-grow-1">
                        <span className="d-block fw-semibold">{option.title}</span>
                        <span className="d-block small text-body-secondary">{option.description}</span>
                      </span>
                      <i className="bi bi-check-circle-fill fs-5 role-card-check" aria-hidden="true" />
                    </span>
                  </label>
                </div>
              ))}
            </div>
          </fieldset>
          <p id={`${formId}-role-note`} className="small text-body-secondary mt-3 mb-3">
            <i className="bi bi-info-circle me-1" aria-hidden="true" />
            {t.roleNote}
          </p>
          {roleError && (
            <div className="alert alert-danger py-2 small" role="alert">
              {roleError}
            </div>
          )}
          <button type="button" className="btn btn-primary w-100" onClick={goToForm}>
            {t.continue}
          </button>
        </>
      )}

      {step === 2 && (
        <form onSubmit={handleSubmit} noValidate>
          <div className="d-flex align-items-center justify-content-between bg-body-tertiary rounded-3 px-3 py-2 mb-4">
            <span className="small">
              {t.selectedRole}: <span className="fw-semibold">{selectedRole?.title}</span>
            </span>
            <button type="button" className="btn btn-sm btn-link" onClick={() => setStep(1)}>
              {t.changeRole}
            </button>
          </div>

          <ApiErrorAlert error={apiError} onRetry={handleSubmit} retrying={submitting} />

          <TextField
            ref={refs.email}
            label={t.email}
            type="email"
            autoComplete="email"
            inputMode="email"
            value={values.email}
            onChange={setField('email')}
            onBlur={touch('email')}
            error={emailError}
            required
          />

          <PasswordField
            ref={refs.password}
            label={t.password}
            autoComplete="new-password"
            value={values.password}
            onChange={setField('password')}
            onBlur={touch('password')}
            error={visibleError('password')}
            describedBy={`${formId}-pw-rules`}
            required
          >
            <PasswordChecklist id={`${formId}-pw-rules`} password={values.password} />
          </PasswordField>

          <PasswordField
            ref={refs.confirm}
            label={t.confirmPassword}
            autoComplete="new-password"
            value={values.confirm}
            onChange={setField('confirm')}
            onBlur={touch('confirm')}
            error={visibleError('confirm')}
            required
          />

          <div className="form-check mb-4">
            <input
              ref={refs.terms}
              id={`${formId}-terms`}
              type="checkbox"
              className={`form-check-input ${visibleError('terms') ? 'is-invalid' : ''}`}
              checked={values.terms}
              onChange={setField('terms')}
              onBlur={touch('terms')}
              aria-invalid={visibleError('terms') ? true : undefined}
              aria-describedby={visibleError('terms') ? `${formId}-terms-error` : undefined}
            />
            <label className="form-check-label" htmlFor={`${formId}-terms`}>
              {t.agreePrefix}
              <Link to="/dieu-khoan" target="_blank" rel="noopener">
                {t.terms}
              </Link>
              {t.and}
              <Link to="/chinh-sach-rieng-tu" target="_blank" rel="noopener">
                {t.privacy}
              </Link>
            </label>
            {visibleError('terms') && (
              <div id={`${formId}-terms-error`} className="invalid-feedback" role="alert">
                {visibleError('terms')}
              </div>
            )}
          </div>

          <SubmitButton loading={submitting}>{t.submit}</SubmitButton>
        </form>
      )}

      <p className="text-center small mt-4 mb-0">
        {t.haveAccount} <Link to="/dang-nhap">{vi.common.login}</Link>
      </p>
    </>
  );
}
