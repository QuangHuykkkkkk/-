import { MATCH_WEIGHTS } from '../config/students.js';

/**
 * Tính toán khung giờ trong tuần (lịch rảnh của sinh viên, khung giờ làm của tin) và điểm phù hợp.
 * Khung giờ API: { dayOfWeek: 1 (Thứ Hai) … 7 (Chủ nhật), start: 'HH:mm', end: 'HH:mm' }.
 * Giờ kết thúc '23:59' hoặc '24:00' đều được hiểu là hết ngày (1440 phút).
 */

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** 'HH:mm' → phút; '23:59' / '24:00' (giờ kết thúc) → 1440 */
export const toMinutes = (time, { isEnd = false } = {}) => {
  if (isEnd && (time === '24:00' || time === '23:59')) return 1440;
  const match = TIME_REGEX.exec(time ?? '');
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

const sortSlots = (slots) =>
  [...slots].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.start.localeCompare(b.start) || a.end.localeCompare(b.end));

/**
 * Kiểm tra danh sách khung giờ từ client.
 * @returns {{ slots: Array, errors: Array<{ index, message }> }}
 */
export const parseSlots = (input) => {
  const errors = [];
  const slots = [];
  (Array.isArray(input) ? input : []).forEach((raw, index) => {
    const dayOfWeek = Number(raw?.dayOfWeek);
    const start = typeof raw?.start === 'string' ? raw.start.trim() : '';
    const end = typeof raw?.end === 'string' ? raw.end.trim() : '';
    const s = toMinutes(start);
    const e = toMinutes(end, { isEnd: true });
    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 7) errors.push({ index, message: 'Ngày trong tuần không hợp lệ' });
    else if (s === null || e === null) errors.push({ index, message: 'Giờ phải có dạng HH:mm' });
    else if (e <= s) errors.push({ index, message: 'Giờ kết thúc phải sau giờ bắt đầu (ca qua đêm hãy tách thành 2 khung)' });
    else slots.push({ dayOfWeek, start, end: end === '24:00' ? '23:59' : end });
  });
  return { slots: sortSlots(slots), errors };
};

/** Các cặp khung giờ chồng nhau trong cùng ngày (chạm nhau ở đầu mút không tính) */
export const findOverlaps = (slots) => {
  const conflicts = [];
  const sorted = sortSlots(slots);
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    if (prev.dayOfWeek === cur.dayOfWeek && toMinutes(cur.start) < toMinutes(prev.end, { isEnd: true })) {
      conflicts.push([prev, cur]);
    }
  }
  return conflicts;
};

/** Gộp các khoảng [start, end) phút theo từng ngày → Map(day → [[s, e], ...]) */
const mergedByDay = (slots = []) => {
  const byDay = new Map();
  for (const slot of slots) {
    const s = toMinutes(slot.start);
    const e = toMinutes(slot.end, { isEnd: true });
    if (s === null || e === null || e <= s) continue;
    if (!byDay.has(slot.dayOfWeek)) byDay.set(slot.dayOfWeek, []);
    byDay.get(slot.dayOfWeek).push([s, e]);
  }
  for (const [day, ranges] of byDay) {
    ranges.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const range of ranges) {
      const last = merged[merged.length - 1];
      if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
      else merged.push([...range]);
    }
    byDay.set(day, merged);
  }
  return byDay;
};

/** Tổng giờ rảnh / tuần và số ngày có khung giờ: "18 giờ/tuần · 4 ngày" */
export const summarizeSlots = (slots = []) => {
  let totalMinutes = 0;
  const byDay = mergedByDay(slots);
  byDay.forEach((ranges) => ranges.forEach(([s, e]) => (totalMinutes += e - s)));
  return { totalMinutes, totalHours: Math.round((totalMinutes / 60) * 10) / 10, days: byDay.size };
};

/**
 * Độ khớp lịch: mỗi khung giờ của tin được tính "khớp" khi lịch rảnh phủ kín khung đó.
 * @returns {{ matchedSlots, totalSlots, matchedMinutes, totalMinutes, slots: Array<{ dayOfWeek, start, end, covered }> }}
 */
