import { useEffect, useRef } from 'react';
import vi from '../../i18n/vi';
import { Popover } from '../../utils/bootstrap';
import './Charts.css';

/**
 * Nút ⓘ mở popover định nghĩa + công thức của chỉ số.
 * @param {{ title: string, text?: string }} props  Không có text → không hiện nút
 */
export default function InfoPopover({ title, text }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!text || !ref.current) return undefined;
    const popover = new Popover(ref.current, { title, content: text, trigger: 'focus', placement: 'auto' });
    return () => popover.dispose();
  }, [title, text]);

  if (!text) return null;
  return (
    <button ref={ref} type="button" className="info-btn" aria-label={vi.charts.definition(title)}>
      <i className="bi bi-info-circle" aria-hidden="true" />
    </button>
  );
}
