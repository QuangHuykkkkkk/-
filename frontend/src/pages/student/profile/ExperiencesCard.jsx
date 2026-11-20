import { useEffect, useId, useState } from 'react';
import { createExperience, deleteExperience, updateExperience } from '../../../api/studentApi';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import EmptyState from '../../../components/common/EmptyState';
import vi from '../../../i18n/vi';
import ProfileSection, { EditActions } from './ProfileSection';

const t = vi.studentProfile;
const e = t.experience;

const monthText = (ym) => (ym ? `${ym.slice(5, 7)}/${ym.slice(0, 4)}` : '');
const thisMonth = () => new Date().toISOString().slice(0, 7);
const EMPTY = { role: '', organization: '', startMonth: '', endMonth: '', isCurrent: false, description: '' };

const validate = (v) => {
  const errors = {};
  if (!v.role.trim()) errors.role = vi.validation.fieldRequired;
  if (!v.organization.trim()) errors.organization = vi.validation.fieldRequired;
  if (!v.startMonth) errors.startMonth = vi.validation.monthRequired;
  if (!v.isCurrent) {
    if (!v.endMonth) errors.endMonth = vi.validation.monthRequired;
    else if (v.startMonth && v.endMonth < v.startMonth) errors.endMonth = vi.validation.endAfterStart ?? vi.validation.timeEndAfterStart;
  }
  return errors;
};

function ExperienceForm({ initial, onSubmit, onCancel, onChange }) {
  const baseId = useId();
  const [values, setValues] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const errors = { ...(submitted ? validate(values) : {}), ...serverErrors };

  const set = (field, value) => {
    setValues((v) => ({ ...v, [field]: value }));
    setServerErrors((x) => ({ ...x, [field]: undefined }));
    onChange();
  };

  const submit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    const v = validate(values);
    const first = Object.keys(v)[0];
    if (first) {
      document.getElementById(`${baseId}-${first}`)?.focus();
      return;
    }
    setSaving(true);
    const result = await onSubmit({ ...values, endMonth: values.isCurrent ? null : values.endMonth });
    setSaving(false);
    if (result?.fields) setServerErrors(result.fields);
  };

  const input = (name, label, props = {}) => (
    <div className={props.col ?? 'col-md-6'}>
      <label htmlFor={`${baseId}-${name}`} className="form-label fw-medium">
        {label}
        {props.required && <span className="text-danger" aria-hidden="true"> *</span>}
      </label>
      <input
        id={`${baseId}-${name}`}
        type={props.type ?? 'text'}
        className={`form-control ${errors[name] ? 'is-invalid' : ''}`}
        value={values[name] ?? ''}
        max={props.type === 'month' ? thisMonth() : undefined}
        maxLength={props.maxLength}
        placeholder={props.placeholder}
        disabled={props.disabled}
        onChange={(ev) => set(name, ev.target.value)}
        aria-invalid={errors[name] ? true : undefined}
        aria-describedby={errors[name] ? `${baseId}-${name}-error` : undefined}
      />
      {errors[name] && (
        <div id={`${baseId}-${name}-error`} className="invalid-feedback">
          {errors[name]}
        </div>
      )}
    </div>
  );

  return (
    <form noValidate onSubmit={submit} className="border rounded-3 p-3 bg-body-tertiary">
      <div className="row g-3">
        {input('role', e.role, { required: true, maxLength: 100, placeholder: e.rolePlaceholder })}
        {input('organization', e.organization, { required: true, maxLength: 150 })}
        {input('startMonth', e.startMonth, { type: 'month', required: true, col: 'col-6 col-md-4' })}
        {input('endMonth', e.endMonth, { type: 'month', required: !values.isCurrent, col: 'col-6 col-md-4', disabled: values.isCurrent })}
        <div className="col-md-4 d-flex align-items-end">
          <div className="form-check mb-2">
            <input
              className="form-check-input"
              type="checkbox"
              id={`${baseId}-current`}
              checked={values.isCurrent}
              onChange={(ev) => set('isCurrent', ev.target.checked)}
            />
            <label className="form-check-label" htmlFor={`${baseId}-current`}>
              {e.isCurrent}
            </label>
          </div>
        </div>
        <div className="col-12">
          <label htmlFor={`${baseId}-description`} className="form-label fw-medium">
            {e.description}
          </label>
          <textarea
            id={`${baseId}-description`}
            className={`form-control ${errors.description ? 'is-invalid' : ''}`}
            rows={3}
            maxLength={1000}
            value={values.description ?? ''}
            onChange={(ev) => set('description', ev.target.value)}
          />
          {errors.description && <div className="invalid-feedback">{errors.description}</div>}
        </div>
      </div>
      <EditActions saving={saving} onCancel={onCancel} />
    </form>
  );
}

