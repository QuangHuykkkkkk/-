import { useEffect, useId, useMemo, useRef, useState } from 'react';
import vi from '../../i18n/vi';
import { useCatalog } from './catalogCache';
import './SkillPicker.css';
import './IndustrySelect.css';

const t = vi.pickers;

/** So khớp không dấu, không phân biệt hoa thường: 'pha che' khớp 'Pha chế' */
const fold = (text = '') =>
  String(text).replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Chọn một ngành nghề: ô vừa gõ vừa chọn (combobox), gợi ý gom theo ngành cha.
 * Ngành cha có ngành con → nhãn nhóm (không chọn được); ngành cấp 1 không có con → chọn trực tiếp.
 * Gõ tên ngành cha thì hiện tất cả ngành con của nó. So khớp không dấu.
 * Bàn phím: ↑/↓ di chuyển, Enter chọn, Esc đóng (trả lại tên đang chọn). Xoá hết chữ rồi rời ô = bỏ chọn.
 *
 * @param {object} props
 * @param {number|null} props.value
 * @param {(id: number|null, item?: object) => void} props.onChange
 * @param {string} [props.label='Ngành nghề']
 * @param {boolean} [props.disabled]
 * @param {boolean} [props.required]
 * @param {string} [props.error]
 * @param {string} [props.id]  Gắn vào ô nhập (để cuộn / focus tới lỗi)
 */
export default function IndustrySelect({ value, onChange, label = t.industry, disabled, required, error, id }) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const listboxId = `${inputId}-listbox`;
  const { items, loading, error: loadError, retry } = useCatalog('industries');

  const [query, setQuery] = useState(null); // null = không gõ, ô hiện tên ngành đang chọn
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const menuRef = useRef(null);

  const selected = items.find((x) => x.id === Number(value)) ?? null;

  /** Nhóm theo ngành cha; mỗi nhóm: { root, options } — options rỗng + root chọn được nếu ngành cha không có con */
  const groups = useMemo(() => {
    const roots = items.filter((x) => !x.parentId);
    return roots.map((root) => {
      const children = items.filter((x) => x.parentId === root.id);
      return { root, children, selectable: children.length ? children : [root] };
    });
  }, [items]);

  const typed = query === null ? '' : fold(query);
  const visible = useMemo(() => {
    if (!typed) return groups;
    return groups
      .map((g) => {
        if (g.children.length && fold(g.root.name).includes(typed)) return g; // khớp ngành cha → hiện cả nhóm
        return { ...g, selectable: g.selectable.filter((x) => fold(x.name).includes(typed)) };
      })
      .filter((g) => g.selectable.length);
  }, [groups, typed]);

  const options = visible.flatMap((g) => g.selectable);
  const activeOption = options[Math.min(activeIndex, options.length - 1)];

  useEffect(() => {
    if (!open || !activeOption) return;
    menuRef.current?.querySelector(`[data-id="${activeOption.id}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, activeOption]);

  const close = () => {
    setOpen(false);
    setQuery(null);
  };

  const choose = (item) => {
    if (!item) return;
    onChange(item.id, item);
    close();
  };

  const openMenu = () => {
    setOpen(true);
    // Mở menu khi chưa gõ: đưa ngành đang chọn lên làm mục đang trỏ
    const index = selected ? options.findIndex((x) => x.id === selected.id) : -1;
    setActiveIndex(index >= 0 ? index : 0);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) openMenu();
      else setActiveIndex((i) => Math.min(i + 1, Math.max(options.length - 1, 0)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter') {
      if (open) {
        event.preventDefault(); // không gửi form
        choose(activeOption);
      }
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      close();
    }
  };

  const handleBlur = () => {
    if (query !== null && !query.trim() && value != null) onChange(null);
    close();
  };

  const describedBy = error ? `${inputId}-error` : undefined;
  const showMenu = open && !loading && items.length > 0;

  return (
    <div>
      <label htmlFor={inputId} className="form-label fw-medium">
        {label}
        {required && <span className="text-danger" aria-hidden="true"> *</span>}
      </label>

      <div className="skill-picker industry-select">
        <input
          id={inputId}
          type="text"
          className={`form-select ${error ? 'is-invalid' : ''}`}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showMenu}
          aria-controls={listboxId}
          aria-activedescendant={showMenu && activeOption ? `${inputId}-opt-${activeOption.id}` : undefined}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          placeholder={loading ? t.loading : t.industryPlaceholder}
          value={query ?? selected?.name ?? ''}
          disabled={disabled || loading}
          autoComplete="off"
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
            setOpen(true);
          }}
          onFocus={(e) => {
            e.target.select();
            openMenu();
          }}
          onClick={() => !open && openMenu()}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
        />

        {showMenu && (
          <ul id={listboxId} ref={menuRef} role="listbox" className="skill-picker-menu" aria-label={label}>
            {options.length === 0 && (
              <li className="skill-picker-hint" role="status">
                {t.industryNotFound}
              </li>
            )}
            {visible.map((g) => (
              <li key={g.root.id} role="presentation">
                {g.children.length > 0 && (
                  <div className="industry-select-group" aria-hidden="true">
                    {g.root.name}
                  </div>
                )}
                <ul role="group" aria-label={g.children.length ? g.root.name : undefined} className="list-unstyled m-0">
                  {g.selectable.map((item) => {
                    const index = options.indexOf(item);
                    const isActive = activeOption?.id === item.id;
                    return (
                      <li
                        key={item.id}
                        id={`${inputId}-opt-${item.id}`}
                        data-id={item.id}
                        role="option"
                        aria-selected={selected?.id === item.id}
                        className={`skill-picker-option ${g.children.length ? 'is-child' : ''} ${isActive ? 'is-active' : ''}`}
                        // mousedown để chọn trước khi ô nhập mất focus (onBlur đóng menu)
                        onMouseDown={(e) => {
                          e.preventDefault();
                          choose(item);
                        }}
                        onMouseEnter={() => setActiveIndex(index)}
                      >
                        <span className="flex-grow-1">{item.name}</span>
                        {selected?.id === item.id && <i className="bi bi-check2" aria-hidden="true" />}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && (
        <div id={`${inputId}-error`} className="invalid-feedback d-block" role="alert">
          {error}
        </div>
      )}
      {loadError && (
        <div className="small text-danger-emphasis mt-1" role="alert">
          {t.loadError}{' '}
          <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={retry}>
            {t.retry}
          </button>
        </div>
      )}
    </div>
  );
}
