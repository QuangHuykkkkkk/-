import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as authApi from '../../api/authApi';
import { FORGOT_PASSWORD_COOLDOWN_SECONDS } from '../../config';
import useCountdown from '../../hooks/useCountdown';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import { validateEmail } from '../../utils/validators';
import ApiErrorAlert from './ApiErrorAlert';
import SubmitButton from './SubmitButton';
import TextField from './TextField';

const t = vi.auth.forgot;

/** Quên mật khẩu — luôn hiện cùng một thông báo, không tiết lộ email có tồn tại hay không. */
export default function ForgotPasswordPage() {
  useDocumentTitle(t.title);
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [cooldown, startCooldown] = useCountdown(0);
  const emailRef = useRef(null);

  const error = validateEmail(email);
  const visibleError = touched || submitted ? error : '';

  const handleSubmit = async (event) => {
    event?.preventDefault();
    setSubmitted(true);
    if (error) {
      emailRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setApiError(null);
    try {
      await authApi.forgotPassword({ email: email.trim().toLowerCase() });
      setSent(true);
      startCooldown(FORGOT_PASSWORD_COOLDOWN_SECONDS);
    } catch (err) {
      setApiError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <h1 className="h4 fw-bold mb-2">{t.title}</h1>
      <p className="text-body-secondary small mb-4">{t.description}</p>

      {sent && (
        <div className="alert alert-success d-flex gap-2 small" role="status">
          <i className="bi bi-envelope-check" aria-hidden="true" />
          {t.sent}
        </div>
      )}

      <ApiErrorAlert error={apiError} onRetry={handleSubmit} retrying={submitting} />

      <form onSubmit={handleSubmit} noValidate>
        <TextField
          ref={emailRef}
          label={t.email}
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setTouched(true)}
          error={visibleError}
          required
        />

        {sent ? (
          <button type="submit" className="btn btn-outline-primary w-100" disabled={cooldown > 0 || submitting}>
            {submitting && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            {cooldown > 0 ? t.resendIn(cooldown) : t.resend}
          </button>
        ) : (
          <SubmitButton loading={submitting}>{t.submit}</SubmitButton>
        )}
      </form>

      <p className="text-center small mt-4 mb-0">
        <Link to="/dang-nhap">
          <i className="bi bi-arrow-left me-1" aria-hidden="true" />
          {t.backToLogin}
        </Link>
      </p>
    </>
  );
}
