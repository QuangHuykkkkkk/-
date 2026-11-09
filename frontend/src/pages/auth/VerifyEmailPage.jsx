import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import * as authApi from '../../api/authApi';
import { OTP_CONFIG, ROLE_HOME } from '../../config';
import useAuth from '../../hooks/useAuth';
import useCountdown from '../../hooks/useCountdown';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { formatCountdown, maskEmail } from '../../utils/format';
import ApiErrorAlert from './ApiErrorAlert';
import './auth.css';

const t = vi.auth.verify;
const LENGTH = OTP_CONFIG.length;
const EMPTY = Array(LENGTH).fill('');

/** Màn hình chào NTD sau khi xác thực: checklist 3 bước. */
function EmployerWelcome() {
  const steps = [
    { label: t.employerSteps[0], to: '/ntd/ho-so-don-vi', icon: 'bi-building' },
    { label: t.employerSteps[1], to: '/ntd/xac-minh', icon: 'bi-patch-check' },
    { label: t.employerSteps[2], to: '/ntd/tin-tuyen-dung', icon: 'bi-megaphone' },
  ];
  return (
    <div className="text-center">
      <i className="bi bi-check-circle-fill text-success display-5 d-block mb-3" aria-hidden="true" />
      <h1 className="h4 fw-bold">{t.employerWelcomeTitle}</h1>
      <p className="text-body-secondary">{t.employerWelcomeText}</p>
      <ol className="list-group list-group-numbered text-start mb-4">
        {steps.map((step) => (
          <li key={step.to} className="list-group-item d-flex align-items-center gap-2">
            <i className={`bi ${step.icon} text-primary-emphasis`} aria-hidden="true" />
            <Link to={step.to} className="stretched-link text-body text-decoration-none">
              {step.label}
            </Link>
            <i className="bi bi-chevron-right ms-auto text-body-secondary" aria-hidden="true" />
          </li>
        ))}
      </ol>
      <Link to={ROLE_HOME.employer} className="btn btn-primary w-100">
        {t.employerGo}
      </Link>
    </div>
  );
}

