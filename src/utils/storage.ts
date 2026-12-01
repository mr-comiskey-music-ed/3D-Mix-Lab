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

export function saveJSON(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: keep working without saving.
  }
}

export function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    // ignore
  }
}
