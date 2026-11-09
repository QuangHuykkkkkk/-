import { useEffect, useRef } from 'react';
import { Tooltip } from '../utils/bootstrap';

/**
 * Gắn Bootstrap Tooltip vào một phần tử; tự dispose khi unmount hoặc khi title thay đổi.
 * @param {string} title Nội dung tooltip
 * @param {{ enabled?: boolean, placement?: 'top'|'right'|'bottom'|'left' }} [options]
 * @returns {React.MutableRefObject<HTMLElement|null>} ref gắn vào phần tử
 */
export default function useTooltip(title, { enabled = true, placement = 'top' } = {}) {
  const ref = useRef(null);

  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element || !title) return undefined;
    const tooltip = new Tooltip(element, { title, placement, trigger: 'hover focus' });
    return () => tooltip.dispose();
  }, [title, enabled, placement]);

  return ref;
}
