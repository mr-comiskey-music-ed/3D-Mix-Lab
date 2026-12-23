import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ViewMode, ThemeMode, SoundBubble, PAN_LIMIT, clampPan } from '../types';
import { getFrequencyAssessment } from '../utils/frequencyAssessment';
import {
  Camera,
  DR,
  BUBBLE_SCALE,
  PAN_WORLD,
  Vec3,
  axesOf,
  bandOfY,
  formatHz,
  hzOfY,
  cameraFor,
  depthOf,
  outline,
  roomGrid,
  roomHeight,
  screenToWorldDelta,
  worldOf,
} from '../stage/roomMath';
import { RotateCcw } from 'lucide-react';
import { audioEngine } from '../utils/audioEngine';
import { useOrbit, setOrbit, resetOrbit, isDefaultOrbit } from '../stage/orbitStore';
import { StickerDefs, StickerLabel, StickerRoom, StickerSound, TrailStep, Volume, Shine, hashId, placeLabels, shineOf, reverbTrail, volumeOf, INK, BRAND } from '../stage/sticker';

/** Sounds right at the front (0-5% depth) get extra prominence. */
const UP_FRONT_DEPTH = 5;
const isUpFront = (b: SoundBubble) => depthOf(b) <= UP_FRONT_DEPTH;

interface Stage3DProps {
  bubbles: SoundBubble[];
  selectedId: string | null;
  selectedIds?: string[];
  onSelectBubble: (id: string | null, isMulti?: boolean) => void;
  onSelectMultiple?: (ids: string[]) => void;
  onUpdateBubble: (updated: SoundBubble) => void;
  onUpdateBubbles?: (updated: SoundBubble[]) => void;
  /** inPlace: the copy goes exactly where the original is (Alt-drag). Returns the copy's id. */
  onDuplicateBubble: (id: string, inPlace?: boolean) => string | void;
  onDuplicateBubbles?: (ids: string[], inPlace?: boolean) => string[] | void;
  onDeleteBubble: (id: string) => void;
  onDeleteBubbles?: (ids: string[]) => void;
  onAddBubble?: (template: any) => void;
  viewMode: ViewMode;
  theme: ThemeMode;
  currentTime: number;
  readOnly?: boolean;
  onToggleSolo?: (id: string) => void;
  onToggleMute?: (id: string) => void;
  /**
   * Answer overlay ("Diagram a Song"): where each sound sits in the reference mix.
   * Drawn as dashed outlines, with a line from the matching sound (same id) to its spot.
   */
  ghostBubbles?: SoundBubble[];
  /** Arrows from each sound to its ghost: only the selected sound's (default), or every ghost shown. */
  ghostArrows?: 'selected' | 'all';
  /** Show the frequency-guidance "!" badges (off for ear-training). */
  showGuidance?: boolean;
  /**
   * Keep the low end clear (default on): a sound dipping well into a bass/kick/808 below it
   * gets its bottom rounded off around it. Off for Challenges, where that clash is the lesson.
   */
  protectLowEnd?: boolean;
}

const VIEW_HINT: Record<ViewMode, string> = {
  front: 'Front view · drag a bubble to set pan (X) and frequency (Y)',
  top: "Bird's-eye view · drag to set pan (X) and depth (Z)",
  '3d': '3D view · drag to look around · move sounds in Front or Bird\u2019s-eye',
};

// A single region from 0:00 to the default song length (3:30) means "plays the whole song",
// so it stays on even when the loaded song is longer than 3:30.
const DEFAULT_SONG_LENGTH = 210;
const isActiveAt = (b: SoundBubble, t: number) =>
  !b.regions ||
  b.regions.length === 0 ||
  (b.regions.length === 1 && b.regions[0].start <= 0 && b.regions[0].end >= DEFAULT_SONG_LENGTH - 0.5) ||
  b.regions.some((r) => t >= r.start && t <= r.end);

interface Drawn {
  b: SoundBubble;
  C: Vec3;
  axes: Vec3;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
  bw: number;
  bh: number;
  depthZ: number;
  fade: number;
  floor: { x: number; y: number; rx: number; ry: number; rot: number } | null;
  drift: { x: number; y: number };
  shine: Shine | null;
  scale: number;
  rx0?: number;
  depth: number;
  trail: TrailStep[];
  vol: Volume;
}


