import { useCallback, useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as adminApi from '../../api/adminApi';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import PageHeader from '../../components/common/PageHeader';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import ApiErrorAlert from '../auth/ApiErrorAlert';

const t = vi.admin.categories;
const TYPES = ['industries', 'skills', 'locations'];

/** Một dòng danh mục: xem / sửa tên tại chỗ / ngừng dùng / xoá */
function CategoryRow({ type, item, onSaved, onDelete }) {
  const toast = useToast();
  const inputId = useId();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [description, setDescription] = useState(item.description ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (patch) => {
    setBusy(true);
    setError('');
    try {
      await adminApi.updateCategory(type, item.id, { name: item.name, ...patch });
      toast.success(t.done.update);
      setEditing(false);
      onSaved();
    } catch (err) {
      setError(err.data?.errors?.name ?? err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <tr className={item.isActive === false ? 'text-body-tertiary' : ''}>
      <td>
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save({ name, ...(type === 'industries' && { description }) });
            }}
          >
            <label htmlFor={inputId} className="visually-hidden">
              {t.name}
            </label>
            <input id={inputId} className={`form-control form-control-sm mb-1 ${error ? 'is-invalid' : ''}`} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoFocus />
            {type === 'industries' && (
              <input
                className="form-control form-control-sm mb-1"
                placeholder={t.description}
                aria-label={t.description}
                value={description}
                maxLength={500}
                onChange={(e) => setDescription(e.target.value)}
              />
            )}
            {error && <div className="invalid-feedback d-block">{error}</div>}
            <div className="d-flex gap-1">
              <button type="submit" className="btn btn-sm btn-primary" disabled={busy}>
                {vi.admin.common.save}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() => {
                  setEditing(false);
                  setName(item.name);
                  setDescription(item.description ?? '');
                  setError('');
                }}
              >
                {vi.admin.common.cancel}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="fw-medium">{item.name}</div>
            {item.description && <div className="small text-body-secondary">{item.description}</div>}
          </>
        )}
      </td>
      <td className="small text-nowrap">{t.usageText(item.usage)}</td>
      {type === 'industries' && (
        <td>
          <span className={`badge rounded-pill badge-soft ${item.isActive ? 'badge-soft-success' : 'badge-soft-neutral'}`}>
            {item.isActive ? t.active : t.inactive}
          </span>
        </td>
      )}
      <td className="text-end text-nowrap">
        {!editing && (
          <div className="d-inline-flex gap-1">
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setEditing(true)}>
              {vi.admin.common.edit}
            </button>
            {type === 'industries' && (
              <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => save({ isActive: !item.isActive })}>
                {item.isActive ? t.deactivate : t.activate}
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-outline-danger"
              disabled={item.usage > 0}
              title={item.usage > 0 ? t.inUse : undefined}
              onClick={() => onDelete(item)}
            >
              {vi.admin.common.delete}
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}

/** Admin: danh mục ngành nghề / kỹ năng / tỉnh thành. */
export default function AdminCategoryPage() {
  useDocumentTitle(t.title);
  const toast = useToast();
  const ids = { add: useId(), filter: useId() };
  const [searchParams, setSearchParams] = useSearchParams();
  const type = TYPES.includes(searchParams.get('loai')) ? searchParams.get('loai') : 'industries';
  const [state, setState] = useState({ loading: true, error: null, items: [] });
  const [filter, setFilter] = useState('');
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      setState({ loading: false, error: null, items: await adminApi.listCategories(type) });
    } catch (error) {
      setState({ loading: false, error, items: [] });
    }
  }, [type]);

  useEffect(() => {
    load();
    setFilter('');
    setNewName('');
    setAddError('');
  }, [load]);

  const add = async (event) => {
    event.preventDefault();
    setAdding(true);
    setAddError('');
    try {
      await adminApi.createCategory(type, { name: newName });
      toast.success(t.done.create);
      setNewName('');
      load();
    } catch (error) {
      setAddError(error.data?.errors?.name ?? error.message);
    } finally {
      setAdding(false);
    }
  };

  const remove = async () => {
    try {
      await adminApi.deleteCategory(type, deleting.id);
      toast.success(t.done.delete);
      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setDeleting(null);
    }
  };

  const keyword = filter.trim().toLowerCase();
  const items = keyword ? state.items.filter((i) => i.name.toLowerCase().includes(keyword)) : state.items;

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />

      <ul className="nav nav-tabs mb-3">
        {TYPES.map((key) => (
          <li className="nav-item" key={key}>
            <button type="button" className={`nav-link ${key === type ? 'active' : ''}`} onClick={() => setSearchParams(key === 'industries' ? {} : { loai: key })}>
              {t.tabs[key]}
              {key === type && !state.loading && <span className="badge text-bg-secondary ms-2">{state.items.length}</span>}
            </button>
          </li>
        ))}
      </ul>

      <div className="row g-2 mb-3">
        <form className="col-md-7" onSubmit={add}>
          <label htmlFor={ids.add} className="visually-hidden">
            {t.addPlaceholder[type]}
          </label>
          <div className="input-group">
            <input
              id={ids.add}
              className={`form-control ${addError ? 'is-invalid' : ''}`}
              placeholder={t.addPlaceholder[type]}
              maxLength={100}
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setAddError('');
              }}
            />
            <button type="submit" className="btn btn-primary" disabled={adding || newName.trim().length < 2}>
              <i className="bi bi-plus-lg me-1" aria-hidden="true" />
              {vi.admin.common.add}
            </button>
          </div>
          {addError && <div className="invalid-feedback d-block">{addError}</div>}
        </form>
        <div className="col-md-5">
          <label htmlFor={ids.filter} className="visually-hidden">
            {t.filter}
          </label>
          <input id={ids.filter} className="form-control" placeholder={t.filter} value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
      </div>

      {state.error && <ApiErrorAlert error={state.error} onRetry={load} />}
      {state.loading ? (
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      ) : (
        <div className="card">
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">{t.name}</th>
                  <th scope="col">{t.usage}</th>
                  {type === 'industries' && <th scope="col">{vi.admin.users.status}</th>}
                  <th scope="col">
                    <span className="visually-hidden">{vi.admin.users.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-body-secondary small">
                      {t.empty}
                    </td>
                  </tr>
                )}
                {items.map((item) => (
                  <CategoryRow key={`${type}-${item.id}-${item.name}-${item.isActive}`} type={type} item={item} onSaved={load} onDelete={setDeleting} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        show={Boolean(deleting)}
        title={deleting ? t.deleteTitle(deleting.name) : ''}
        description={t.deleteText}
        confirmLabel={vi.admin.common.delete}
        tone="danger"
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}
