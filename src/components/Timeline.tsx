import React, { useRef, useState } from 'react';
import { SoundBubble, TimelineRegion, ThemeMode } from '../types';
import { audioEngine } from '../utils/audioEngine';
import { loadJSON, saveJSON } from '../utils/storage';
import { ChevronUp, ChevronDown, Plus, Trash2, Layers, GripHorizontal } from 'lucide-react';

/**
 * Order of tracks in the timeline: vocals, guitars, keys/synths, bass, horns/strings,
 * then kick, snare, other percussion, and effects last. Ties keep the order they were added.
 */
function trackRank(b: SoundBubble): number {
  switch (b.category) {
    case 'vocals':
      return 0;
    case 'guitars':
      return 1;
    case 'keys':
    case 'keys_synth':
    case 'synths':
      return 2;
    case 'bass':
      return 3;
    case 'orchestral':
      return 4;
    case 'drums':
      return /kick|bass drum|808/i.test(b.name) ? 5 : /snare/i.test(b.name) ? 6 : 7;
    default:
      return 8;
  }
}
export const orderTracks = (list: SoundBubble[]) =>
  list
    .map((b, i) => ({ b, i, r: trackRank(b) }))
    .sort((x, y) => x.r - y.r || x.i - y.i)
    .map((x) => x.b);

const HEIGHT_KEY = 'timelineHeight:v1';
const MIN_HEIGHT = 120;
/** How close (in pixels) an edge has to be to another edge to snap to it. */
const SNAP_PX = 8;
/** Shortest block allowed, in seconds. */
const MIN_LEN = 1;

interface TimelineProps {
  bubbles: SoundBubble[];
  selectedId: string | null;
  selectedRegion?: { bubbleId: string; regionId: string } | null;
  onSelectBubble: (id: string | null) => void;
  onSelectRegion?: (target: { bubbleId: string; regionId: string } | null) => void;
  onRequestDeleteRegion?: (bubble: SoundBubble, region: TimelineRegion) => void;
  /** Delete several selected blocks at once (Delete key, or a block's trash button while several are selected). */
  onRequestDeleteRegions?: (regions: { bubbleId: string; regionId: string }[]) => void;
  /** Told whenever the set of selected blocks changes. */
  onPickedChange?: (regions: { bubbleId: string; regionId: string }[]) => void;
  onUpdateBubble: (updated: SoundBubble) => void;
  /** Update several tracks at once (moving or trimming a group of blocks). */
  onUpdateBubbles?: (updated: SoundBubble[]) => void;
  onAddBubble?: (template: any) => void;
  currentTime: number;
  songDuration: number;
  onSeek: (seconds: number) => void;
  isOpen: boolean;
  onToggleOpen: () => void;
  theme?: ThemeMode;
  /** View only (Diagram a Song): see when parts play and move the playhead, but no editing. */
  readOnly?: boolean;
}

