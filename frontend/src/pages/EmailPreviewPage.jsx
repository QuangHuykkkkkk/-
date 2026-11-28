import { useEffect, useId, useState } from 'react';
import { API_URL } from '../config';
import useDocumentTitle from '../hooks/useDocumentTitle';
import vi from '../i18n/vi';

const t = vi.emailPreview;
/** Endpoint xem trước chỉ có ngoài production: GET /api/v1/dev/email-templates[/:name] */
const DEV_URL = `${API_URL.replace(/\/$/, '')}/dev/email-templates`;
const API_ORIGIN = new URL(API_URL).origin;

/**
 * Xem trước mẫu email backend gửi, dữ liệu giả: /kitchen-sink/email (chỉ môi trường dev).
 * HTML nhúng bằng iframe srcDoc + sandbox (không chạy script) — giống cách hộp thư hiển thị.
 */
export default function EmailPreviewPage() {
  useDocumentTitle(t.title);
  const baseId = useId();
  const [list, setList] = useState({ items: null, error: false });
  const [name, setName] = useState('');
  const [html, setHtml] = useState({ name: '', text: '', error: false });
  const [width, setWidth] = useState(640);

  useEffect(() => {
    let alive = true;
    fetch(DEV_URL)
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .then((body) => {
        if (!alive) return;
        const items = body.data ?? body;
        setList({ items, error: false });
        setName(items[0]?.name ?? '');
      })
      .catch(() => alive && setList({ items: null, error: true }));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!name) return undefined;
    let alive = true;
    fetch(`${DEV_URL}/${name}`)
      .then((r) => (r.ok ? r.text() : Promise.reject(r)))
      .then((text) => alive && setHtml({ name, text, error: false }))
      .catch(() => alive && setHtml({ name, text: '', error: true }));
    return () => {
      alive = false;
    };
  }, [name]);

  const current = list.items?.find((x) => x.name === name);

  return (
    <div className="app-container py-4">
      <h1 className="h3 fw-bold mb-1">{t.title}</h1>
      <p className="text-body-secondary">{t.subtitle}</p>
      {list.error && <div className="alert alert-danger">{t.loadError}</div>}
      {list.items && (
        <div className="row g-4">
          <div className="col-lg-3">
            <div className="list-group" role="tablist" aria-label={t.pick}>
              {list.items.map((x) => (
                <button
                  key={x.name}
                  type="button"
                  role="tab"
                  aria-selected={x.name === name}
                  className={`list-group-item list-group-item-action ${x.name === name ? 'active' : ''}`}
                  onClick={() => setName(x.name)}
                >
                  <div className="fw-semibold">{t.names[x.name] ?? x.name}</div>
                  <code className={`small ${x.name === name ? 'text-white-50' : ''}`}>{x.name}.html</code>
                </button>
              ))}
            </div>
          </div>
          <div className="col-lg-9">
            <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
              <span className="small text-body-secondary">{t.width}:</span>
              <div className="btn-group btn-group-sm" role="group" aria-label={t.width}>
                {[
                  [640, t.desktop],
                  [360, t.mobile],
                ].map(([w, label]) => (
                  <button key={w} type="button" className={`btn ${width === w ? 'btn-primary' : 'btn-outline-primary'}`} aria-pressed={width === w} onClick={() => setWidth(w)}>
                    {label}
                  </button>
                ))}
              </div>
              {current && (
                <a className="btn btn-sm btn-link ms-auto" href={`${API_ORIGIN}${current.previewUrl}`} target="_blank" rel="noopener noreferrer">
                  <i className="bi bi-box-arrow-up-right me-1" aria-hidden="true" />
                  {t.openRaw}
                </a>
              )}
            </div>
            {html.error && <div className="alert alert-danger">{t.loadError}</div>}
            <div className="border rounded-3 p-3 bg-body-tertiary overflow-auto">
              <iframe
                id={`${baseId}-frame`}
                title={`${t.title}: ${t.names[name] ?? name}`}
                srcDoc={html.name === name ? html.text : ''}
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                style={{ width, maxWidth: '100%', height: 760, border: 0, background: '#fff', display: 'block', margin: '0 auto' }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
