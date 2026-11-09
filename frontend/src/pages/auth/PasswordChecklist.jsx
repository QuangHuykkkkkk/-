import vi from '../../i18n/vi';
import { passwordRules, passwordStrength } from '../../utils/validators';

const STRENGTH_COLORS = ['bg-danger', 'bg-danger', 'bg-warning', 'bg-success', 'bg-success'];

/**
 * Thanh độ mạnh (.progress) + danh sách điều kiện tick dần.
 * @param {object} props
 * @param {string} props.id        id để ô mật khẩu tham chiếu qua aria-describedby
 * @param {string} props.password
 */
export default function PasswordChecklist({ id, password }) {
  const score = passwordStrength(password);
  const rules = passwordRules(password);
  const levelLabel = vi.password.strengthLevels[score];

  return (
    <div id={id} className="mt-2">
      <div
        className="progress password-strength"
        role="progressbar"
        aria-label={vi.password.strength}
        aria-valuenow={score}
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuetext={levelLabel}
      >
        <div className={`progress-bar ${STRENGTH_COLORS[score]}`} style={{ width: `${(score / 4) * 100}%` }} />
      </div>
      {password && (
        <div className="small text-body-secondary mt-1">
          {vi.password.strength}: <span className="fw-semibold">{levelLabel}</span>
        </div>
      )}
      <ul className="list-unstyled small mt-2 mb-0 password-rules" aria-live="polite">
        {rules.map((rule) => (
          <li key={rule.id} className={rule.passed ? 'text-success-emphasis' : 'text-body-secondary'}>
            <i className={`bi ${rule.passed ? 'bi-check-circle-fill' : 'bi-circle'}`} aria-hidden="true" />
            {rule.label}
            <span className="visually-hidden">: {rule.passed ? vi.password.ruleMet : vi.password.ruleNotMet}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