export const scheduleOverlap = (availability = [], jobSchedules = []) => {
  const free = mergedByDay(availability);
  let matchedMinutes = 0;
  let totalMinutes = 0;
  const slots = sortSlots(jobSchedules).map((slot) => {
    const s = toMinutes(slot.start);
    const e = toMinutes(slot.end, { isEnd: true });
    const length = Math.max(e - s, 0);
    totalMinutes += length;
    let covered = 0;
    for (const [fs, fe] of free.get(slot.dayOfWeek) ?? []) covered += Math.max(0, Math.min(e, fe) - Math.max(s, fs));
    matchedMinutes += covered;
    return { dayOfWeek: slot.dayOfWeek, start: slot.start, end: slot.end, covered: length > 0 && covered >= length };
  });
  return {
    matchedSlots: slots.filter((x) => x.covered).length,
    totalSlots: slots.length,
    matchedMinutes,
    totalMinutes,
    slots,
  };
};

/**
 * Điểm phù hợp sinh viên – tin (0–100, chỉ để tham khảo).
 * Trả null khi hồ sơ thiếu dữ liệu (chưa có lịch rảnh hoặc chưa có kỹ năng).
 * Tiêu chí không áp dụng (tin không ghi kỹ năng, SV chưa chọn khu vực…) = null và không tính vào tổng.
 *
 * @param {object} student { skillIds: number[], availability: slots, preferredWardIds, preferredProvinceIds, preferredIndustryIds, completenessPct }
 * @param {object} job     { skills: [{ id, isRequired }], schedules, wardId, provinceId, industryId, industryParentId }
 * @param {Map}    industries lookup.industries (để so ngành cha / anh em)
 */
export const computeMatch = (student, job, industries) => {
  if (!student.availability?.length || !student.skillIds?.length) return null;

  const scores = {};
  if (job.skills?.length) {
    const have = new Set(student.skillIds);
    let total = 0;
    let got = 0;
    job.skills.forEach((s) => {
      const weight = s.isRequired ? 2 : 1;
      total += weight;
      if (have.has(s.id)) got += weight;
    });
    scores.skill = (got / total) * 100;
  } else scores.skill = null;

  if (job.schedules?.length) {
    const overlap = scheduleOverlap(student.availability, job.schedules);
    scores.schedule = overlap.totalMinutes ? (overlap.matchedMinutes / overlap.totalMinutes) * 100 : null;
  } else scores.schedule = null;

  // Cùng phường/xã mong muốn = 100, cùng tỉnh/thành = 50
  if (student.preferredWardIds?.length && (job.wardId || job.provinceId)) {
    if (job.wardId && student.preferredWardIds.includes(job.wardId)) scores.location = 100;
    else if (job.provinceId && student.preferredProvinceIds?.includes(job.provinceId)) scores.location = 50;
    else scores.location = 0;
  } else scores.location = null;

  if (student.preferredIndustryIds?.length && job.industryId) {
    const parentOf = (id) => industries?.get(id)?.parentId ?? null;
    const jobParent = parentOf(job.industryId);
    const prefs = student.preferredIndustryIds;
    if (prefs.includes(job.industryId) || (jobParent && prefs.includes(jobParent))) scores.industry = 100;
    else if (jobParent && prefs.some((id) => parentOf(id) === jobParent || id === jobParent)) scores.industry = 50;
    else scores.industry = 0;
  } else scores.industry = null;

  scores.profile = Math.min(Math.max(student.completenessPct ?? 0, 0), 100);

  let weightSum = 0;
  let sum = 0;
  Object.entries(MATCH_WEIGHTS).forEach(([key, weight]) => {
    if (scores[key] === null || scores[key] === undefined) return;
    weightSum += weight;
    sum += scores[key] * weight;
  });
  const applicable = Object.values(scores).filter((v) => v !== null).length;
  const round = (v) => (v === null ? null : Math.round(v));
  return {
    total: weightSum ? Math.round(sum / weightSum) : null,
    skill: round(scores.skill),
    schedule: round(scores.schedule),
    location: round(scores.location),
    industry: round(scores.industry),
    profile: round(scores.profile),
    /** Số tiêu chí tính được: 5 → high, 4 → medium, còn lại → low */
    confidence: applicable >= 5 ? 'high' : applicable === 4 ? 'medium' : 'low',
  };
};
