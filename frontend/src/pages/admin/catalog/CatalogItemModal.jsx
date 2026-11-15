import { useEffect, useId, useState } from 'react';
import { checkCatalogName, createCatalogItem, updateCatalogItem } from '../../../api/catalogApi';
import { clearCatalogCache } from '../../../components/catalog/catalogCache';
import AppModal from '../../../components/common/AppModal';
import useDebounce from '../../../hooks/useDebounce';
import vi from '../../../i18n/vi';
import { getFieldErrors, isVersionConflict } from '../../../utils/apiErrors';
import { toSlug } from '../../../utils/slug';
import {
  sanitizeCatalogCode,
  validateCatalogCode,
  validateCatalogName,
  validateCoordinate,
  validateLocationCode,
  validateSortOrder,
} from '../../../utils/validators';
import { TABLE_CONFIG } from './catalogConfig';

const t = vi.catalog.modal;
const sameText = (a, b) => toSlug(a) === toSlug(b);

const initialValues = (item) => ({
  name: item?.name ?? '',
  code: item?.code ?? '',
  parentId: item?.parentId ?? '',
  sortOrder: item?.sortOrder ?? 0,
  severity: item?.severity ?? 1,
  lat: item?.lat ?? '',
  lng: item?.lng ?? '',
  isActive: item?.isActive ?? true,
});

const validateAll = (fields, values, isEdit) => ({
  name: validateCatalogName(values.name),
  code: fields.includes('code') && !isEdit ? validateCatalogCode(values.code) : '',
  locationCode: fields.includes('locationCode') && !isEdit ? validateLocationCode(values.code) : '',
  sortOrder: fields.includes('sortOrder') ? validateSortOrder(values.sortOrder) : '',
  severity: fields.includes('severity') && ![1, 2, 3].includes(Number(values.severity)) ? vi.validation.severityRequired : '',
  lat: fields.includes('lat') ? validateCoordinate(values.lat, 'lat') : '',
  lng: fields.includes('lng') ? validateCoordinate(values.lng, 'lng') : '',
});

/**
 * Modal Thêm/Sửa mục danh mục.
 *
 * @param {object} props
 * @param {boolean} props.show
 * @param {string} props.type
 * @param {object|null} props.item          null = thêm mới
 * @param {{ id: number, name: string }[]} [props.parentOptions]  Ngành cấp 1 (tab Ngành nghề)
 * @param {{ id: number, name: string }|null} [props.fixedParent]  Cấp cha cố định (tab Khu vực)
 * @param {string} [props.levelLabel]       Tên cấp (tab Khu vực), ví dụ "Phường/Xã"
 * @param {() => void} props.onHide
 * @param {(item: object, isNew: boolean) => void} props.onSaved
 * @param {() => void} props.onConflictReload  Khi gặp VERSION_CONFLICT: tải lại dữ liệu và đóng modal
 */