/** Xác thực email bằng mã OTP 6 chữ số. */
export default function VerifyEmailPage() {
  useDocumentTitle(t.title);
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, verifyEmail } = useAuth();

  const email = location.state?.email || (user?.status === 'unverified' ? user.email : '');
  const autoResend = Boolean(location.state?.resend);

  const [digits, setDigits] = useState(EMPTY);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState(null); // { type: 'invalid'|'expired'|'locked'|'api', attemptsLeft?, message? }
  const [shake, setShake] = useState(false);
  const [notice, setNotice] = useState('');
  const [resending, setResending] = useState(false);
  const [showEmployerWelcome, setShowEmployerWelcome] = useState(false);
  const [resendLeft, startResendCountdown] = useCountdown(autoResend ? 0 : OTP_CONFIG.resendCooldownSeconds);
  const [lockLeft, startLockCountdown] = useCountdown(0);

  const inputsRef = useRef([]);
  const lastSubmitted = useRef('');
  const justVerified = useRef(false);
  const autoResendDone = useRef(false);

  const locked = lockLeft > 0;
  const code = digits.join('');

  const focusInput = (index) => inputsRef.current[Math.max(0, Math.min(LENGTH - 1, index))]?.focus();

  const submit = useCallback(
    async (otp) => {
      lastSubmitted.current = otp;
      setVerifying(true);
      setError(null);
      setNotice('');
      justVerified.current = true;
      try {
        const verifiedUser = await verifyEmail({ email, otp });
        toast.success(t.success);
        if (verifiedUser.role === 'employer') setShowEmployerWelcome(true);
        else navigate(ROLE_HOME[verifiedUser.role] ?? '/', { replace: true });
      } catch (err) {
        justVerified.current = false;
        if (err.status === 0) {
          setError({ type: 'api', message: err.message }); // lỗi mạng: giữ nguyên mã đã nhập
          return;
        }
        setDigits(EMPTY);
        lastSubmitted.current = '';
        if (err.code === 'OTP_INVALID') {
          setError({ type: 'invalid', attemptsLeft: err.data?.attemptsLeft });
          setShake(true);
        } else if (err.code === 'OTP_EXPIRED' || err.status === 410) {
          setError({ type: 'expired' });
        } else if (err.code === 'TOO_MANY_ATTEMPTS' || err.status === 429) {
          setError({ type: 'locked' });
          startLockCountdown(err.data?.retryAfterSeconds ?? 15 * 60);
        } else {
          setError({ type: 'api', message: err.message });
        }
        setTimeout(() => focusInput(0), 0);
      } finally {
        setVerifying(false);
      }
    },
    [email, verifyEmail, toast, navigate, startLockCountdown],
  );

  const resend = useCallback(async () => {
    setResending(true);
    setNotice('');
    try {
      await authApi.resendOtp({ email });
      setNotice(t.resent);
      setDigits(EMPTY);
      setError((prev) => (prev?.type === 'expired' || prev?.type === 'invalid' ? null : prev));
      startResendCountdown(OTP_CONFIG.resendCooldownSeconds);
      focusInput(0);
    } catch (err) {
      if (err.status === 429) startResendCountdown(err.data?.retryAfterSeconds ?? OTP_CONFIG.resendCooldownSeconds);
      else toast.error(err.message);
    } finally {
      setResending(false);
    }
  }, [email, startResendCountdown, toast]);

  // Đến từ trang đăng nhập (EMAIL_UNVERIFIED): tự gửi lại mã một lần
  useEffect(() => {
    if (autoResend && email && !autoResendDone.current) {
      autoResendDone.current = true;
      resend();
    }
  }, [autoResend, email, resend]);

  // Tự gửi khi đủ 6 số
  useEffect(() => {
    if (code.length === LENGTH && !verifying && !locked && code !== lastSubmitted.current) {
      submit(code);
    }
  }, [code, verifying, locked, submit]);

  if (showEmployerWelcome) return <EmployerWelcome />;

  if (user?.status === 'active' && !justVerified.current) {
    return <Navigate replace to={ROLE_HOME[user.role] ?? '/'} />;
  }

  if (!email) {
    return (
      <div className="text-center">
        <i className="bi bi-envelope-exclamation display-5 text-body-tertiary d-block mb-3" aria-hidden="true" />
        <h1 className="h4 fw-bold">{t.noEmailTitle}</h1>
        <p className="text-body-secondary">{t.noEmailText}</p>
        <div className="d-grid gap-2">
          <Link to="/dang-ky" className="btn btn-primary">
            {vi.common.register}
          </Link>
          <Link to="/dang-nhap" className="btn btn-outline-primary">
            {vi.common.login}
          </Link>
        </div>
      </div>
    );
  }

  const fill = (start, text) => {
    const chars = text.replace(/\D/g, '').slice(0, LENGTH - start).split('');
    if (!chars.length) return;
    setDigits((prev) => {
      const next = [...prev];
      chars.forEach((char, i) => {
        next[start + i] = char;
      });
      return next;
    });
    focusInput(start + chars.length);
  };

  const handleChange = (index, event) => {
    const value = event.target.value.replace(/\D/g, '');
    if (!value) {
      setDigits((prev) => prev.map((d, i) => (i === index ? '' : d)));
      return;
    }
    if (value.length > 1) {
      fill(index, value); // tự động điền (autofill) cả mã
      return;
    }
    setDigits((prev) => prev.map((d, i) => (i === index ? value : d)));
    focusInput(index + 1);
  };

  const handleKeyDown = (index, event) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault();
      setDigits((prev) => prev.map((d, i) => (i === index - 1 ? '' : d)));
      focusInput(index - 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusInput(index - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusInput(index + 1);
    }
  };

  const handlePaste = (index, event) => {
    event.preventDefault();
    const text = event.clipboardData.getData('text');
    const digitsOnly = text.replace(/\D/g, '');
    fill(digitsOnly.length >= LENGTH ? 0 : index, digitsOnly);
  };

  const errorMessage =
    error?.type === 'invalid'
      ? t.invalid(error.attemptsLeft ?? 0)
      : error?.type === 'expired'
        ? t.expired
        : error?.type === 'locked'
          ? `${t.tooMany} ${locked ? t.waitFor(formatCountdown(lockLeft)) : ''}`
          : '';

  return (
    <>
      <div className="text-center mb-4">
        <i className="bi bi-envelope-check display-6 text-primary-emphasis d-block mb-2" aria-hidden="true" />
        <h1 className="h4 fw-bold">{t.title}</h1>
        <p className="text-body-secondary mb-0">
          {t.sentTo(maskEmail(email))}{' '}
          <Link to="/dang-ky" className="text-nowrap">
            {t.changeEmail}
          </Link>
        </p>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (code.length === LENGTH) submit(code);
        }}
        noValidate
      >
        <fieldset disabled={locked || verifying}>
          <legend className="visually-hidden">{t.title}</legend>
          <div
            className={`otp-group ${shake ? 'is-shaking' : ''}`}
            onAnimationEnd={() => setShake(false)}
          >
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(el) => {
                  inputsRef.current[index] = el;
                }}
                className={`form-control otp-input ${errorMessage ? 'is-invalid' : ''}`}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete={index === 0 ? 'one-time-code' : 'off'}
                maxLength={index === 0 ? LENGTH : 1}
                value={digit}
                aria-label={t.digitLabel(index + 1, LENGTH)}
                aria-invalid={errorMessage ? true : undefined}
                aria-describedby={errorMessage ? 'otp-error' : undefined}
                autoFocus={index === 0}
                onChange={(event) => handleChange(index, event)}
                onKeyDown={(event) => handleKeyDown(index, event)}
                onPaste={(event) => handlePaste(index, event)}
                onFocus={(event) => event.target.select()}
              />
            ))}
          </div>
        </fieldset>

        <div aria-live="polite" className="mt-3">
          {verifying && (
            <div className="d-flex align-items-center justify-content-center gap-2 text-body-secondary small">
              <span className="spinner-border spinner-border-sm" aria-hidden="true" />
              {t.verifying}
            </div>
          )}
          {notice && !error && <div className="alert alert-success py-2 small mb-0">{notice}</div>}
        </div>

        {errorMessage && (
          <div id="otp-error" className="alert alert-danger py-2 small mt-3 mb-0" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="mt-3">
          <ApiErrorAlert
            error={error?.type === 'api' ? error : null}
            onRetry={() => submit(code)}
            retrying={verifying}
          />
        </div>
      </form>

      <div className="text-center mt-3">
        <button
          type="button"
          className={`btn btn-link ${error?.type === 'expired' ? 'fw-semibold' : ''}`}
          onClick={resend}
          disabled={resendLeft > 0 || resending}
        >
          {resending && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
          {resendLeft > 0 ? t.resendIn(resendLeft) : t.resend}
        </button>
      </div>
    </>
  );
}
