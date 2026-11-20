import { useId } from 'react';
import vi from '../../i18n/vi';

const t = vi.studentProfile.privacy;

/** Minh hoạ nhỏ: nhà tuyển dụng thấy gì với mỗi lựa chọn */
function Preview({ showContact }) {
  return (
    <div className="privacy-preview mt-2" aria-hidden="true">
      <div className="text-body-secondary mb-1">{t.employerSees}</div>
      <div>
        <i className="bi bi-person me-1" />
        Nguyễn Minh A · ĐH Kinh tế
      </div>
      <div>
        <i className="bi bi-telephone me-1" />
        {showContact ? '0912 345 678' : <span className="is-masked">••••••••••</span>}
      </div>
      <div>
        <i className="bi bi-envelope me-1" />
        {showContact ? 'minha@email.vn' : <span className="is-masked">••••@•••••</span>}
      </div>
    </div>
  );
}

/**
 * Hai radio card chọn khi nào NTD thấy SĐT/email: on_apply | on_interview.
 * @param {object} props
 * @param {'on_apply'|'on_interview'} props.value
 * @param {(value: string) => void} props.onChange
 * @param {boolean} [props.disabled]
 */
export default function PrivacyOptions({ value, onChange, disabled }) {
  const name = useId();
  const options = [
    { value: 'on_apply', label: t.onApply, text: t.onApplyText, icon: 'bi-send', contact: true },
    { value: 'on_interview', label: t.onInterview, text: t.onInterviewText, icon: 'bi-calendar-event', contact: false },
  ];
  return (
    <fieldset disabled={disabled}>
      <legend className="fs-6 fw-semibold mb-2">{t.legend}</legend>
      <div className="row g-2">
        {options.map((o) => (
          <div className="col-md-6" key={o.value}>
            <label className={`card h-100 p-3 ${value === o.value ? 'border-primary border-2' : ''}`} style={{ cursor: 'pointer' }} htmlFor={`${name}-${o.value}`}>
              <div className="d-flex gap-2">
                <input
                  className="form-check-input mt-1 flex-shrink-0"
                  type="radio"
                  name={name}
                  id={`${name}-${o.value}`}
                  value={o.value}
                  checked={value === o.value}
                  onChange={() => onChange(o.value)}
                />
                <div>
                  <div className="fw-semibold">
                    <i className={`bi ${o.icon} me-1`} aria-hidden="true" />
                    {o.label}
                  </div>
                  <div className="small text-body-secondary">{o.text}</div>
                  <Preview showContact={o.contact} />
                </div>
              </div>
            </label>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
