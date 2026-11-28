import { useEffect, useId, useMemo, useRef, useState } from 'react';
import useMediaQuery from '../../hooks/useMediaQuery';
import vi from '../../i18n/vi';
import { disposeOverlay, Offcanvas } from '../../utils/bootstrap';
import {
  addInterval,
  copyDay,
  DAYS,
  intersectSlots,
  normalizeSlots,
  overlaps,
  presetEvenings,
  presetWeekend,
  removeInterval,
  slotLabel,
  slotsOfDay,
  toHHmm,
  toMinutes,
} from './weekGridUtils';
import './WeekGrid.css';

const dayName = (day) => vi.weekGrid.days[day - 1];
const dayShort = (day) => vi.weekGrid.daysShort[day - 1];

/* ------------------------------------------------------------------ */
/* Thanh công cụ: mẫu nhanh + sao chép ngày                             */
/* ------------------------------------------------------------------ */

function Toolbar({ slots, onChange, minHour, maxHour, presets, onClearRequest }) {
  const [copyOpen, setCopyOpen] = useState(false);
  const [fromDay, setFromDay] = useState(1);
  const [targets, setTargets] = useState([]);
  const fromId = useId();

  const toggleTarget = (day) =>
    setTargets((list) => (list.includes(day) ? list.filter((d) => d !== day) : [...list, day]));

  const applyCopy = () => {
    onChange(copyDay(slots, fromDay, targets.filter((d) => d !== fromDay)));
    setTargets([]);
    setCopyOpen(false);
  };

  return (
    <div className="mb-3">
      <div className="d-flex flex-wrap gap-2">
        {presets ? (
          presets.map((preset) => (
            <button key={preset.label} type="button" className="btn btn-sm btn-outline-secondary" onClick={() => onChange(preset.apply(slots))}>
              {preset.label}
            </button>
          ))
        ) : (
          <>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => onChange(presetEvenings(slots, minHour, maxHour))}>
              {vi.weekGrid.presetEvenings}
            </button>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => onChange(presetWeekend(slots, minHour, maxHour))}>
              {vi.weekGrid.presetWeekend}
            </button>
          </>
        )}
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          aria-expanded={copyOpen}
          onClick={() => setCopyOpen((open) => !open)}
        >
          {vi.weekGrid.presetCopy}
        </button>
        <button type="button" className="btn btn-sm btn-link text-danger-emphasis" onClick={() => (onClearRequest ? onClearRequest() : onChange([]))} disabled={!slots.length}>
          {vi.weekGrid.clearAll}
        </button>
      </div>

      {copyOpen && (
        <div className="border rounded-3 p-3 mt-2 bg-body-tertiary">
          <div className="row g-3 align-items-end">
            <div className="col-12 col-sm-4">
              <label className="form-label small fw-semibold" htmlFor={fromId}>
                {vi.weekGrid.copyFrom}
              </label>
              <select id={fromId} className="form-select form-select-sm" value={fromDay} onChange={(e) => setFromDay(Number(e.target.value))}>
                {DAYS.map((day) => (
                  <option key={day} value={day}>
                    {dayName(day)}
                  </option>
                ))}
              </select>
            </div>
            <fieldset className="col-12 col-sm-8">
              <legend className="form-label small fw-semibold mb-1 fs-6">{vi.weekGrid.copyTo}</legend>
              <div className="d-flex flex-wrap gap-2">
                {DAYS.filter((d) => d !== fromDay).map((day) => (
                  <div className="form-check form-check-inline m-0" key={day}>
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id={`${fromId}-to-${day}`}
                      checked={targets.includes(day)}
                      onChange={() => toggleTarget(day)}
                    />
                    <label className="form-check-label" htmlFor={`${fromId}-to-${day}`}>
                      {dayShort(day)}
                    </label>
                  </div>
                ))}
              </div>
            </fieldset>
          </div>
          <button type="button" className="btn btn-sm btn-primary mt-3" onClick={applyCopy} disabled={!targets.some((d) => d !== fromDay)}>
            {vi.weekGrid.apply}
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dạng lưới (≥ 768px)                                                   */
/* ------------------------------------------------------------------ */

function GridView({ mode, slots, compareSlots, onChange, minHour, maxHour, step, label }) {
  const rowCount = Math.floor(((maxHour - minHour) * 60) / step);
  const rows = useMemo(() => Array.from({ length: rowCount }, (_, i) => i), [rowCount]);
  const editable = mode === 'edit';

  const [focus, setFocus] = useState({ day: 1, row: 0 });
  const [drag, setDrag] = useState(null);
  const cellRefs = useRef(new Map());
  const shouldFocus = useRef(false);

  const rowStart = (row) => minHour * 60 + row * step;
  const rowEnd = (row) => rowStart(row) + step;

  useEffect(() => {
    if (!shouldFocus.current) return;
    shouldFocus.current = false;
    cellRefs.current.get(`${focus.day}-${focus.row}`)?.focus();
  }, [focus]);

  const cellState = (day, row) => {
    const s = rowStart(row);
    const e = rowEnd(row);
    const mine = overlaps(slots, day, s, e);
    if (mode !== 'compare') return mine ? 'selected' : 'empty';
    const other = overlaps(compareSlots, day, s, e);
    if (mine && other) return 'both';
    if (mine) return 'mine';
    if (other) return 'other';
    return 'empty';
  };

  const stateLabel = {
    selected: vi.weekGrid.selected,
    empty: vi.weekGrid.notSelected,
    both: vi.weekGrid.both,
    mine: vi.weekGrid.onlyMine,
    other: vi.weekGrid.onlyOther,
  };

  const inDragRect = (day, row) => {
    if (!drag) return false;
    const [d1, d2] = [drag.startDay, drag.day].sort((a, b) => a - b);
    const [r1, r2] = [drag.startRow, drag.row].sort((a, b) => a - b);
    return day >= d1 && day <= d2 && row >= r1 && row <= r2;
  };

  const toggleCell = (day, row) => {
    const s = rowStart(row);
    const e = rowEnd(row);
    onChange(overlaps(slots, day, s, e) ? removeInterval(slots, day, s, e) : addInterval(slots, day, s, e));
  };

  // ---- Kéo chuột (pointer events) ----
  const cellFromPoint = (x, y) => {
    const element = document.elementFromPoint(x, y)?.closest('[data-day]');
    if (!element) return null;
    return { day: Number(element.dataset.day), row: Number(element.dataset.row) };
  };

  const handlePointerDown = (event) => {
    if (!editable || event.button !== 0) return;
    const cell = cellFromPoint(event.clientX, event.clientY);
    if (!cell) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const paint = cellState(cell.day, cell.row) === 'empty';
    setDrag({ startDay: cell.day, startRow: cell.row, day: cell.day, row: cell.row, paint });
    setFocus(cell);
  };

  const handlePointerMove = (event) => {
    if (!drag) return;
    const cell = cellFromPoint(event.clientX, event.clientY);
    if (cell && (cell.day !== drag.day || cell.row !== drag.row)) {
      setDrag((current) => ({ ...current, ...cell }));
    }
  };

  const handlePointerUp = (event) => {
    if (!drag) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    const [d1, d2] = [drag.startDay, drag.day].sort((a, b) => a - b);
    const [r1, r2] = [drag.startRow, drag.row].sort((a, b) => a - b);
    let next = slots;
    for (let day = d1; day <= d2; day += 1) {
      next = drag.paint
        ? addInterval(next, day, rowStart(r1), rowEnd(r2))
        : removeInterval(next, day, rowStart(r1), rowEnd(r2));
    }
    setDrag(null);
    onChange(next);
  };

  // ---- Bàn phím ----
  const handleKeyDown = (event, day, row) => {
    const moves = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (moves[event.key]) {
      event.preventDefault();
      const [dx, dy] = moves[event.key];
      shouldFocus.current = true;
      setFocus({
        day: Math.min(7, Math.max(1, day + dx)),
        row: Math.min(rowCount - 1, Math.max(0, row + dy)),
      });
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      shouldFocus.current = true;
      setFocus({ day, row: event.key === 'Home' ? 0 : rowCount - 1 });
      return;
    }
    if (editable && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault();
      toggleCell(day, row);
    }
  };

  return (
    <div
      role="grid"
      aria-label={label}
      aria-readonly={!editable}
      className={`week-grid-table ${editable ? 'is-editable' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => setDrag(null)}
    >
      <div role="row" className="wg-row">
        <div role="columnheader" className="wg-corner">
          <span className="visually-hidden">{vi.weekGrid.timeColumn}</span>
        </div>
        {DAYS.map((day) => (
          <div role="columnheader" className="wg-dayhead" key={day} aria-label={dayName(day)}>
            {dayShort(day)}
          </div>
        ))}
      </div>

      {rows.map((row) => {
        const start = rowStart(row);
        const isHour = start % 60 === 0;
        return (
          <div role="row" className="wg-row" key={row}>
            <div role="rowheader" className="wg-time">
              {isHour ? toHHmm(start) : <span className="visually-hidden">{toHHmm(start)}</span>}
            </div>
            {DAYS.map((day) => {
              const state = cellState(day, row);
              const preview = inDragRect(day, row) ? (drag.paint ? 'is-preview-add' : 'is-preview-remove') : '';
              const isFocus = focus.day === day && focus.row === row;
              return (
                <div
                  key={day}
                  ref={(el) => {
                    if (el) cellRefs.current.set(`${day}-${row}`, el);
                    else cellRefs.current.delete(`${day}-${row}`);
                  }}
                  role="gridcell"
                  data-day={day}
                  data-row={row}
                  tabIndex={isFocus ? 0 : -1}
                  aria-selected={editable ? state === 'selected' : undefined}
                  aria-label={`${dayName(day)} ${toHHmm(start)}–${toHHmm(start + step)}, ${stateLabel[state]}`}
                  className={`wg-cell ${isHour ? 'is-hour-start' : 'is-half'} ${state !== 'empty' ? `is-${state}` : ''} ${preview}`}
                  onFocus={() => {
                    if (!isFocus) setFocus({ day, row });
                  }}
                  onKeyDown={(event) => handleKeyDown(event, day, row)}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dạng danh sách theo ngày (< 768px)                                   */
/* ------------------------------------------------------------------ */

function AddSlotForm({ day, step, onAdd, onCancel, allowOvernight = false }) {
  const [start, setStart] = useState('18:00');
  const [end, setEnd] = useState('22:00');
  const [error, setError] = useState('');
  const [askOvernight, setAskOvernight] = useState(false);
  const id = useId();

  const submit = () => {
    if (!start || !end) return setError(vi.validation.timeRequired);
    if (toMinutes(end) === toMinutes(start)) return setError(vi.validation.timeEndAfterStart);
    if (toMinutes(end) < toMinutes(start)) {
      if (!allowOvernight) return setError(vi.validation.timeEndAfterStart);
      setError('');
      return setAskOvernight(true);
    }
    setError('');
    return onAdd([[day, toMinutes(start), toMinutes(end)]]);
  };

  /** Ca qua đêm 22:00–02:00 → 22:00–24:00 hôm đó + 00:00–02:00 hôm sau */
  const confirmOvernight = () => {
    const nextDay = day === 7 ? 1 : day + 1;
    setAskOvernight(false);
    onAdd([
      [day, toMinutes(start), 24 * 60],
      [nextDay, 0, toMinutes(end)],
    ]);
  };

  return (
    <div className="mt-2">
      <div className="row g-2">
        <div className="col-6">
          <label className="form-label small mb-1" htmlFor={`${id}-start`}>
            {vi.weekGrid.start}
          </label>
          <input
            id={`${id}-start`}
            type="time"
            step={step * 60}
            className={`form-control ${error ? 'is-invalid' : ''}`}
            value={start}
            onChange={(e) => setStart(e.target.value)}
            aria-describedby={error ? `${id}-error` : undefined}
          />
        </div>
        <div className="col-6">
          <label className="form-label small mb-1" htmlFor={`${id}-end`}>
            {vi.weekGrid.end}
          </label>
          <input
            id={`${id}-end`}
            type="time"
            step={step * 60}
            className={`form-control ${error ? 'is-invalid' : ''}`}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            aria-describedby={error ? `${id}-error` : undefined}
          />
        </div>
      </div>
      {error && (
        <div id={`${id}-error`} className="text-danger small mt-1" role="alert">
          {error}
        </div>
      )}
      {askOvernight && (
        <div className="alert alert-info py-2 small mt-2 mb-0" role="alertdialog" aria-labelledby={`${id}-overnight`}>
          <div id={`${id}-overnight`} className="fw-semibold mb-2">
            {vi.availabilityPage.overnightAsk} ({start} → {end})
          </div>
          <div className="d-flex flex-wrap gap-2">
            <button type="button" className="btn btn-sm btn-primary" onClick={confirmOvernight}>
              {vi.availabilityPage.overnightYes}
            </button>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setAskOvernight(false)}>
              {vi.availabilityPage.overnightNo}
            </button>
          </div>
        </div>
      )}
      <div className="d-flex gap-2 mt-2">
        <button type="button" className="btn btn-sm btn-primary" onClick={submit}>
          {vi.common.save}
        </button>
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onCancel}>
          {vi.common.cancel}
        </button>
      </div>
    </div>
  );
}

function SlotChips({ items, variant = '', onRemove }) {
  return (
    <div className="d-flex flex-wrap gap-2">
      {items.map((slot) => (
        <span key={slotLabel(slot)} className={`wg-slot-chip ${variant} ${onRemove ? '' : 'is-readonly'}`}>
          {slotLabel(slot)}
          {onRemove && (
            <button type="button" className="btn btn-sm" onClick={() => onRemove(slot)} aria-label={vi.weekGrid.removeSlot(slotLabel(slot))}>
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

function ListView({ mode, slots, compareSlots, onChange, step, label, allowOvernight, onMerged, addInSheet, legends }) {
  const [addingDay, setAddingDay] = useState(null);
  const editable = mode === 'edit';
  const both = useMemo(() => (mode === 'compare' ? intersectSlots(slots, compareSlots) : []), [mode, slots, compareSlots]);

  /** intervals: [[day, startMin, endMin], …] (ca qua đêm gồm 2 khoảng) */
  const handleAdd = (intervals) => {
    let next = slots;
    let merged = 0;
    for (const [day, start, end] of intervals) {
      const touching = slotsOfDay(next, day).filter((s) => toMinutes(s.start) < end && toMinutes(s.end) > start).length;
      if (touching) merged += touching + 1;
      next = addInterval(next, day, start, end);
    }
    onChange(next);
    if (merged) onMerged?.(merged);
    setAddingDay(null);
  };

  const handleRemove = (slot) =>
    onChange(removeInterval(slots, slot.dayOfWeek, toMinutes(slot.start), toMinutes(slot.end)));

  return (
    <>
    <ul className="list-group" aria-label={label}>
      {DAYS.map((day) => {
        const mine = slotsOfDay(slots, day);
        return (
          <li className="list-group-item py-3" key={day}>
            <div className="fw-semibold mb-2">{dayName(day)}</div>

            {mode !== 'compare' &&
              (mine.length ? (
                <SlotChips items={mine} onRemove={editable ? handleRemove : undefined} />
              ) : (
                <div className="text-body-secondary small">{vi.weekGrid.noSlots}</div>
              ))}

            {mode === 'compare' && (
              <dl className="small mb-0 d-grid gap-2">
                <div>
                  <dt className="fw-normal text-body-secondary mb-1">{legends.both}</dt>
                  <dd className="mb-0">
                    {slotsOfDay(both, day).length ? (
                      <SlotChips items={slotsOfDay(both, day)} variant="is-both" />
                    ) : (
                      <span className="text-body-secondary">—</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="fw-normal text-body-secondary mb-1">{legends.mine}</dt>
                  <dd className="mb-0">
                    {mine.length ? <SlotChips items={mine} /> : <span className="text-body-secondary">—</span>}
                  </dd>
                </div>
                <div>
                  <dt className="fw-normal text-body-secondary mb-1">{legends.other}</dt>
                  <dd className="mb-0">
                    {slotsOfDay(compareSlots, day).length ? (
                      <SlotChips items={slotsOfDay(compareSlots, day)} variant="is-other" />
                    ) : (
                      <span className="text-body-secondary">—</span>
                    )}
                  </dd>
                </div>
              </dl>
            )}

            {editable &&
              (addingDay === day && !addInSheet ? (
                <AddSlotForm day={day} step={step} onAdd={handleAdd} onCancel={() => setAddingDay(null)} allowOvernight={allowOvernight} />
              ) : (
                <button type="button" className="btn btn-sm btn-link px-0 mt-1" onClick={() => setAddingDay(day)}>
                  {vi.weekGrid.addSlot}
                </button>
              ))}
          </li>
        );
      })}
    </ul>
    {addInSheet && editable && (
      <AddSlotSheet day={addingDay} step={step} onAdd={handleAdd} onClose={() => setAddingDay(null)} allowOvernight={allowOvernight} />
    )}
    </>
  );
}

/** Thêm khung giờ trên điện thoại: Offcanvas trượt từ dưới lên, 2 ô giờ */
function AddSlotSheet({ day, step, onAdd, onClose, allowOvernight }) {
  const ref = useRef(null);
  const instanceRef = useRef(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const element = ref.current;
    const instance = Offcanvas.getOrCreateInstance(element);
    instanceRef.current = instance;
    const onHidden = () => closeRef.current();
    element.addEventListener('hidden.bs.offcanvas', onHidden);
    return () => {
      element.removeEventListener('hidden.bs.offcanvas', onHidden);
      disposeOverlay(instance, element);
    };
  }, []);

  useEffect(() => {
    if (day) instanceRef.current?.show();
    else instanceRef.current?.hide();
  }, [day]);

  return (
    <div ref={ref} className="offcanvas offcanvas-bottom h-auto wg-add-sheet" tabIndex={-1} aria-labelledby={titleId}>
      <div className="offcanvas-header border-bottom">
        <h2 id={titleId} className="offcanvas-title h6 mb-0">
          {vi.weekGrid.addSlot.replace('+ ', '')} · {day ? dayName(day) : ''}
        </h2>
        <button type="button" className="btn-close" aria-label={vi.common.close} onClick={onClose} />
      </div>
      <div className="offcanvas-body pt-1">
        {day && <AddSlotForm key={day} day={day} step={step} onAdd={onAdd} onCancel={onClose} allowOvernight={allowOvernight} />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Chú thích màu                                                        */
/* ------------------------------------------------------------------ */

function Legend({ mode, isGrid, legends }) {
  return (
    <div className="mt-2">
      {isGrid && mode === 'compare' && (
        <div className="wg-legend">
          <span>
            <span className="wg-swatch is-both" aria-hidden="true" />
            {legends.both}
          </span>
          <span>
            <span className="wg-swatch is-mine" aria-hidden="true" />
            {legends.mine}
          </span>
          <span>
            <span className="wg-swatch is-other" aria-hidden="true" />
            {legends.other}
          </span>
        </div>
      )}
      {isGrid && mode !== 'compare' && (
        <div className="wg-legend">
          <span>
            <span className="wg-swatch is-selected" aria-hidden="true" />
            {vi.weekGrid.legendSelected}
          </span>
          {mode === 'edit' && <span>{vi.weekGrid.dragHint}</span>}
        </div>
      )}
      {isGrid && mode === 'edit' && <p className="small text-body-secondary mb-0 mt-1">{vi.weekGrid.keyboardHint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */

/**
 * Lưới lịch trong tuần — lịch rảnh là bộ lọc chính của nền tảng.
 *
 * @param {object} props
 * @param {'edit'|'view'|'compare'} [props.mode='view']
 * @param {{ dayOfWeek: number, start: string, end: string }[]} [props.value=[]]  1 = Thứ Hai … 7 = Chủ Nhật
 * @param {{ dayOfWeek: number, start: string, end: string }[]} [props.compareWith=[]]  Lịch so sánh (mode="compare")
 * @param {(slots: object[]) => void} [props.onChange]  Nhận mảng đã chuẩn hoá (khung chồng nhau được gộp)
 * @param {number} [props.minHour=6]
 * @param {number} [props.maxHour=23]
 * @param {number} [props.step=30]  Độ dài mỗi ô (phút)
 * @param {'auto'|'grid'|'list'} [props.layout='auto']  auto: lưới khi ≥ 768px, danh sách khi < 768px
 * @param {string} [props.label]  aria-label cho lưới
 * @param {boolean} [props.allowOvernight=false]  Giờ kết thúc < giờ bắt đầu → hỏi "kéo sang hôm sau?" rồi tách 2 khung
 * @param {(count: number) => void} [props.onMerged]  Khung vừa thêm chồng lên khung có sẵn và đã được gộp
 * @param {boolean} [props.addInSheet=false]  Dạng danh sách: "+ Thêm khung giờ" mở Offcanvas từ dưới lên
 * @param {{ label: string, apply: (slots) => object[] }[]} [props.presets]  Thay các mẫu nhanh mặc định
 * @param {() => void} [props.onClearRequest]  Có thì nút "Xoá tất cả" gọi hàm này (để hỏi lại) thay vì xoá ngay
 * @param {{ mine?: string, other?: string, both?: string }} [props.legends]  Đổi chữ chú thích (mode="compare"), ví dụ phía NTD
 */
export default function WeekGrid({
  mode = 'view',
  value = [],
  compareWith = [],
  onChange,
  minHour = 6,
  maxHour = 23,
  step = 30,
  layout = 'auto',
  label = vi.weekGrid.gridLabel,
  allowOvernight = false,
  onMerged,
  addInSheet = false,
  presets,
  onClearRequest,
  legends,
}) {
  const legendText = { both: vi.weekGrid.legendBoth, mine: vi.weekGrid.legendMine, other: vi.weekGrid.legendOther, ...legends };
  const isWide = useMediaQuery('(min-width: 768px)');
  const isGrid = layout === 'grid' || (layout === 'auto' && isWide);
  const slots = useMemo(() => normalizeSlots(value), [value]);
  const compareSlots = useMemo(() => normalizeSlots(compareWith), [compareWith]);
  const emit = (next) => onChange?.(normalizeSlots(next));

  const shared = { mode, slots, compareSlots, onChange: emit, minHour, maxHour, step, label };

  return (
    <div className="week-grid">
      {mode === 'edit' && (
        <Toolbar slots={slots} onChange={emit} minHour={minHour} maxHour={maxHour} presets={presets} onClearRequest={onClearRequest} />
      )}
      {isGrid ? <GridView {...shared} /> : <ListView {...shared} allowOvernight={allowOvernight} onMerged={onMerged} addInSheet={addInSheet} legends={legendText} />}
      <Legend mode={mode} isGrid={isGrid} legends={legendText} />
    </div>
  );
}