export default function CatalogItemModal({
  show,
  type,
  item,
  parentOptions = [],
  fixedParent = null,
  levelLabel,
  onHide,
  onSaved,
  onConflictReload,
}) {
  const formId = useId();
  const fields = TABLE_CONFIG[type].fields;
  const isEdit = Boolean(item);
  const one = levelLabel ? levelLabel.toLowerCase() : vi.catalog.types[type].one;

  const [values, setValues] = useState(() => initialValues(item));
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [duplicate, setDuplicate] = useState({ name: null, match: null, checking: false });

  // Mở modal → nạp lại giá trị
  useEffect(() => {
    if (!show) return;
    setValues(initialValues(item));
    setTouched({});
    setSubmitted(false);
    setServerErrors({});
    setConflict(false);
    setApiError(null);
    setDuplicate({ name: null, match: null, checking: false });
  }, [show, item]);

  // Kiểm tra trùng tên (debounce 300ms) — chỉ cảnh báo, server kiểm tra lại khi lưu
  const debouncedName = useDebounce(values.name.trim(), 300);
  const fixedParentId = fixedParent?.id;
  useEffect(() => {
    if (!show || validateCatalogName(debouncedName) || (item && sameText(debouncedName, item.name))) {
      setDuplicate({ name: null, match: null, checking: false });
      return undefined;
    }
    let active = true;
    setDuplicate((prev) => ({ ...prev, checking: true }));
    checkCatalogName(type, { name: debouncedName, excludeId: item?.id, parentId: fixedParentId ?? item?.parentId })
      .then((result) => active && setDuplicate({ name: debouncedName, match: result.duplicate ? result.match : null, checking: false }))
      .catch(() => active && setDuplicate({ name: null, match: null, checking: false }));
    return () => {
      active = false;
    };
  }, [debouncedName, show, type, item, fixedParentId]);

  const errors = validateAll(fields, values, isEdit);
  const visible = (key) => serverErrors[key] || ((touched[key] || submitted) && errors[key]) || '';

  const set = (key) => (event) => {
    let value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    if (key === 'code') value = type === 'locations' ? value.replace(/\D/g, '') : sanitizeCatalogCode(value);
    setValues((prev) => ({ ...prev, [key]: value }));
    setServerErrors((prev) => ({ ...prev, [key === 'code' && type === 'locations' ? 'code' : key]: undefined }));
  };
  const touch = (key) => () => setTouched((prev) => ({ ...prev, [key]: true }));

  const buildPayload = () => {
    const payload = { name: values.name.trim(), isActive: values.isActive };
    if (!isEdit && (fields.includes('code') || fields.includes('locationCode'))) payload.code = values.code.trim();
    if (fields.includes('parentId')) payload.parentId = values.parentId === '' ? null : Number(values.parentId);
    if (fields.includes('sortOrder')) payload.sortOrder = Number(values.sortOrder) || 0;
    if (fields.includes('severity')) payload.severity = Number(values.severity);
    if (fields.includes('lat')) payload.lat = values.lat === '' ? null : Number(values.lat);
    if (fields.includes('lng')) payload.lng = values.lng === '' ? null : Number(values.lng);
    if (!isEdit && fixedParent) payload.parentId = fixedParent.id;
    if (isEdit) payload.version = item.version;
    return payload;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;

    setSaving(true);
    setApiError(null);
    try {
      const payload = buildPayload();
      const saved = isEdit
        ? await updateCatalogItem(type, item.id, payload)
        : await createCatalogItem(type, payload);
      clearCatalogCache(type);
      onSaved(saved, !isEdit);
    } catch (error) {
      if (isVersionConflict(error)) {
        setConflict(true);
      } else {
        const fieldErrors = getFieldErrors(error);
        if (Object.keys(fieldErrors).length) {
          // Mã khu vực hiển thị ở ô locationCode
          if (type === 'locations' && fieldErrors.code) fieldErrors.locationCode = fieldErrors.code;
          setServerErrors(fieldErrors);
        } else {
          setApiError(error);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const duplicateHint =
    duplicate.match && duplicate.name === values.name.trim()
      ? t.duplicate(duplicate.match.name, duplicate.match.name.trim() === values.name.trim())
      : '';

  const fieldError = (key) => {
    const message = visible(key);
    return message ? (
      <div id={`${formId}-${key}-error`} className="invalid-feedback" role="alert">
        {message}
      </div>
    ) : null;
  };
  const inputProps = (key) => ({
    id: `${formId}-${key}`,
    'aria-invalid': visible(key) ? true : undefined,
    'aria-describedby': [visible(key) ? `${formId}-${key}-error` : null, `${formId}-${key}-hint`].filter(Boolean).join(' '),
  });

  const codeKey = fields.includes('locationCode') ? 'locationCode' : 'code';
  const showCode = fields.includes('code') || fields.includes('locationCode');
  const parentChoices = parentOptions.filter((p) => p.id !== item?.id);
  const parentLocked = isEdit && item?.childCount > 0;

  return (
    <AppModal
      show={show}
      title={isEdit ? t.editTitle(one) : t.addTitle(one)}
      onHide={onHide}
      busy={saving}
      footer={
        <>
          <button type="button" className="btn btn-outline-secondary" onClick={onHide} disabled={saving}>
            {vi.common.cancel}
          </button>
          <button type="submit" form={formId} className="btn btn-primary" disabled={saving || conflict}>
            {saving && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            {isEdit ? t.save : t.create}
          </button>
        </>
      }
    >
      {conflict && (
        <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2" role="alert">
          <i className="bi bi-exclamation-triangle-fill" aria-hidden="true" />
          <span className="flex-grow-1">{vi.catalog.conflict}</span>
          <button type="button" className="btn btn-sm btn-warning" onClick={onConflictReload}>
            {vi.catalog.reload}
          </button>
        </div>
      )}
      {apiError && (
        <div className="alert alert-danger" role="alert">
          {apiError.message}
        </div>
      )}

      <form id={formId} onSubmit={handleSubmit} noValidate>
        {fixedParent && <p className="small text-body-secondary">{t.belongsTo(fixedParent.name)}</p>}

        {showCode && (
          <div className="mb-3">
            <label htmlFor={`${formId}-${codeKey}`} className="form-label fw-medium">
              {codeKey === 'locationCode' ? t.locationCode : t.code}
              {!isEdit && <span className="text-danger" aria-hidden="true"> *</span>}
            </label>
            <input
              {...inputProps(codeKey)}
              className={`form-control font-monospace ${visible(codeKey) ? 'is-invalid' : ''}`}
              value={values.code}
              onChange={set('code')}
              onBlur={touch(codeKey)}
              readOnly={isEdit}
              inputMode={codeKey === 'locationCode' ? 'numeric' : 'text'}
              autoComplete="off"
              maxLength={codeKey === 'locationCode' ? 10 : 50}
            />
            {fieldError(codeKey)}
            <div id={`${formId}-${codeKey}-hint`} className="form-text">
              {isEdit ? t.codeLocked : codeKey === 'locationCode' ? t.locationCodeHint : t.codeHint}
            </div>
          </div>
        )}

        <div className="mb-3">
          <label htmlFor={`${formId}-name`} className="form-label fw-medium">
            {t.name} <span className="text-danger" aria-hidden="true">*</span>
          </label>
          <input
            {...inputProps('name')}
            className={`form-control ${visible('name') ? 'is-invalid' : ''}`}
            value={values.name}
            onChange={set('name')}
            onBlur={touch('name')}
            maxLength={100}
            autoComplete="off"
          />
          {fieldError('name')}
          <div id={`${formId}-name-hint`} className="form-text" role="status" aria-live="polite">
            {duplicate.checking && values.name.trim() && <span>{t.checking}</span>}
            {!duplicate.checking && duplicateHint && (
              <span className="text-warning-emphasis fw-medium">
                <i className="bi bi-exclamation-triangle me-1" aria-hidden="true" />
                {duplicateHint}
              </span>
            )}
          </div>
        </div>

        {fields.includes('parentId') && (
          <div className="mb-3">
            <label htmlFor={`${formId}-parentId`} className="form-label fw-medium">
              {t.parent}
            </label>
            <select
              {...inputProps('parentId')}
              className={`form-select ${visible('parentId') ? 'is-invalid' : ''}`}
              value={values.parentId ?? ''}
              onChange={set('parentId')}
              disabled={parentLocked}
            >
              <option value="">{t.parentNone}</option>
              {parentChoices.map((parent) => (
                <option key={parent.id} value={parent.id}>
                  {parent.name}
                </option>
              ))}
            </select>
            {fieldError('parentId')}
            <div id={`${formId}-parentId-hint`} className="form-text">
              {parentLocked ? t.parentLockedHasChildren : ''}
            </div>
          </div>
        )}

        {fields.includes('sortOrder') && (
          <div className="mb-3">
            <label htmlFor={`${formId}-sortOrder`} className="form-label fw-medium">
              {t.sortOrder}
            </label>
            <input
              {...inputProps('sortOrder')}
              type="number"
              min={0}
              max={9999}
              className={`form-control ${visible('sortOrder') ? 'is-invalid' : ''}`}
              style={{ maxWidth: 160 }}
              value={values.sortOrder}
              onChange={set('sortOrder')}
              onBlur={touch('sortOrder')}
            />
            {fieldError('sortOrder')}
            <div id={`${formId}-sortOrder-hint`} className="form-text">
              {t.sortOrderHint}
            </div>
          </div>
        )}

        {fields.includes('severity') && (
          <fieldset className="mb-3">
            <legend className="form-label fw-medium fs-6">{t.severity}</legend>
            <div className="d-flex flex-wrap gap-3">
              {[1, 2, 3].map((level) => (
                <div className="form-check" key={level}>
                  <input
                    className="form-check-input"
                    type="radio"
                    name={`${formId}-severity`}
                    id={`${formId}-severity-${level}`}
                    value={level}
                    checked={Number(values.severity) === level}
                    onChange={set('severity')}
                  />
                  <label className="form-check-label" htmlFor={`${formId}-severity-${level}`}>
                    {vi.catalog.severity[level]}
                  </label>
                </div>
              ))}
            </div>
            {visible('severity') && <div className="text-danger small mt-1">{visible('severity')}</div>}
          </fieldset>
        )}

        {fields.includes('lat') && (
          <div className="row g-3 mb-3">
            {['lat', 'lng'].map((key) => (
              <div className="col-6" key={key}>
                <label htmlFor={`${formId}-${key}`} className="form-label fw-medium">
                  {t[key]}
                </label>
                <input
                  {...inputProps(key)}
                  type="text"
                  inputMode="decimal"
                  className={`form-control ${visible(key) ? 'is-invalid' : ''}`}
                  value={values[key] ?? ''}
                  onChange={set(key)}
                  onBlur={touch(key)}
                />
                {fieldError(key)}
              </div>
            ))}
          </div>
        )}

        <div className="form-check form-switch">
          <input
            className="form-check-input"
            type="checkbox"
            role="switch"
            id={`${formId}-isActive`}
            checked={values.isActive}
            onChange={set('isActive')}
          />
          <label className="form-check-label" htmlFor={`${formId}-isActive`}>
            {t.isActive}
          </label>
        </div>
      </form>
    </AppModal>
  );
}
