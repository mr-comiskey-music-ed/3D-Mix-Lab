/**
 * Small, failure-proof wrappers around localStorage.
 *
 * Everything stays in the student's own browser on their own Chromebook — nothing is sent
 * anywhere. Reads and writes are wrapped in try/catch because storage can be blocked or
 * full, and the app must keep working (just without saving) when that happens.
 */

const PREFIX = 'mixlab:';

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Whether the last save worked, for the "Saved" status in the header. */
export type SaveStatus = 'saved' | 'failed';
let status: SaveStatus = 'saved';
const listeners = new Set<(s: SaveStatus) => void>();
const setStatus = (s: SaveStatus) => {
  status = s;
  listeners.forEach((fn) => fn(s));
};
export const getSaveStatus = () => status;
export function onSaveStatus(fn: (s: SaveStatus) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function saveJSON(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    setStatus('saved');
  } catch {
    // Storage full or blocked: keep working without saving, and say so in the header.
    setStatus('failed');
  }
}

export function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    // ignore
  }
}
