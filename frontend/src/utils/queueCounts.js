import { useSyncExternalStore } from 'react';
import { getQueueCounts } from '../api/statsApi';

/**
 * Số việc chờ xử lý của Admin: { verifications, jobs, reports }.
 * Dùng chung cho badge thanh bên và trang Tổng quan nên hai nơi luôn khớp nhau.
 */
let counts = null;
const listeners = new Set();

export const setQueueCounts = (next) => {
  counts = next;
  listeners.forEach((fn) => fn());
};

/** Gọi lại sau mỗi quyết định; lỗi tạm thời → giữ số cũ, thử lại ở lượt sau */
export const refreshQueueCounts = () => getQueueCounts().then(setQueueCounts, () => undefined);

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useQueueCounts = () => useSyncExternalStore(subscribe, () => counts);