/**
 * Thẻ "Kinh nghiệm và hoạt động": danh sách thẻ con, thêm / sửa / xoá (xoá qua ConfirmDialog).
 * Mỗi lúc chỉ mở một form (thêm mới hoặc sửa một mục).
 */
export default function ExperiencesCard({ data, editing, onEdit, onCancel, setDirty, save }) {
  const [formFor, setFormFor] = useState(null); // 'new' | id
  const [removing, setRemoving] = useState(null);

  // Thẻ khác được mở (hoặc bấm từ "Mức hoàn thiện") → đóng / mở form thêm mới
  useEffect(() => {
    if (!editing) setFormFor(null);
    else setFormFor((current) => current ?? 'new');
  }, [editing]);

  const open = (target) => {
    if (!editing) onEdit();
    setFormFor(target);
  };

  const submit = async (values) => {
    const result = await save(() => (formFor === 'new' ? createExperience(values) : updateExperience(formFor, values)), 'experiences', {
      message: formFor === 'new' ? e.added : undefined,
    });
    if (result.ok) setFormFor(null);
    return result;
  };

  const confirmRemove = async () => {
    const target = removing;
    await save(() => deleteExperience(target.id), 'experiences', { message: e.removed, keepEditing: editing });
    setRemoving(null);
  };

  return (
    <ProfileSection
      id="experiences"
      title={t.sections.experiences}
      editing={editing}
      actions={
        formFor !== 'new' && (
          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => open('new')}>
            {e.add}
          </button>
        )
      }
    >
      {formFor === 'new' && (
        <div className="mb-3">
          <ExperienceForm initial={EMPTY} onSubmit={submit} onCancel={onCancel} onChange={() => setDirty(true)} />
        </div>
      )}

      {data.experiences.length === 0 && formFor !== 'new' && <EmptyState icon="bi-briefcase" title={e.empty} className="py-3" />}

      <ul className="list-unstyled d-grid gap-2 mb-0">
        {data.experiences.map((item) => (
          <li key={item.id} className={formFor === item.id ? '' : 'border rounded-3 p-3'}>
            {formFor === item.id ? (
              <ExperienceForm
                initial={{ ...EMPTY, ...item, endMonth: item.endMonth ?? '', description: item.description ?? '' }}
                onSubmit={submit}
                onCancel={onCancel}
                onChange={() => setDirty(true)}
              />
            ) : (
              <div className="d-flex gap-2 align-items-start">
                <div className="flex-grow-1 min-w-0">
                  <div className="fw-semibold">{item.role}</div>
                  <div className="small">{item.organization}</div>
                  <div className="small text-body-secondary">
                    {monthText(item.startMonth)} – {item.isCurrent ? e.present : monthText(item.endMonth)}
                  </div>
                  {item.description && <p className="small mb-0 mt-1">{item.description}</p>}
                </div>
                <button type="button" className="btn btn-sm btn-link" onClick={() => open(item.id)} aria-label={e.edit(item.role)}>
                  <i className="bi bi-pencil" aria-hidden="true" />
                </button>
                <button type="button" className="btn btn-sm btn-link text-danger" onClick={() => setRemoving(item)} aria-label={e.remove(item.role)}>
                  <i className="bi bi-trash" aria-hidden="true" />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <ConfirmDialog
        show={Boolean(removing)}
        tone="danger"
        title={removing ? e.removeTitle(removing.role) : ''}
        description={e.removeText}
        confirmLabel={vi.common.confirm}
        onConfirm={confirmRemove}
        onCancel={() => setRemoving(null)}
      />
    </ProfileSection>
  );
}