const Stage3DInner: React.FC<Stage3DProps> = ({
  bubbles,
  selectedId,
  selectedIds,
  onSelectBubble,
  onSelectMultiple,
  onUpdateBubble,
  onUpdateBubbles,
  onDuplicateBubble,
  onDuplicateBubbles,
  onAddBubble,
  viewMode,
  theme,
  currentTime,
  readOnly = false,
  onToggleSolo,
  onToggleMute,
  ghostBubbles,
  ghostArrows = 'selected',
  showGuidance = true,
  protectLowEnd = true,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const containerRef = useRef<HTMLDivElement>(null);
  const lastDragPos = useRef<{ clientX: number; clientY: number } | null>(null);
  const [dims, setDims] = useState({ width: 900, height: 600 });
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [keyFocusId, setKeyFocusId] = useState<string | null>(null);
  const currentSelectedIds = selectedIds && selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];
  const canEdit = !readOnly && viewMode !== '3d';

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setDims({ width: el.clientWidth, height: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ---------- Camera + room ----------
  // Front view: room in the middle, band names in a column either side.
  const side = viewMode === 'front' ? (dims.width > 640 ? 118 : 72) : 4;
  const HR = roomHeight(dims.width - 2 * side, dims.height);
  const orbitNow = useOrbit();
  const orbit = viewMode === '3d' ? orbitNow : null;
  const cam: Camera = useMemo(
    () => cameraFor(viewMode, dims.width, dims.height, HR, side, orbit ?? undefined),
    [viewMode, dims.width, dims.height, HR, side, orbit]
  );
  const grid = useMemo(() => roomGrid(cam, viewMode, HR), [cam, viewMode, HR]);

  // ---------- Sounds as the camera sees them ----------
  // Results are cached per sound object, so a drag only recomputes the sound being moved.
  const drawnCache = useRef<{ cam: Camera | null; viewMode: ViewMode | null; map: WeakMap<SoundBubble, Drawn> }>({
    cam: null,
    viewMode: null,
    map: new WeakMap(),
  });
  const drawn: Drawn[] = useMemo(() => {
    const cache = drawnCache.current;
    if (cache.cam !== cam || cache.viewMode !== viewMode) {
      cache.cam = cam;
      cache.viewMode = viewMode;
      cache.map = new WeakMap();
    }
    const sFront = cam.project([0, HR / 2, 0]).s;
    return bubbles
      .map((b) => {
        const hit = cache.map.get(b);
        if (hit) return hit;
        const C = worldOf(b, HR);
        const axes = axesOf(b);
        const p = cam.project(C);
        const body = outline(cam, C, [[axes[0], 0, 0], [0, axes[1], 0], [0, 0, axes[2]]]);
        const fl = cam.project([C[0], 0, C[2]]);
        const sh = outline(cam, [C[0], 0, C[2]], [[axes[0] * 0.9, 0, 0], [0, 0, axes[2] * 0.9]]);
        const bk = cam.project([C[0], C[1], C[2] + 0.8]);
        // Fade by depth in the mix (front = full, back wall = dimmer), not by distance from the
        // camera — otherwise low sounds looked 'far away' in the bird's-eye view.
        const t = Math.max(0, Math.min(1, 1 - C[2] / DR));
        const result: Drawn = {
          b,
          C,
          axes,
          cx: p.x,
          cy: p.y,
          rx: body.rx,
          ry: body.ry,
          rot: body.rot,
          bw: body.bw,
          bh: body.bh,
          depthZ: p.z,
          fade: Math.min(1, 0.55 + 0.45 * t + (isUpFront(b) ? 0.1 : 0)),
          floor: viewMode === 'top' ? null : { x: fl.x, y: fl.y, rx: sh.rx, ry: sh.ry, rot: sh.rot },
          drift: { x: (bk.x - p.x) * 0.5, y: (bk.y - p.y) * 0.5 },
          shine: shineOf(cam, C, axes),
          scale: Math.min(1.1, p.s / sFront + 0.15),
          depth: depthOf(b),
          trail: reverbTrail(cam, C, body.rx, body.ry, b.reverb, viewMode),
          vol: volumeOf(cam, C, axes, b.saturation > 4 ? b.saturation / 100 : 0, hashId(b.id)),
        };
        cache.map.set(b, result);
        return result;
      })
      .sort((a, b) => b.depthZ - a.depthZ); // far first, near last (on top)
  }, [bubbles, cam, HR, viewMode]);

  // Answer overlay positions (same projection as the sounds themselves)
  const ghosts = useMemo(
    () =>
      (ghostBubbles || []).map((b) => {
        const C = worldOf(b, HR);
        const axes = axesOf(b);
        const p = cam.project(C);
        const body = outline(cam, C, [[axes[0], 0, 0], [0, axes[1], 0], [0, 0, axes[2]]]);
        return { b, cx: p.x, cy: p.y, rx: body.rx, ry: body.ry, rot: body.rot, vol: volumeOf(cam, C, axes, 0, 0, false) };
      }),
    [ghostBubbles, cam, HR]
  );

  // While the song is stopped, sounds that aren't playing are only half faded, so every name can be read.
  // During playback they fade much further, so what's playing right now stands out.
  const [playing, setPlaying] = useState(false);
  useEffect(() => audioEngine.subscribe((_t, p) => setPlaying(p)), []);
  const softDim = !playing;

  const anySolo = bubbles.some((b) => b.solo);
  // A selected sound always shows fully, even when it isn't playing right now.
  const isDimmed = (b: SoundBubble) => !currentSelectedIds.includes(b.id) && (!isActiveAt(b, currentTime) || !!b.mute || (anySolo && !b.solo));

  // Sounds that aren't playing right now are drawn first (underneath) and almost disappear.
  const paintOrder = [...drawn.filter((d) => isDimmed(d.b)), ...drawn.filter((d) => !isDimmed(d.b))];
  const live = drawn.filter((d) => !isDimmed(d.b));

  // ---- Keep the low end clear ----
  // A playing sound whose bottom dips LOW_END_OVERLAP or more into a playing bass / kick / 808
  // below it gets its bottom rounded off along the low sound's top, so the low end stays whole.
  const LOW_END_OVERLAP = 0.3;
  const isLowEnd = (b: SoundBubble) =>
    b.category === 'bass' || (b.category === 'drums' && /kick|808|sub|bass drum/i.test(b.name)) || /\b808\b/.test(b.name);
  const carve: Record<string, Drawn[]> = {};
  if (protectLowEnd && viewMode !== 'top') {
    const lows = live.filter((d) => isLowEnd(d.b));
    live
      .filter((u) => !isLowEnd(u.b))
      .forEach((u) => {
        const under = lows.filter((l) => {
          if (l.cy <= u.cy) return false; // only low sounds sitting below it
          if (Math.abs(l.cx - u.cx) > (l.bw + u.bw) * 0.8) return false;
          const dip = u.cy + u.bh - (l.cy - l.bh);
          return dip / (2 * l.bh) >= LOW_END_OVERLAP;
        });
        if (under.length) carve[u.b.id] = under;
      });
  }
  const carveMaskId = (id: string) => (carve[id] ? `${uid}-carve-${id}` : undefined);

  // ---------- Interaction state ----------
  const [dragState, setDragState] = useState<{
    ids: string[];
    startX: number;
    startY: number;
    init: Record<string, { x: number; y: number; depth: number; map: (dx: number, dy: number) => [number, number] }>;
    /** Alt-drag: copy the sounds once the pointer moves, then drag the copies. */
    copy?: boolean;
  } | null>(null);
  const copiedRef = useRef(false);
  const [resizeState, setResizeState] = useState<{
    id: string;
    handle: 'left' | 'right' | 'top' | 'bottom';
    startX: number;
    startY: number;
    initW: number;
    initH: number;
    map: (dx: number, dy: number) => [number, number];
  } | null>(null);
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
    isShift: boolean;
    initial: string[];
  } | null>(null);
  const [snapDepth, setSnapDepth] = useState<number | null>(null);

  // ---- Clicking through a pile of sounds ----
  // When sounds sit on top of each other, clicking the pile again selects the one behind the
  // selected one (then the next, wrapping around). Dragging still moves the selected sound.
  const cycleRef = useRef<{ x: number; y: number; nextId: string } | null>(null);
  /** The sounds under a screen point, nearest first. */
  const stackAt = (clientX: number, clientY: number): SoundBubble[] => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return [];
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    return paintOrder
      .filter((d) => {
        const r = (d.rot * Math.PI) / 180;
        const dx = px - d.cx;
        const dy = py - d.cy;
        const u = (dx * Math.cos(r) + dy * Math.sin(r)) / Math.max(10, d.rx);
        const v = (-dx * Math.sin(r) + dy * Math.cos(r)) / Math.max(10, d.ry);
        return u * u + v * v <= 1;
      })
      .reverse()
      .map((d) => d.b);
  };

  const handleBubblePointerDown = (e: React.PointerEvent, hit: SoundBubble) => {
    e.stopPropagation();
    if (viewMode === '3d' && e.button === 0) {
      const shift = e.shiftKey;
      startOrbit(e, () => onSelectBubble(hit.id, shift));
      return;
    }
    let b = hit;
    cycleRef.current = null;
    if (!e.shiftKey && !e.altKey && currentSelectedIds.length === 1) {
      const stack = stackAt(e.clientX, e.clientY);
      const at = stack.findIndex((x) => x.id === currentSelectedIds[0]);
      if (stack.length > 1 && at >= 0) {
        const next = stack[(at + 1) % stack.length];
        if (!canEdit) {
          onSelectBubble(next.id, false);
          return;
        }
        b = stack[at]; // a drag moves the selected sound; a plain click moves on to `next`
        cycleRef.current = { x: e.clientX, y: e.clientY, nextId: next.id };
      }
    }
    if (!canEdit) {
      onSelectBubble(b.id, e.shiftKey);
      return;
    }
    let ids: string[];
    if (e.shiftKey) {
      ids = currentSelectedIds.includes(b.id) ? currentSelectedIds.filter((id) => id !== b.id) : [...currentSelectedIds, b.id];
      if (onSelectMultiple) onSelectMultiple(ids);
      else onSelectBubble(b.id, true);
    } else if (currentSelectedIds.includes(b.id) && currentSelectedIds.length > 1) {
      ids = currentSelectedIds; // keep the group for a group drag
    } else {
      ids = [b.id];
      if (onSelectMultiple) onSelectMultiple(ids);
      else onSelectBubble(b.id, false);
    }
    const init: Record<string, { x: number; y: number; depth: number; map: (dx: number, dy: number) => [number, number] }> = {};
    bubbles
      .filter((x) => ids.includes(x.id))
      .forEach((x) => {
        init[x.id] = {
          x: x.x,
          y: x.y,
          depth: depthOf(x),
          map: screenToWorldDelta(cam, worldOf(x, HR), 0, viewMode === 'top' ? 2 : 1),
        };
      });
    copiedRef.current = false;
    setDragState({ ids, startX: e.clientX, startY: e.clientY, init, copy: e.altKey });
  };

  const handleResizePointerDown = (e: React.PointerEvent, d: Drawn, handle: 'left' | 'right' | 'top' | 'bottom') => {
    if (!canEdit || viewMode !== 'front') return;
    e.stopPropagation();
    setResizeState({
      id: d.b.id,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      initW: d.b.width,
      initH: d.b.height,
      map: screenToWorldDelta(cam, d.C, 0, 1),
    });
  };

  useEffect(() => {
    if (!dragState && !resizeState && !marquee) return;
    const onMove = (e: PointerEvent) => {
      if (dragState) {
        const dx = e.clientX - dragState.startX;
        const dy = e.clientY - dragState.startY;
        if (dragState.copy) {
          // Alt-drag (like Slides): once the pointer moves, copy in place and carry the copies away.
          if (copiedRef.current || Math.hypot(dx, dy) < 4) return;
          copiedRef.current = true;
          const made =
            dragState.ids.length > 1 && onDuplicateBubbles
              ? onDuplicateBubbles(dragState.ids, true) || []
              : dragState.ids.map((id) => onDuplicateBubble(id, true)).filter((x): x is string => typeof x === 'string');
          if (made.length !== dragState.ids.length) {
            setDragState({ ...dragState, copy: false }); // couldn't copy: just move them
            return;
          }
          const init: typeof dragState.init = {};
          made.forEach((id, i) => (init[id] = dragState.init[dragState.ids[i]]));
          setDragState({ ...dragState, ids: made, init, copy: false });
          return;
        }
        let snapped: number | null = null;
        const updated: SoundBubble[] = [];
        dragState.ids.forEach((id) => {
          const b = bubbles.find((x) => x.id === id);
          const init = dragState.init[id];
          if (!b || !init) return;
          const [dA, dB] = init.map(dx, dy);
          let x = clampPan(init.x + (dA / PAN_WORLD) * PAN_LIMIT);
          if (Math.abs(x) <= 1.8) {
            x = 0;
            snapped = depthOf(b);
          }
          if (viewMode === 'top') {
            const depth = Math.round(Math.max(0, Math.min(100, init.depth + (dB / DR) * 100)));
            updated.push({ ...b, x, z: depth, volume: 100 - depth });
          } else {
            const y = Math.round(Math.max(0, Math.min(100, init.y + (dB / HR) * 100)));
            updated.push({ ...b, x, y });
          }
        });
        setSnapDepth(snapped);
        if (updated.length) {
          if (onUpdateBubbles) onUpdateBubbles(updated);
          else updated.forEach((u) => onUpdateBubble(u));
        }
      } else if (resizeState) {
        const b = bubbles.find((x) => x.id === resizeState.id);
        if (!b) return;
        const [dX, dY] = resizeState.map(e.clientX - resizeState.startX, e.clientY - resizeState.startY);
        let w = resizeState.initW;
        let h = resizeState.initH;
        if (resizeState.handle === 'right') w += dX * (1000 / BUBBLE_SCALE);
        if (resizeState.handle === 'left') w -= dX * (1000 / BUBBLE_SCALE);
        if (resizeState.handle === 'top') h += dY * (1000 / BUBBLE_SCALE);
        if (resizeState.handle === 'bottom') h -= dY * (1000 / BUBBLE_SCALE);
        onUpdateBubble({
          ...b,
          width: Math.round(Math.max(20, Math.min(600, w))),
          height: Math.round(Math.max(20, Math.min(300, h))),
        });
      } else if (marquee && containerRef.current) {
        setMarquee((m) => (m ? { ...m, currentX: e.clientX, currentY: e.clientY } : null));
        if (Math.hypot(e.clientX - marquee.startX, e.clientY - marquee.startY) > 5) {
          const rect = containerRef.current.getBoundingClientRect();
          const l = Math.min(marquee.startX, e.clientX) - rect.left;
          const t = Math.min(marquee.startY, e.clientY) - rect.top;
          const r = l + Math.abs(e.clientX - marquee.startX);
          const btm = t + Math.abs(e.clientY - marquee.startY);
          const hit = drawn
            .filter((d) => !(d.cx + d.bw < l || d.cx - d.bw > r || d.cy + d.bh < t || d.cy - d.bh > btm))
            .map((d) => d.b.id);
          const combined = marquee.isShift ? Array.from(new Set([...marquee.initial, ...hit])) : hit;
          if (onSelectMultiple) onSelectMultiple(combined);
          else if (combined.length) onSelectBubble(combined[0]);
        }
      }
    };
    const onUp = (e: PointerEvent) => {
      const cycle = cycleRef.current;
      cycleRef.current = null;
      if (cycle && Math.hypot(e.clientX - cycle.x, e.clientY - cycle.y) < 4) {
        if (onSelectMultiple) onSelectMultiple([cycle.nextId]);
        else onSelectBubble(cycle.nextId, false);
      }
      if (marquee && Math.hypot(marquee.currentX - marquee.startX, marquee.currentY - marquee.startY) <= 5) {
        if (onSelectMultiple) onSelectMultiple([]);
        else onSelectBubble(null);
      }
      setMarquee(null);
      setDragState(null);
      setResizeState(null);
      setSnapDepth(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragState, resizeState, marquee, bubbles, drawn, viewMode, HR, onUpdateBubble, onUpdateBubbles, onSelectMultiple, onSelectBubble, onDuplicateBubble, onDuplicateBubbles]);

  // ---- 3D: drag anywhere to look around the room (a plain click still selects) ----
  const startOrbit = (e: React.PointerEvent, onClick?: () => void) => {
    const start = { x: e.clientX, y: e.clientY, yaw: orbitNow.yaw, pitch: orbitNow.pitch };
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      // Drag right: the room turns to show more of its left side. Drag down: look from higher up.
      setOrbit({ yaw: start.yaw - dx * 0.35, pitch: start.pitch + dy * 0.35 });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (!moved) onClick?.();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const orbitKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 15 : 5;
    const d: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = d[e.key];
    if (!m) return false;
    e.preventDefault();
    e.stopPropagation();
    setOrbit({ yaw: orbitNow.yaw + m[0], pitch: orbitNow.pitch + m[1] });
    return true;
  };

  const handleStagePointerDown = (e: React.PointerEvent) => {
    if (viewMode === '3d' && e.button === 0) {
      const target = e.target as Element;
      if (target.closest('button') || target.closest('[data-stage-control="true"]')) return;
      startOrbit(e, () => onSelectBubble(null));
      return;
    }
    if (e.button !== 0 || readOnly) return;
    const target = e.target as Element;
    if (target.closest('button') || target.closest('[data-stage-control="true"]')) return;
    // Front and Bird's-eye: drag on empty space to select several sounds at once.
    setMarquee({
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      isShift: e.shiftKey,
      initial: e.shiftKey ? currentSelectedIds : [],
    });
  };

  // Drop an instrument from the palette where the pointer is (at its starting depth).
  const handleStageDrop = (e: React.DragEvent) => {
    e.preventDefault();
    try {
      const raw = e.dataTransfer.getData('application/json');
      if (!raw || !onAddBubble) return;
      const item = JSON.parse(raw);
      if (!item || !item.name) return;
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || viewMode === '3d') {
        onAddBubble(item);
        return;
      }
      const clientX = e.clientX || lastDragPos.current?.clientX || rect.left + rect.width / 2;
      const clientY = e.clientY || lastDragPos.current?.clientY || rect.top + rect.height / 2;
      const depth = 100 - (item.volume ?? 80);
      const startY = typeof item.y === 'number' ? item.y : 60;
      const anchor: Vec3 = [0, (startY / 100) * HR, (depth / 100) * DR];
      const p0 = cam.project(anchor);
      const map = screenToWorldDelta(cam, anchor, 0, viewMode === 'top' ? 2 : 1);
      const [dA, dB] = map(clientX - rect.left - p0.x, clientY - rect.top - p0.y);
      const x = clampPan((dA / PAN_WORLD) * PAN_LIMIT);
      if (viewMode === 'top') {
        const d = Math.round(Math.max(0, Math.min(100, depth + (dB / DR) * 100)));
        onAddBubble({ ...item, x, y: startY, volume: 100 - d });
      } else {
        onAddBubble({ ...item, x, y: Math.round(Math.max(0, Math.min(100, startY + (dB / HR) * 100))) });
      }
    } catch (err) {
      console.error('Failed to drop instrument onto stage', err);
    }
  };

  // ---------- Name placement (nearest first; centered, then below, then above) ----------
  // Playing sounds pick first (nearest first). Silent sounds keep their name in the middle,
  // drawn faintly, and never push a playing sound's name out of its bubble.
  const dimKey = drawn.map((d) => (isDimmed(d.b) ? '0' : '1')).join('');
  const labelSpots = useMemo(
    () => placeLabels(paintOrder, isDimmed, (d) => (d as Drawn).scale),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [drawn, dimKey]
  );

  const snapLine = useMemo(() => {
    if (snapDepth === null) return null;
    if (viewMode === 'top') {
      const a = cam.project([0, 0, 0]);
      const b = cam.project([0, 0, DR]);
      return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    }
    const z = (snapDepth / 100) * DR;
    const a = cam.project([0, 0, z]);
    const b = cam.project([0, HR, z]);
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  }, [snapDepth, cam, viewMode, HR]);

  /** Keyboard: arrow keys move the focused sound (Shift for bigger steps). */
  const handleBubbleKey = (e: React.KeyboardEvent, b: SoundBubble) => {
    if (viewMode === '3d') {
      orbitKey(e);
      return;
    }
    if (!canEdit) return;
    const step = e.shiftKey ? 8 : 2;
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
    const dv = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
    if (!dx && !dv) return;
    e.preventDefault();
    e.stopPropagation();
    const x = clampPan(b.x + dx);
    if (viewMode === 'top') {
      // Bird's-eye: up moves the sound toward the back wall (further away, quieter).
      const depth = Math.max(0, Math.min(100, depthOf(b) + dv));
      onUpdateBubble({ ...b, x, z: depth, volume: 100 - depth });
    } else {
      onUpdateBubble({ ...b, x, y: Math.max(0, Math.min(100, b.y + dv)) });
    }
  };
  const describe = (b: SoundBubble) => {
    const pan = Math.abs(b.x) < 1 ? 'center' : `${Math.abs(Math.round(b.x))} ${b.x < 0 ? 'left' : 'right'}`;
    const band = bandOfY(b.y).name.replace('/Bass', '');
    return `${b.name}: panned ${pan}, ${band} (about ${formatHz(hzOfY(b.y))}), ${Math.round(depthOf(b))}% back`;
  };

  const singleSelected =
    canEdit && viewMode === 'front' && currentSelectedIds.length === 1 ? drawn.find((d) => d.b.id === currentSelectedIds[0]) : undefined;

  const marqueeBox =
    marquee && containerRef.current && Math.hypot(marquee.currentX - marquee.startX, marquee.currentY - marquee.startY) > 5
      ? (() => {
          const rect = containerRef.current!.getBoundingClientRect();
          return {
            left: Math.min(marquee.startX, marquee.currentX) - rect.left,
            top: Math.min(marquee.startY, marquee.currentY) - rect.top,
            width: Math.abs(marquee.currentX - marquee.startX),
            height: Math.abs(marquee.currentY - marquee.startY),
          };
        })()
      : null;

  return (
    <div
      ref={containerRef}
      id="mix-diagram-stage"
      onPointerDown={handleStagePointerDown}
      onDragOver={(e) => {
        e.preventDefault();
        lastDragPos.current = { clientX: e.clientX, clientY: e.clientY };
      }}
      onDrop={handleStageDrop}
      className="relative w-full h-full overflow-hidden select-none"
      style={{ background: '#fff', cursor: viewMode === '3d' ? 'grab' : undefined, touchAction: viewMode === '3d' ? 'none' : undefined }}
      tabIndex={viewMode === '3d' ? 0 : undefined}
      aria-label={viewMode === '3d' ? '3D view of the mix. Arrow keys turn the room; Shift for bigger steps.' : undefined}
      onKeyDown={viewMode === '3d' ? (e) => { if (e.target === e.currentTarget) orbitKey(e); } : undefined}
    >
      <StickerRoom cam={cam} view={viewMode} HR={HR} uid={uid} width={dims.width} height={dims.height} labels={grid.labels} />
      <svg
        width={dims.width}
        height={dims.height}
        className="absolute inset-0"
        style={{ fontFamily: "'Rubik', system-ui, sans-serif" }}
      >
        <defs>
          <StickerDefs uid={uid} />
          {/* A wide, soft edge so the rounded-off part fades out rather than being cut */}
          <filter id={`${uid}-carve-soft`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation={9} />
          </filter>
          {Object.entries(carve).map(([id, lows]) => (
            <mask key={id} id={`${uid}-carve-${id}`} maskUnits="userSpaceOnUse" x={0} y={0} width={dims.width} height={dims.height}>
              <rect x={0} y={0} width={dims.width} height={dims.height} fill="#fff" />
              {lows.map((l) => (
                <ellipse
                  key={l.b.id}
                  cx={l.cx}
                  cy={l.cy}
                  rx={l.rx * 1.04}
                  ry={l.ry * 1.08}
                  transform={`rotate(${l.rot} ${l.cx} ${l.cy})`}
                  fill="#000"
                  filter={`url(#${uid}-carve-soft)`}
                />
              ))}
            </mask>
          ))}
        </defs>

        {snapLine && <line {...snapLine} stroke={BRAND} strokeWidth={2} strokeDasharray="5 4" pointerEvents="none" />}

        {/* Sounds: silent ones first (almost invisible), then playing ones far to near */}
        {paintOrder.map((d) => (
          <StickerSound
            key={d.b.id}
            d={d}
            dimmed={isDimmed(d.b)}
            softDim={softDim}
            selected={currentSelectedIds.includes(d.b.id)}
            uid={uid}
            maskId={carveMaskId(d.b.id)}
          />
        ))}


        {/* Hit areas (same order as drawn: playing sounds, nearest, on top) */}
        {paintOrder.map((d) => (
          <path
            key={`hit-${d.b.id}`}
            id={`bubble-node-${d.b.id}`}
            d={d.vol.path}
            fill="transparent"
            pointerEvents="all"
            style={{ cursor: canEdit ? (dragState ? 'grabbing' : 'grab') : 'pointer' }}
            onPointerDown={(e) => handleBubblePointerDown(e, d.b)}
            onClick={(e) => e.stopPropagation()}
            onPointerEnter={() => setHoverId(d.b.id)}
            onPointerLeave={() => setHoverId((h) => (h === d.b.id ? null : h))}
          />
        ))}


        {/* Answer overlay: dashed outline where each sound sits in the song, with an arrow from the student's sound */}
        {ghosts.length > 0 && (
          <g pointerEvents="none">
            {ghosts.map((g) => {
              // One arrow at a time (the selected sound's), so 13 arrows don't tangle.
              const focus = ghostArrows === 'all' || currentSelectedIds.includes(g.b.id);
              const quiet = ghostArrows !== 'all' && currentSelectedIds.length > 0 && !focus;
              const mine = focus ? drawn.find((d) => d.b.id === g.b.id) : undefined;
              const dx = mine ? g.cx - mine.cx : 0;
              const dy = mine ? g.cy - mine.cy : 0;
              const len = Math.hypot(dx, dy);
              const ux = len ? dx / len : 0;
              const uy = len ? dy / len : 0;
              const ex = g.cx - ux * 12;
              const ey = g.cy - uy * 12;
              return (
                <g key={`ghost-${g.b.id}`}>
                  <path
                    d={g.vol.path}
                    fill={g.b.color}
                    fillOpacity={focus ? 0.18 : 0.08}
                    stroke={INK}
                    strokeOpacity={quiet ? 0.35 : 1}
                    strokeWidth={focus ? 2.8 : 1.8}
                    strokeDasharray="7 5"
                  />
                  {mine && len > 24 && (
                    <>
                      <line x1={mine.cx + ux * 10} y1={mine.cy + uy * 10} x2={ex} y2={ey} stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
                      <path d={`M${ex + ux * 9} ${ey + uy * 9} L${ex - uy * 6} ${ey + ux * 6} L${ex + uy * 6} ${ey - ux * 6}Z`} fill={INK} />
                    </>
                  )}
                </g>
              );
            })}
          </g>
        )}


        {/* Names on top: they dodge each other, and a covered name moves into the visible part of its bubble */}
        <g pointerEvents="none" style={{ fontFamily: "'Rubik', system-ui, sans-serif" }}>
          {paintOrder
            .filter((d) => labelSpots[d.b.id])
            .sort((a, b) => Number(!isDimmed(a.b)) - Number(!isDimmed(b.b)))
            .map((d) => (
              <StickerLabel key={`lbl-${d.b.id}`} name={d.b.name} spot={labelSpots[d.b.id]} softDim={softDim} />
            ))}
        </g>

        {/* Badges: frequency guidance, notes, solo / mute */}
        {drawn.map((d) => {
          const { b } = d;
          const guidance = showGuidance ? getFrequencyAssessment(b) : null;
          const showSM =
            !!(onToggleSolo || onToggleMute) && (hoverId === b.id || currentSelectedIds.includes(b.id) || !!b.solo || !!b.mute);
          const spot = labelSpots[b.id];
          const smY = spot ? spot.y + spot.h / 2 + 3 : d.cy + d.bh + 4;
          return (
            <g key={`badge-${b.id}`} data-stage-control="true">
              {guidance && (
                <g
                  transform={`translate(${(d.vol.cx - d.vol.bw * 0.78).toFixed(1)} ${(d.vol.cy - d.vol.bh * 0.78).toFixed(1)})`}
                  style={{ cursor: 'help' }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectBubble(b.id, false);
                  }}
                >
                  <title>{`${guidance.message} ${guidance.recommendation}`}</title>
                  {/* A small sunflower sticker; the arrow shows which way the sound usually sits */}
                  <rect x={-10} y={-10} width={20} height={20} rx={7} fill="#ffd23f" stroke={INK} strokeWidth={2} />
                  <path
                    d={guidance.title.startsWith('Higher') ? 'M0 5.5 L0 -4 M-3.8 1.8 L0 5.5 L3.8 1.8' : 'M0 -5.5 L0 4 M-3.8 -1.8 L0 -5.5 L3.8 -1.8'}
                    fill="none"
                    stroke={INK}
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              )}
              {b.notes && b.notes.trim() && (hoverId === b.id || currentSelectedIds.includes(b.id)) && (
                <g
                  transform={`translate(${(d.vol.cx + d.vol.bw * 0.78).toFixed(1)} ${(d.vol.cy - d.vol.bh * 0.78).toFixed(1)})`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectBubble(b.id, false);
                  }}
                >
                  <title>{`Track notes: ${b.notes}`}</title>
                  <rect x={-10} y={-10} width={20} height={20} rx={7} fill="#fff" stroke={INK} strokeWidth={2} />
                  <path d="M-4 -3.5 H4 M-4 0 H4 M-4 3.5 H1.5" stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
                </g>
              )}
              {showSM && (
                <g transform={`translate(${d.cx.toFixed(1)} ${smY.toFixed(1)})`}>
                  {onToggleSolo && (
                    <g
                      transform="translate(-19 0)"
                      style={{ cursor: 'pointer' }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onPointerEnter={() => setHoverId(b.id)}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSolo(b.id);
                      }}
                    >
                      <title>{b.solo ? 'Stop soloing' : 'Solo: hear only this sound'}</title>
                      <rect width={17} height={16} rx={5} fill={b.solo ? '#ffd23f' : '#fff'} stroke={INK} strokeWidth={1.6} />
                      <text x={8.5} y={11.5} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={INK}>
                        S
                      </text>
                    </g>
                  )}
                  {onToggleMute && (
                    <g
                      transform="translate(3 0)"
                      style={{ cursor: 'pointer' }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onPointerEnter={() => setHoverId(b.id)}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleMute(b.id);
                      }}
                    >
                      <title>{b.mute ? 'Unmute' : 'Mute this sound'}</title>
                      <rect width={17} height={16} rx={5} fill={b.mute ? INK : '#fff'} stroke={INK} strokeWidth={1.6} />
                      <text x={8.5} y={11.5} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={b.mute ? '#fff' : INK}>
                        M
                      </text>
                    </g>
                  )}
                </g>
              )}
            </g>
          );
        })}

        {/* Resize handles: stereo width (left/right) and frequency span (top/bottom) */}
        {singleSelected &&
          (['left', 'right', 'top', 'bottom'] as const).map((h) => {
            const d = singleSelected;
            let x = h === 'left' ? d.vol.cx - d.vol.bw : h === 'right' ? d.vol.cx + d.vol.bw : d.vol.cx;
            let y = h === 'top' ? d.vol.cy - d.vol.bh : h === 'bottom' ? d.vol.cy + d.vol.bh : d.vol.cy;
            const horiz = h === 'left' || h === 'right';
            // Never sit on the name: on a small bubble, step the handle just outside the label pill.
            const spot = labelSpots[d.b.id];
            if (spot) {
              const gap = 9;
              if (horiz && Math.abs(y - spot.y) < spot.h / 2 + 6) {
                x = h === 'left' ? Math.min(x, spot.x - spot.w / 2 - gap) : Math.max(x, spot.x + spot.w / 2 + gap);
              } else if (!horiz && Math.abs(x - spot.x) < spot.w / 2 + 6) {
                y = h === 'top' ? Math.min(y, spot.y - spot.h / 2 - gap) : Math.max(y, spot.y + spot.h / 2 + gap);
              }
            }
            return (
              <rect
                key={h}
                data-stage-control="true"
                x={x - 6.5}
                y={y - 6.5}
                width={13}
                height={13}
                rx={3}
                fill="#ffffff"
                stroke={INK}
                strokeWidth={2.2}
                style={{ cursor: horiz ? 'ew-resize' : 'ns-resize' }}
                onPointerDown={(e) => handleResizePointerDown(e, d, h)}
              >
                <title>{horiz ? 'Stretch the width (stereo spread)' : 'Stretch the frequency range'}</title>
              </rect>
            );
          })}
      </svg>

      {/* Keyboard access: one button per sound (Tab to it, arrow keys move it) */}
      <div className="sr-only" role="group" aria-label="Sounds on the stage">
        {bubbles.map((b) => (
          <button
            key={b.id}
            type="button"
            aria-pressed={currentSelectedIds.includes(b.id)}
            aria-label={describe(b) + (canEdit ? '. Arrow keys move it; Shift for bigger steps.' : '')}
            onFocus={() => {
              setKeyFocusId(b.id);
              if (!currentSelectedIds.includes(b.id)) onSelectBubble(b.id);
            }}
            onBlur={() => setKeyFocusId((id) => (id === b.id ? null : id))}
            onKeyDown={(e) => handleBubbleKey(e, b)}
            onClick={() => onSelectBubble(b.id)}
          />
        ))}
      </div>
      {keyFocusId && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 pointer-events-none ml-chip" style={{ background: 'var(--sun)', paddingRight: 10, whiteSpace: 'nowrap' }}>
          {canEdit
            ? viewMode === 'top'
              ? '← → pan · ↑ ↓ back / front · Shift: bigger steps · Tab: next sound'
              : '← → pan · ↑ ↓ higher / lower · Shift: bigger steps · Tab: next sound'
            : viewMode === '3d'
              ? 'Arrow keys turn the room · Tab: next sound'
              : 'Tab: next sound · switch to Front or Bird\u2019s-eye to move it'}
        </div>
      )}

      {viewMode === '3d' && !isDefaultOrbit(orbitNow) && (
        <button
          type="button"
          onClick={resetOrbit}
          onPointerDown={(e) => e.stopPropagation()}
          className="ml-btn absolute top-2 right-2"
          style={{ padding: '3px 10px', fontSize: 12.5 }}
          title="Back to the starting angle"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset view
        </button>
      )}

      {/* What this view lets you do */}
      <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 pointer-events-none">
        <div className="px-2.5 py-0.5 rounded-full text-[11.5px] font-medium" style={{ color: '#5d5a6b', background: 'rgba(255,255,255,0.85)' }}>
          {VIEW_HINT[viewMode]}
        </div>
      </div>

      {marqueeBox && (
        <div
          className="absolute pointer-events-none z-50 rounded-md"
          style={{ ...marqueeBox, border: `2px dashed ${BRAND}`, background: 'rgba(18,122,82,0.08)' }}
        >
          <div className="absolute top-1 left-1.5 px-1.5 py-0.5 text-white text-[10px] font-semibold rounded-full" style={{ background: BRAND }}>
            {currentSelectedIds.length} selected
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Only redraw the stage when something it shows has changed. While audio plays, the clock
 * ticks ~20 times a second; the stage only needs to redraw when a sound enters or leaves its
 * timeline region. Callback props are ignored in the comparison: the ones passed in are either
 * stable or read the latest data themselves.
 */
const activeSignature = (bubbles: SoundBubble[], t: number) => bubbles.map((b) => (isActiveAt(b, t) ? '1' : '0')).join('');

export const Stage3D = React.memo(Stage3DInner, (prev, next) => {
  for (const key of Object.keys({ ...prev, ...next }) as (keyof Stage3DProps)[]) {
    if (key === 'currentTime') continue;
    if (typeof prev[key] === 'function' && typeof next[key] === 'function') continue;
    if (prev[key] !== next[key]) return false;
  }
  return activeSignature(prev.bubbles, prev.currentTime) === activeSignature(next.bubbles, next.currentTime);
});
