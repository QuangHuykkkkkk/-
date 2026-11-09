/**
 * Xử lý khung giờ trong tuần cho WeekGrid.
 * Slot: { dayOfWeek: 1..7 (1 = Thứ Hai), start: 'HH:mm', end: 'HH:mm' }
 * Mọi phép tính dùng số phút trong ngày.
 */

export const DAYS = [1, 2, 3, 4, 5, 6, 7];

export const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + (m || 0);
};

export const toHHmm = (minutes) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export const slotLabel = (slot) => `${slot.start}–${slot.end}`;

/** Gộp các khung chồng nhau hoặc nối tiếp nhau; bỏ khung không hợp lệ (kết thúc ≤ bắt đầu). */
export const normalizeSlots = (slots = []) => {
  const result = [];
  for (const day of DAYS) {
    const intervals = slots
      .filter((s) => Number(s.dayOfWeek) === day)
      .map((s) => [toMinutes(s.start), toMinutes(s.end)])
      .filter(([start, end]) => end > start)
      .sort((a, b) => a[0] - b[0]);

    const merged = [];
    for (const [start, end] of intervals) {
      const last = merged.at(-1);
      if (last && start <= last[1]) last[1] = Math.max(last[1], end);
      else merged.push([start, end]);
    }
    merged.forEach(([start, end]) => result.push({ dayOfWeek: day, start: toHHmm(start), end: toHHmm(end) }));
  }
  return result;
};

export const slotsOfDay = (slots, day) => slots.filter((s) => s.dayOfWeek === day);

export const addInterval = (slots, day, startMin, endMin) =>
  normalizeSlots([...slots, { dayOfWeek: day, start: toHHmm(startMin), end: toHHmm(endMin) }]);

/** Xoá khoảng [startMin, endMin) khỏi một ngày (có thể tách đôi khung đang có). */
export const removeInterval = (slots, day, startMin, endMin) => {
  const next = [];
  for (const slot of slots) {
    if (slot.dayOfWeek !== day) {
      next.push(slot);
      continue;
    }
    const s = toMinutes(slot.start);
    const e = toMinutes(slot.end);
    if (e <= startMin || s >= endMin) {
      next.push(slot);
      continue;
    }
    if (s < startMin) next.push({ dayOfWeek: day, start: slot.start, end: toHHmm(startMin) });
    if (e > endMin) next.push({ dayOfWeek: day, start: toHHmm(endMin), end: slot.end });
  }
  return normalizeSlots(next);
};

/** Ô [startMin, endMin) có giao với khung nào của ngày không. */
export const overlaps = (slots, day, startMin, endMin) =>
  slots.some((s) => s.dayOfWeek === day && toMinutes(s.start) < endMin && toMinutes(s.end) > startMin);

/** Phần giao của hai lịch (dùng cho chế độ so sánh). */
export const intersectSlots = (a, b) => {
  const result = [];
  for (const day of DAYS) {
    for (const x of slotsOfDay(a, day)) {
      for (const y of slotsOfDay(b, day)) {
        const start = Math.max(toMinutes(x.start), toMinutes(y.start));
        const end = Math.min(toMinutes(x.end), toMinutes(y.end));
        if (end > start) result.push({ dayOfWeek: day, start: toHHmm(start), end: toHHmm(end) });
      }
    }
  }
  return normalizeSlots(result);
};

/** Sao chép khung giờ của ngày nguồn sang các ngày đích (thay thế lịch cũ của ngày đích). */
export const copyDay = (slots, fromDay, toDays) => {
  const source = slotsOfDay(slots, fromDay);
  const kept = slots.filter((s) => !toDays.includes(s.dayOfWeek));
  const copies = toDays.flatMap((day) => source.map((s) => ({ ...s, dayOfWeek: day })));
  return normalizeSlots([...kept, ...copies]);
};

export const presetEvenings = (slots, minHour, maxHour) => {
  const start = Math.max(18 * 60, minHour * 60);
  const end = Math.min(22 * 60, maxHour * 60);
  if (end <= start) return slots;
  return normalizeSlots([
    ...slots,
    ...DAYS.map((day) => ({ dayOfWeek: day, start: toHHmm(start), end: toHHmm(end) })),
  ]);
};

export const presetWeekend = (slots, minHour, maxHour) =>
  normalizeSlots([
    ...slots,
    { dayOfWeek: 6, start: toHHmm(minHour * 60), end: toHHmm(maxHour * 60) },
    { dayOfWeek: 7, start: toHHmm(minHour * 60), end: toHHmm(maxHour * 60) },
  ]);
