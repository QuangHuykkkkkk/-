import { useContext } from 'react';
import { ReportContext } from '../context/report-context';

/** @returns {{ openReport: (target: { type: 'job_post'|'employer', id: number, title: string, employerName?: string }) => void }} */
export default function useReport() {
  const context = useContext(ReportContext);
  if (!context) throw new Error('useReport phải được dùng bên trong <ReportProvider>');
  return context;
}
