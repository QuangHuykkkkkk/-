import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

/**
 * Textarea tự giãn chiều cao theo nội dung, có đếm ký tự.
 * Gạch đầu dòng: khi nhấn Enter ở dòng bắt đầu bằng "- " sẽ tự thêm "- " cho dòng mới;
 * nhấn Enter ở dòng chỉ có "- " sẽ bỏ gạch đầu dòng.
 *
 * @param {object} props
 * @param {string} props.value
 * @param {(value: string) => void} props.onValueChange
 * @param {number} [props.maxLength]
 * @param {string} [props.counterId]  id phần tử đếm ký tự (để aria-describedby)
 * Các props còn lại truyền vào <textarea>.
 */
const AutoTextarea = forwardRef(function AutoTextarea({ value, onValueChange, maxLength, counterId, className = '', rows = 3, ...rest }, ref) {
  const innerRef = useRef(null);
  useImperativeHandle(ref, () => innerRef.current);

  // Giãn theo nội dung
  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);

  const handleKeyDown = (event) => {
    rest.onKeyDown?.(event);
    if (event.key !== 'Enter' || event.shiftKey || event.defaultPrevented) return;
    const el = event.currentTarget;
    const { selectionStart, selectionEnd } = el;
    const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1;
    const line = value.slice(lineStart, selectionStart);
    if (!/^\s*-\s/.test(line)) return;

    event.preventDefault();
    let next;
    let caret;
    if (/^\s*-\s*$/.test(line)) {
      // Dòng trống chỉ có "- " → bỏ gạch đầu dòng
      next = value.slice(0, lineStart) + value.slice(selectionEnd);
      caret = lineStart;
    } else {
      const insert = '\n- ';
      next = value.slice(0, selectionStart) + insert + value.slice(selectionEnd);
      caret = selectionStart + insert.length;
    }
    if (maxLength && next.length > maxLength) return;
    onValueChange(next);
    requestAnimationFrame(() => el.setSelectionRange(caret, caret));
  };

  return (
    <>
      <textarea
        ref={innerRef}
        rows={rows}
        className={`form-control ${className}`}
        style={{ overflow: 'hidden', resize: 'none' }}
        value={value}
        maxLength={maxLength}
        {...rest}
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={handleKeyDown}
      />
      {maxLength && (
        <div id={counterId} className="form-text text-end" aria-live="polite">
          {value.length.toLocaleString('vi-VN')}/{maxLength.toLocaleString('vi-VN')}
        </div>
      )}
    </>
  );
});

export default AutoTextarea;
