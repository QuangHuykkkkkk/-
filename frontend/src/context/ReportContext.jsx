import { useCallback, useMemo, useState } from 'react';
import ReportModal from '../components/reports/ReportModal';
import { ReportContext } from './report-context';

/**
 * Một hộp thoại "Báo cáo vi phạm" dùng chung cho mọi trang; mở bằng useReport().openReport(target).
 * target: { type: 'job_post'|'employer', id, title, employerName? }
 */
export default function ReportProvider({ children }) {
  const [state, setState] = useState({ target: null, open: false, session: 0 });
  const openReport = useCallback((target) => setState((s) => ({ target, open: true, session: s.session + 1 })), []);
  const close = useCallback(() => setState((s) => ({ ...s, open: false })), []);
  const value = useMemo(() => ({ openReport }), [openReport]);

  return (
    <ReportContext.Provider value={value}>
      {children}
      <ReportModal target={state.target} show={state.open} session={state.session} onClose={close} />
    </ReportContext.Provider>
  );
}
