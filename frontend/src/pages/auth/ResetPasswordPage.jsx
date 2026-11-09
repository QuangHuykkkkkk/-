import { useId, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import * as authApi from '../../api/authApi';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { validateConfirmPassword, validateNewPassword } from '../../utils/validators';
import ApiErrorAlert from './ApiErrorAlert';
import PasswordChecklist from './PasswordChecklist';
import PasswordField from './PasswordField';
import SubmitButton from './SubmitButton';

const t = vi.auth.reset;

/** Trạng thái lỗi của liên kết (thiếu token / hết hạn). */
function LinkProblem({ title, text }) {
  return (
    <div className="text-center">
      <i className="bi bi-link-45deg display-5 text-body-tertiary d-block mb-3" aria-hidden="true" />
      <h1 className="h4 fw-bold">{title}</h1>
      <p className="text-body-secondary">{text}</p>
      <Link to="/quen-mat-khau" className="btn btn-primary w-100">
        {t.requestNew}
      </Link>
    </div>
  );
}

/** Đặt mật khẩu mới từ liên kết ?token= trong email. */
export default function ResetPasswordPage() {
  useDocumentTitle(t.title);
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();
  const toast = useToast();
  const formId = useId();

  const [values, setValues] = useState({ password: '', confirm: '' });
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [expired, setExpired] = useState(false);
  const [apiError, setApiError] = useState(null);
  const refs = { password: useRef(null), confirm: useRef(null) };

  if (!token) return <LinkProblem title={t.invalidTitle} text={t.invalidText} />;
  if (expired) return <LinkProblem title={t.expiredTitle} text={t.expiredText} />;

  const errors = {
    password: validateNewPassword(values.password),
    confirm: validateConfirmPassword(values.password, values.confirm),
  };
  const visibleError = (field) => (touched[field] || submitted ? errors[field] : '');
  const setField = (field) => (event) => setValues((prev) => ({ ...prev, [field]: event.target.value }));
  const touch = (field) => () => setTouched((prev) => ({ ...prev, [field]: true }));

  const handleSubmit = async (event) => {
    event?.preventDefault();
    setSubmitted(true);
    const firstInvalid = ['password', 'confirm'].find((field) => errors[field]);
    if (firstInvalid) {
      refs[firstInvalid].current?.focus();
      return;
    }
    setSubmitting(true);
    setApiError(null);
    try {
      await authApi.resetPassword({ token, password: values.password });
      toast.success(t.success);
      navigate('/dang-nhap', { replace: true });
    } catch (err) {
      if (err.status === 410 || err.code === 'TOKEN_EXPIRED') setExpired(true);
      else setApiError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <h1 className="h4 fw-bold mb-4">{t.title}</h1>
      <ApiErrorAlert error={apiError} onRetry={handleSubmit} retrying={submitting} />
      <form onSubmit={handleSubmit} noValidate>
        <PasswordField
          ref={refs.password}
          label={t.password}
          autoComplete="new-password"
          value={values.password}
          onChange={setField('password')}
          onBlur={touch('password')}
          error={visibleError('password')}
          describedBy={`${formId}-rules`}
          required
        >
          <PasswordChecklist id={`${formId}-rules`} password={values.password} />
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
        <SubmitButton loading={submitting}>{t.submit}</SubmitButton>
      </form>
    </>
  );
}
