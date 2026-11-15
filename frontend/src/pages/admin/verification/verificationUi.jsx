import { useEffect, useState } from 'react';
import * as adminVerificationApi from '../../../api/adminVerificationApi';
import vi from '../../../i18n/vi';

const t = vi.adminVerification;

const RISK_TONE = { low: 'success', medium: 'warning', high: 'danger' };
const RISK_ICON = { low: 'bi-shield-check', medium: 'bi-shield-exclamation', high: 'bi-shield-fill-x' };

/** Nhãn mức rủi ro do hệ thống tự chấm */
export function RiskBadge({ level }) {
  if (!level) return <span className="text-body-tertiary">—</span>;
  return (
    <span className={`badge rounded-pill badge-soft badge-soft-${RISK_TONE[level]}`}>
      <i className={`bi ${RISK_ICON[level]}`} aria-hidden="true" />
      {t.risk[level]}
    </span>
  );
}

const REQUEST_TONE = { pending: 'info', approved: 'success', rejected: 'danger' };

export function RequestStatusBadge({ status }) {
  return <span className={`badge rounded-pill badge-soft badge-soft-${REQUEST_TONE[status] ?? 'neutral'}`}>{t.requestStatus[status] ?? status}</span>;
}

const CHECK_META = {
  pass: { icon: 'bi-check-circle-fill', className: 'text-success' },
  warn: { icon: 'bi-exclamation-triangle-fill', className: 'text-warning' },
  fail: { icon: 'bi-x-octagon-fill', className: 'text-danger' },
  skip: { icon: 'bi-dash-circle', className: 'text-body-tertiary' },
};
const ORDER = { fail: 0, warn: 1, pass: 2, skip: 3 };

/** Danh sách kết quả kiểm tra tự động — mục rủi ro lên đầu */
export function CheckResultList({ checks }) {
  const sorted = [...checks].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  return (
    <ul className="list-group list-group-flush">
      {sorted.map((check, index) => {
        const meta = CHECK_META[check.status] ?? CHECK_META.skip;
        return (
          <li key={`${check.key}-${index}`} className="list-group-item d-flex gap-2 px-0">
            <i className={`bi ${meta.icon} ${meta.className} mt-1`} aria-hidden="true" />
            <div>
              <span className="visually-hidden">{t.checkStatus[check.status]}: </span>
              {check.message}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Ảnh giấy tờ riêng tư: tải bằng API có access token rồi hiển thị qua object URL (không có URL công khai).
 */
export function SecureImage({ requestId, document, alt, style, className = '' }) {
  const [state, setState] = useState({ url: null, error: null });

  useEffect(() => {
    if (document.deleted) return undefined;
    let url = null;
    let active = true;
    adminVerificationApi
      .getDocumentBlob(requestId, document.id)
      .then((blob) => {
        url = URL.createObjectURL(blob);
        if (active) setState({ url, error: null });
      })
      .catch((error) => active && setState({ url: null, error }));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [requestId, document.id, document.deleted]);

  const box = { ...style, display: 'flex', alignItems: 'center', justifyContent: 'center' };
  if (document.deleted) {
    return (
      <div className={`bg-body-tertiary rounded text-body-tertiary small text-center p-2 ${className}`} style={box}>
        <span>
          <i className="bi bi-trash3 d-block fs-4" aria-hidden="true" />
          {t.fileDeleted}
        </span>
      </div>
    );
  }
  if (state.error) {
    return (
      <div className={`bg-body-tertiary rounded text-danger small p-2 ${className}`} style={box}>
        {t.fileError}
      </div>
    );
  }
  if (!state.url) {
    return (
      <div className={`bg-body-tertiary rounded ${className}`} style={box}>
        <span className="spinner-border spinner-border-sm text-body-tertiary" aria-hidden="true" />
      </div>
    );
  }
  return (
    <a href={state.url} target="_blank" rel="noreferrer" title={t.openFull}>
      <img src={state.url} alt={alt} className={`rounded border bg-body-tertiary ${className}`} style={{ ...style, objectFit: 'contain' }} />
    </a>
  );
}
