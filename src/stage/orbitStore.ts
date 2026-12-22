import { useSyncExternalStore } from 'react';
import { DEFAULT_ORBIT, Orbit, clampOrbit } from './roomMath';
import { loadJSON, saveJSON } from '../utils/storage';

/** The 3D view's angle: shared by every stage in the app and remembered between visits. */
const KEY = 'view3d:v1';
const saved = loadJSON<Partial<Orbit> | null>(KEY, null);
let orbit: Orbit = clampOrbit({
  yaw: Number.isFinite(saved?.yaw) ? Number(saved!.yaw) : DEFAULT_ORBIT.yaw,
  pitch: Number.isFinite(saved?.pitch) ? Number(saved!.pitch) : DEFAULT_ORBIT.pitch,
});
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | undefined;

export function setOrbit(next: Orbit) {
  orbit = clampOrbit(next);
  listeners.forEach((fn) => fn());
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveJSON(KEY, orbit), 300);
}
export const resetOrbit = () => setOrbit(DEFAULT_ORBIT);
export const isDefaultOrbit = (o: Orbit) => o.yaw === DEFAULT_ORBIT.yaw && o.pitch === DEFAULT_ORBIT.pitch;

export function useOrbit(): Orbit {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => orbit
  );
}
