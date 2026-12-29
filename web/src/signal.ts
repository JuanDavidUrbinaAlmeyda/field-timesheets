import { useSyncExternalStore } from 'react';

const KEY = 'signal';
const listeners = new Set<() => void>();

function saved() {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}
let on = saved();

/** The demo's own signal. It stays off after a reload, like a real one would. */
export const signal = {
  get on() {
    return on;
  },
  set(next: boolean) {
    on = next;
    try {
      localStorage.setItem(KEY, next ? 'on' : 'off');
    } catch {}
    for (const listener of listeners) listener();
  },
};

/** Whether there's any point in trying. The browser only knows for sure when there's no network at all. */
export const reachable = () => on && navigator.onLine;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useSignal = () => useSyncExternalStore(subscribe, () => on);