export const Timeline: React.FC<TimelineProps> = ({
  bubbles,
  selectedId,
  selectedRegion,
  onSelectBubble,
  onSelectRegion,
  onRequestDeleteRegion,
  onRequestDeleteRegions,
  onPickedChange,
  onUpdateBubble,
  onUpdateBubbles,
  onAddBubble,
  currentTime,
  songDuration,
  onSeek,
  isOpen,
  onToggleOpen,
  theme = 'dark',
  readOnly = false,
}) => {
  const rulerRef = useRef<HTMLDivElement>(null);
  // Track names and lanes are separate columns; keep their scroll positions locked together.
  const namesRef = useRef<HTMLDivElement>(null);
  const lanesRef = useRef<HTMLDivElement>(null);
  const syncScroll = (from: React.RefObject<HTMLDivElement>, to: React.RefObject<HTMLDivElement>) => {
    if (from.current && to.current && to.current.scrollTop !== from.current.scrollTop) {
      to.current.scrollTop = from.current.scrollTop;
    }
  };
  const [dragRegion, setDragRegion] = useState<{
    bubbleId: string;
    regionId: string;
    startX: number;
    initialStart: number;
    initialEnd: number;
    mode: 'move' | 'resize-left' | 'resize-right';
    /** Times an edge can snap to: other blocks' edges, the playhead, the start and end. */
    targets: number[];
    /** Every block being moved or trimmed (the grabbed one and the rest of the selection). */
    group: { bubbleId: string; regionId: string; start: number; end: number }[];
  } | null>(null);

  // ---- Selecting several blocks: Shift/Ctrl/Cmd+click, or drag a box over empty lanes ----
  const keyOf = (bubbleId: string, regionId: string) => `${bubbleId}|${regionId}`;
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // Keep in step with the one selected block the rest of the app knows about.
  React.useEffect(() => {
    if (!selectedRegion) setPicked((p) => (p.size ? new Set() : p));
    else {
      const k = keyOf(selectedRegion.bubbleId, selectedRegion.regionId);
      setPicked((p) => (p.has(k) ? p : new Set([k])));
    }
  }, [selectedRegion?.bubbleId, selectedRegion?.regionId]);
  React.useEffect(() => {
    onPickedChange?.(
      [...picked].map((k) => {
        const [bubbleId, regionId] = k.split('|');
        return { bubbleId, regionId };
      })
    );
  }, [picked]);
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number; add: boolean; base: Set<string> } | null>(null);
  /** Where the dragged edge snapped (shown as a guide line), if anywhere. */
  const [snapAt, setSnapAt] = useState<number | null>(null);

  const safeDuration = songDuration && songDuration > 0 ? songDuration : 210;
  const tracks = React.useMemo(() => orderTracks(bubbles), [bubbles]);

  /** Keep a block inside the song, at least MIN_LEN long. */
  const clampRegion = (start: number, end: number) => {
    const len = Math.min(Math.max(MIN_LEN, end - start), safeDuration);
    const s0 = Math.max(0, Math.min(safeDuration - len, start));
    return { start: Math.round(s0 * 10) / 10, end: Math.round(Math.min(safeDuration, s0 + len) * 10) / 10 };
  };

  React.useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (!dragRegion || !rulerRef.current) return;
      const rect = rulerRef.current.getBoundingClientRect();
      const secPerPx = safeDuration / rect.width;
      const deltaSec = (e.clientX - dragRegion.startX) * secPerPx;
      const reach = SNAP_PX * secPerPx;
      // The nearest snap target to time t, if one is close enough.
      const near = (t: number) => {
        let best: number | null = null;
        for (const c of dragRegion.targets) {
          if (Math.abs(c - t) <= reach && (best === null || Math.abs(c - t) < Math.abs(best - t))) best = c;
        }
        return best;
      };

      const { initialStart: s0, initialEnd: e0, mode, group } = dragRegion;
      // How far each block in the group may go: everything stays inside the song, at least MIN_LEN long.
      let lo = -Infinity;
      let hi = Infinity;
      for (const g of group) {
        if (mode === 'move') {
          lo = Math.max(lo, -g.start);
          hi = Math.min(hi, safeDuration - g.end);
        } else if (mode === 'resize-left') {
          lo = Math.max(lo, -g.start);
          hi = Math.min(hi, g.end - MIN_LEN - g.start);
        } else {
          lo = Math.max(lo, g.start + MIN_LEN - g.end);
          hi = Math.min(hi, safeDuration - g.end);
        }
      }

      // Snap using the grabbed block's edges.
      let delta = deltaSec;
      let snapped: number | null = null;
      if (mode === 'move') {
        const a = near(s0 + delta);
        const b = near(e0 + delta);
        if (a !== null && (b === null || Math.abs(a - (s0 + delta)) <= Math.abs(b - (e0 + delta)))) {
          delta = a - s0;
          snapped = a;
        } else if (b !== null) {
          delta = b - e0;
          snapped = b;
        }
      } else if (mode === 'resize-left') {
        const a = near(s0 + delta);
        if (a !== null) {
          delta = a - s0;
          snapped = a;
        }
      } else {
        const b = near(e0 + delta);
        if (b !== null) {
          delta = b - e0;
          snapped = b;
        }
      }
      const clamped = Math.max(lo, Math.min(hi, delta));
      if (clamped !== delta) snapped = null;
      delta = clamped;
      setSnapAt(snapped);

      const r10 = (t: number) => Math.round(t * 10) / 10;
      const moved = new Map<string, { start: number; end: number }>();
      for (const g of group) {
        moved.set(keyOf(g.bubbleId, g.regionId), {
          start: r10(mode === 'resize-right' ? g.start : g.start + delta),
          end: r10(mode === 'resize-left' ? g.end : g.end + delta),
        });
      }
      const changed = bubbles
        .filter((b) => group.some((g) => g.bubbleId === b.id))
        .map((b) => ({
          ...b,
          regions: (b.regions || []).map((r) => {
            const m = moved.get(keyOf(b.id, r.id));
            return m ? { ...r, ...m } : r;
          }),
        }));
      if (changed.length > 1 && onUpdateBubbles) onUpdateBubbles(changed);
      else changed.forEach((b) => onUpdateBubble(b));
    };

    const handleUp = () => {
      setDragRegion(null);
      setSnapAt(null);
    };

    if (dragRegion) {
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
    }
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [dragRegion, bubbles, safeDuration, onUpdateBubble, onUpdateBubbles]);

  const formatSeconds = (sec: number) => {
    if (isNaN(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Scrubbing: press anywhere on the ruler (or the playhead's handle) and drag left or right.
  const timeAt = (clientX: number) => {
    const rect = rulerRef.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * safeDuration;
  };
  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!rulerRef.current || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    audioEngine.beginScrub();
    onSeek(timeAt(e.clientX));
  };
  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!rulerRef.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    onSeek(timeAt(e.clientX));
  };
  const handleRulerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    audioEngine.endScrub();
  };

  /** Add a block at the playhead (30 s, or the length of the block being copied). */
  const handleAddRegion = (bubble: SoundBubble, length = 30) => {
    const newId = 'r_' + Date.now().toString(36);
    const newRegion: TimelineRegion = { id: newId, ...clampRegion(currentTime, currentTime + length) };
    const currentRegions = Array.isArray(bubble.regions) ? bubble.regions : [];
    onUpdateBubble({
      ...bubble,
      regions: [...currentRegions, newRegion],
    });
  };

  const handleDeleteRegion = (bubble: SoundBubble, region: TimelineRegion, e: React.MouseEvent) => {
    e.stopPropagation();
    // Part of a bigger selection: delete the whole selection.
    if (onRequestDeleteRegions && picked.size > 1 && picked.has(keyOf(bubble.id, region.id))) {
      onRequestDeleteRegions(
        [...picked].map((k) => {
          const [bubbleId, regionId] = k.split('|');
          return { bubbleId, regionId };
        })
      );
      return;
    }
    if (onRequestDeleteRegion) {
      onRequestDeleteRegion(bubble, region);
    } else {
      const currentRegions = Array.isArray(bubble.regions) ? bubble.regions : [];
      onUpdateBubble({
        ...bubble,
        regions: currentRegions.filter((r) => r.id !== region.id),
      });
    }
  };

  const handlePointerDownRegion = (
    e: React.PointerEvent,
    bubble: SoundBubble,
    region: TimelineRegion,
    mode: 'move' | 'resize-left' | 'resize-right'
  ) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    if (readOnly) {
      onSelectBubble(bubble.id);
      return;
    }
    const k = keyOf(bubble.id, region.id);

    // Shift/Ctrl/Cmd+click: add this block to the selection, or take it out.
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      const next = new Set(picked);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      setPicked(next);
      const first = [...next][0];
      if (next.has(k)) {
        onSelectBubble(bubble.id);
        onSelectRegion?.({ bubbleId: bubble.id, regionId: region.id });
      } else if (first) {
        const [bId, rId] = first.split('|');
        onSelectRegion?.({ bubbleId: bId, regionId: rId });
      } else onSelectRegion?.(null);
      return;
    }

    onSelectBubble(bubble.id);
    // Grabbing a block that's part of a selection moves/trims the whole selection.
    const groupKeys = picked.has(k) && picked.size > 1 ? picked : new Set([k]);
    if (groupKeys.size === 1) setPicked(groupKeys);
    onSelectRegion?.({ bubbleId: bubble.id, regionId: region.id });

    const group: { bubbleId: string; regionId: string; start: number; end: number }[] = [];
    const targets = [0, safeDuration, currentTime];
    bubbles.forEach((b) =>
      (b.regions || []).forEach((r) => {
        if (groupKeys.has(keyOf(b.id, r.id))) group.push({ bubbleId: b.id, regionId: r.id, start: r.start, end: r.end });
        else targets.push(r.start, r.end);
      })
    );
    setDragRegion({
      bubbleId: bubble.id,
      regionId: region.id,
      startX: e.clientX,
      initialStart: region.start,
      initialEnd: region.end,
      mode,
      targets,
      group,
    });
  };

  // Drag a box over empty lanes to select every block it touches (hold Shift to add to the selection).
  const handleLanesPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (readOnly || e.button !== 0) return;
    const add = e.shiftKey || e.metaKey || e.ctrlKey;
    e.currentTarget.setPointerCapture(e.pointerId);
    setBox({ x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, add, base: add ? picked : new Set() });
  };
  const handleLanesPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!box) return;
    const nb = { ...box, x1: e.clientX, y1: e.clientY };
    setBox(nb);
    const L = Math.min(nb.x0, nb.x1);
    const R = Math.max(nb.x0, nb.x1);
    const T = Math.min(nb.y0, nb.y1);
    const B = Math.max(nb.y0, nb.y1);
    if (R - L < 3 && B - T < 3) return;
    const next = new Set(box.base);
    lanesRef.current?.querySelectorAll<HTMLElement>('[data-region]').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.right >= L && r.left <= R && r.bottom >= T && r.top <= B) next.add(el.dataset.region!);
    });
    setPicked(next);
  };
  const handleLanesPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!box) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    const tiny = Math.abs(box.x1 - box.x0) < 3 && Math.abs(box.y1 - box.y0) < 3;
    setBox(null);
    if (tiny) {
      // A plain click on an empty lane clears the selection.
      if (!box.add) {
        setPicked(new Set());
        onSelectRegion?.(null);
      }
      return;
    }
    const first = [...picked][0];
    if (first) {
      const [bId, rId] = first.split('|');
      onSelectBubble(bId);
      onSelectRegion?.({ bubbleId: bId, regionId: rId });
    } else onSelectRegion?.(null);
  };

  // Double-click a block: cut it in two where you clicked.
  const handleCutRegion = (e: React.MouseEvent, bubble: SoundBubble, region: TimelineRegion) => {
    e.stopPropagation();
    if (readOnly) return;
    if (!rulerRef.current) return;
    const t = Math.round(timeAt(e.clientX) * 10) / 10;
    if (t - region.start < 0.5 || region.end - t < 0.5) return;
    const second: TimelineRegion = { id: 'r_' + Date.now().toString(36), start: t, end: region.end };
    onUpdateBubble({
      ...bubble,
      regions: (bubble.regions || []).flatMap((r) => (r.id === region.id ? [{ ...r, end: t }, second] : [r])),
    });
    onSelectRegion?.({ bubbleId: bubble.id, regionId: second.id });
  };

  // ---- Height: drag the header bar up or down; a click (no drag) opens/closes it ----
  const [height, setHeight] = useState<number>(() => Math.max(MIN_HEIGHT, loadJSON(HEIGHT_KEY, 192)));
  React.useEffect(() => saveJSON(HEIGHT_KEY, height), [height]);
  const barDrag = useRef<{ y: number; h: number; moved: boolean } | null>(null);
  const maxHeight = () => Math.max(MIN_HEIGHT, window.innerHeight - 260);
  const barHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      barDrag.current = { y: e.clientY, h: height, moved: false };
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = barDrag.current;
      if (!d) return;
      const dy = d.y - e.clientY;
      if (!d.moved && Math.abs(dy) < 4) return;
      d.moved = true;
      if (!isOpen) onToggleOpen();
      setHeight(Math.max(MIN_HEIGHT, Math.min(maxHeight(), d.h + dy)));
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = barDrag.current;
      barDrag.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      if (d && !d.moved) onToggleOpen();
    },
  };

  const handleDropFromPalette = (e: React.DragEvent) => {
    e.preventDefault();
    try {
      const raw = e.dataTransfer.getData('application/json');
      if (raw && onAddBubble) {
        const item = JSON.parse(raw);
        if (item && item.name) {
          onAddBubble(item);
        }
      }
    } catch (err) {
      console.error('Failed to parse dropped palette item', err);
    }
  };

  if (!isOpen) {
    return (
      <div
        id="arrangement-timeline-drawer"
        {...barHandlers}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDropFromPalette}
        title="Click to open the Arrangement Timeline, or drag it up"
        className="w-full px-3 py-1.5 flex items-center justify-between z-20 select-none cursor-pointer touch-none group bg-white hover:bg-[#d9efe5]"
        style={{ color: 'var(--ink)' }}
      >
        <div className="flex items-center gap-2 pointer-events-none">
          <Layers className="w-4 h-4" />
          <span className="ml-display" style={{ fontSize: 13 }}>Timeline</span>
          {!readOnly && <span className="ml-tl-opt" title="Editing the timeline is optional and doesn't count toward your grade">Optional · not graded</span>}
          <span className="ml-muted text-[11.5px] hidden sm:inline">when each part plays · {bubbles.length} {bubbles.length === 1 ? 'part' : 'parts'}</span>
        </div>
        {/* Mouse and touch open it through the bar; this button is the keyboard way in (Tab, then Enter or Space). */}
        <button
          type="button"
          className="ml-btn pointer-events-none"
          style={{ padding: '1px 10px' }}
          aria-expanded={false}
          aria-label="Open the Timeline"
          onClick={(e) => {
            if (e.detail === 0) onToggleOpen();
          }}
        >
          <span>Open</span>
          <ChevronUp className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const playheadPct = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));

  return (
    <div
      id="arrangement-timeline-drawer"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropFromPalette}
      style={{ height: Math.min(height, maxHeight()) }}
      className="w-full flex flex-col shrink-0 z-20 select-none bg-white ml-tl"
    >
      {/* Drawer Bar Header: click to close, drag up/down to resize */}
      <div
        {...barHandlers}
        title="Click to close · drag up or down to resize"
        className="h-9 px-3 flex items-center justify-between text-xs shrink-0 cursor-ns-resize touch-none bg-white hover:bg-[#d9efe5]"
        style={{ borderBottom: '2px solid var(--ink)' }}
      >
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Layers className="w-4 h-4" />
            <span className="ml-display" style={{ fontSize: 13 }}>Timeline</span>
            {!readOnly && <span className="ml-tl-opt" title="Editing the timeline is optional and doesn't count toward your grade">Optional · not graded</span>}
          </div>
          <span className="ml-muted text-[11px] hidden md:inline truncate">
            {readOnly
              ? 'When each part plays in the song · click or drag the ruler to move the playhead'
              : 'Drag or resize blocks (they snap) · Shift+click or drag a box to select several · Double-click to cut · + adds a block'}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <GripHorizontal className="w-4 h-4" />
          <button
            type="button"
            className="pointer-events-none rounded"
            aria-expanded={true}
            aria-label="Close the Timeline"
            onClick={(e) => {
              if (e.detail === 0) onToggleOpen();
            }}
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Selection box */}
      {box && (Math.abs(box.x1 - box.x0) >= 3 || Math.abs(box.y1 - box.y0) >= 3) && (
        <div
          className="fixed z-50 pointer-events-none border-2 border-dashed border-[#127a52] bg-[#127a52]/10 rounded"
          style={{
            left: Math.min(box.x0, box.x1),
            top: Math.min(box.y0, box.y1),
            width: Math.abs(box.x1 - box.x0),
            height: Math.abs(box.y1 - box.y0),
          }}
        />
      )}

      {/* Main Track Workspace */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Track Names Column */}
        <div className="w-44 shrink-0 overflow-hidden flex flex-col bg-white" style={{ borderRight: '2px solid var(--ink)' }}>
          {/* Header spacer */}
          <div className="h-6 px-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider ml-muted" style={{ borderBottom: '1.5px solid #d9dbe6' }}>
            <span>Track Name</span>
            {!readOnly && <span>Add</span>}
          </div>
          {/* Names scroll together with the lanes (see syncScroll) so every row lines up */}
          <div
            ref={namesRef}
            onScroll={() => syncScroll(namesRef, lanesRef)}
            className="flex-1 overflow-y-auto no-scrollbar"
          >
          {tracks.map((bubble) => (
            <div
              key={bubble.id}
              onClick={() => {
                onSelectBubble(bubble.id);
                onSelectRegion?.(null);
              }}
              className={`h-7 px-2 flex items-center justify-between text-xs cursor-pointer ${
                selectedId === bubble.id ? 'bg-[#d9efe5] font-bold' : 'hover:bg-[#f1f7f4] font-medium'
              }`}
              style={{ borderBottom: '1px solid #e6e8f0' }}
            >
              <div className="flex items-center gap-1.5 truncate">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: bubble.color, border: '1.5px solid var(--ink)' }}
                />
                <span className="truncate text-[11px]">{bubble.name}</span>
              </div>
              {!readOnly && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleAddRegion(bubble);
                }}
                title="Add a block at the playhead"
                className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-[#ffd23f]"
              >
                <Plus className="w-3 h-3" />
              </button>
              )}
            </div>
          ))}
          </div>
        </div>

        {/* Right Timeline Canvas (Ruler + Tracks Lanes) */}
        <div className="flex-1 flex flex-col overflow-hidden relative">
          {/* Playhead and snap guide: one layer over the ruler and every lane, top to bottom */}
          <div className="absolute inset-0 pointer-events-none z-40">
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-[#0f1533]"
              style={{ left: `${playheadPct}%` }}
            >
              <div className="absolute top-0.5 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#ffd23f] border-2 border-[#0f1533]" />
            </div>
            {snapAt !== null && (
              <div
                className="absolute top-0 bottom-0 w-px bg-[#127a52]"
                style={{ left: `${(snapAt / safeDuration) * 100}%` }}
              />
            )}
          </div>

          {/* Time Ruler */}
          <div
            ref={rulerRef}
            onPointerDown={handleRulerPointerDown}
            onPointerMove={handleRulerPointerMove}
            onPointerUp={handleRulerPointerUp}
            onPointerCancel={handleRulerPointerUp}
            title="Click or drag to move the playhead"
            className="h-6 cursor-ew-resize relative flex items-center text-[10px] font-semibold shrink-0 touch-none bg-white ml-muted tabular-nums"
            style={{ borderBottom: '1.5px solid #d9dbe6' }}
          >
            {Array.from({ length: 8 }).map((_, i) => {
              const sec = Math.round((i / 7) * safeDuration);
              return (
                <div
                  key={i}
                  className="absolute -translate-x-1/2 border-l h-3 flex items-end pl-1 border-[#c9ccd9]"
                  style={{ left: `${(i / 7) * 100}%` }}
                >
                  {formatSeconds(sec)}
                </div>
              );
            })}
          </div>

          {/* Tracks Lanes Container */}
          <div
            ref={lanesRef}
            onScroll={() => syncScroll(lanesRef, namesRef)}
            onPointerDown={handleLanesPointerDown}
            onPointerMove={handleLanesPointerMove}
            onPointerUp={handleLanesPointerUp}
            onPointerCancel={handleLanesPointerUp}
            className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar relative touch-none"
          >

            {tracks.map((bubble) => {
              const regions = Array.isArray(bubble.regions) ? bubble.regions : [];
              return (
                <div
                  key={bubble.id}
                  className={`h-7 relative flex items-center border-b border-[#e6e8f0] ${
                    selectedId === bubble.id ? 'bg-[#d9efe5]/60' : ''
                  }`}
                >
                  {/* Horizontal Region Blocks */}
                  {regions.map((region) => {
                    // Never draw past the end of the song (older data can run longer).
                    const s = Math.max(0, Math.min(region.start, safeDuration));
                    const e = Math.max(s, Math.min(region.end, safeDuration));
                    if (e - s <= 0) return null;
                    const leftPct = (s / safeDuration) * 100;
                    const widthPct = ((e - s) / safeDuration) * 100;
                    const isActiveNow = currentTime >= region.start && currentTime <= region.end;
                    const isRegionSelected = picked.has(keyOf(bubble.id, region.id));

                    return (
                      <div
                        key={region.id}
                        data-region={keyOf(bubble.id, region.id)}
                        onPointerDown={(e) => handlePointerDownRegion(e, bubble, region, 'move')}
                        onDoubleClick={(e) => handleCutRegion(e, bubble, region)}
                        title={readOnly ? `${bubble.name}: ${formatSeconds(region.start)}–${formatSeconds(region.end)}` : 'Drag to move · Shift+click to select several · double-click to cut'}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: `color-mix(in srgb, ${bubble.color} 72%, white)`,
                        }}
                        className={`absolute top-1 bottom-1 rounded-full px-2 flex items-center justify-between text-[10.5px] font-bold text-[#0f1533] ${readOnly ? 'cursor-default' : 'cursor-move'} group select-none transition-[box-shadow,opacity] border-[#0f1533] ${
                          isRegionSelected
                            ? 'border-[2.5px] z-20 opacity-100 shadow-[0_2px_0_#0f1533] outline outline-2 outline-[#ffd23f]'
                            : isActiveNow
                            ? 'border-2 opacity-100 z-10'
                            : 'border-[1.5px] opacity-70 hover:opacity-95'
                        }`}
                      >
                        {/* Left Resize Handle */}
                        {!readOnly && (
                        <div
                          onPointerDown={(e) => handlePointerDownRegion(e, bubble, region, 'resize-left')}
                          className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/40 rounded-l"
                        />
                        )}

                        <span className="truncate">
                          {bubble.name}
                        </span>

                        {!readOnly && (
                        <button
                          onClick={(e) => handleDeleteRegion(bubble, region, e)}
                          title="Delete arrangement region"
                          className={`ml-1 p-0.5 rounded-full hover:bg-white/70 transition ${
                            isRegionSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                        )}

                        {/* Right Resize Handle */}
                        {!readOnly && (
                        <div
                          onPointerDown={(e) => handlePointerDownRegion(e, bubble, region, 'resize-right')}
                          className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/40 rounded-r"
                        />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
