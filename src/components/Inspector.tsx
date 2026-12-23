import React from 'react';
import { memoIgnoringCallbacks } from '../utils/memo';
import { SoundBubble, ThemeMode, PAN_LIMIT } from '../types';
import { getInstrumentIconComponent } from '../utils/instrumentIcons';
import { ChevronRight, ChevronLeft, Sliders, Trash2, Copy } from 'lucide-react';
import { getFrequencyAssessment, getInstrumentTargetRange } from '../utils/frequencyAssessment';
import { bandOfY, formatHz, hzOfY } from '../stage/roomMath';

interface InspectorProps {
  selectedBubble: SoundBubble | null;
  selectedBubbles?: SoundBubble[];
  onUpdateBubble: (bubble: SoundBubble) => void;
  onUpdateBubbles?: (bubbles: SoundBubble[]) => void;
  onDuplicateBubble: (id: string) => void;
  onDuplicateBubbles?: (ids: string[]) => void;
  onDeleteBubble: (id: string) => void;
  onDeleteBubbles?: (ids: string[]) => void;
  onSelectBubble?: (id: string | null) => void;
  onSelectMultiple?: (ids: string[]) => void;
  isOpen: boolean;
  onToggleOpen: () => void;
  theme?: ThemeMode;
  /** Show frequency warnings and target ranges (off for ear-training, where they'd give answers away). */
  showGuidance?: boolean;
  /** Show the Track Notes box (off in Diagram a Song, where notes aren't used). */
  showNotes?: boolean;
  /**
   * Only the scored controls (pan, frequency, depth), for Diagram a Song. Size and effects
   * still show on the stage but aren't part of the score, so they're left out here.
   */
  scoredOnly?: boolean;
  /** Extra content under the controls (e.g. a "Listen again" nudge). */
  footer?: React.ReactNode;
  /** Shown in place of the "Click a bubble" message when nothing is selected (e.g. Check Mix feedback). */
  idle?: React.ReactNode;
  /** The panel's heading while `idle` shows. */
  idleTitle?: string;
}

// ---------- Words for the numbers ----------
export const panWord = (x: number) => (x === 0 ? 'Center' : x < 0 ? `${-x} L` : `${x} R`);
export const freqWord = (y: number) => `${bandOfY(y).name.replace('Lows/Bass', 'Lows')} · ~${formatHz(hzOfY(y))}`;
export const depthWord = (z: number) => (z <= 20 ? 'Front (loud)' : z <= 60 ? 'Middle' : 'Back (quiet)');
export const widthWord = (w: number) => (w < 60 ? 'Narrow' : w < 120 ? 'Medium' : w < 200 ? 'Wide' : 'Very wide');
export const rangeWord = (h: number) => (h < 50 ? 'Thin' : h < 90 ? 'Medium' : h < 140 ? 'Full' : 'Very full');
export const distWord = (s: number) => (s === 0 ? 'Clean' : s < 35 ? 'Warm' : s < 70 ? 'Gritty' : 'Heavy');
export const verbWord = (r: number) => (r === 0 ? 'Dry' : r < 35 ? 'Small' : r < 70 ? 'Medium' : 'Huge');

/** One labelled slider: [axis badge] Name  description ........ value / slider / end labels */
export function Slider({
  axis,
  name,
  sub,
  value,
  word,
  min,
  max,
  scale,
  onChange,
  onStart,
  children,
  id,
}: {
  axis?: 'X' | 'Y' | 'Z';
  name: string;
  sub: string;
  value: number;
  word: string;
  min: number;
  max: number;
  scale?: string[];
  onChange: (v: number) => void;
  onStart?: () => void;
  children?: React.ReactNode;
  id: string;
}) {
  return (
    <div className="ml-sl">
      <label className="ml-top" htmlFor={id}>
        {axis && <span className="ml-ax">{axis}</span>}
        {name}
        <small>{sub}</small>
        <output>{word}</output>
      </label>
      <input
        id={id}
        type="range"
        className="ml-range"
        min={min}
        max={max}
        value={value}
        onPointerDown={onStart}
        onKeyDown={onStart}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={word}
      />
      {scale && scale.length > 0 && (
        <div className="ml-scale">
          {scale.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
      )}
      {children}
    </div>
  );
}

/** Keeps an action (e.g. Check Mix) pinned to the bottom of the editor while the sliders scroll. */
const StickyFooter: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{ position: 'sticky', bottom: -14, marginTop: 'auto', background: '#fff', padding: '8px 0 14px', borderTop: '2px solid var(--ink)', maxHeight: '48vh', overflowY: 'auto', flex: 'none' }}
  >
    {children}
  </div>
);

const PanelShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    id="inspector-panel"
    className="ml-card w-80 shrink-0 h-full flex flex-col overflow-y-auto overflow-x-hidden"
    style={{ padding: '14px 16px', gap: 8 }}
  >
    {children}
  </div>
);

const InspectorInner: React.FC<InspectorProps> = ({
  selectedBubble,
  selectedBubbles = [],
  onUpdateBubble,
  onUpdateBubbles,
  onDuplicateBubble,
  onDuplicateBubbles,
  onDeleteBubble,
  onDeleteBubbles,
  onSelectMultiple,
  isOpen,
  onToggleOpen,
  showGuidance = true,
  showNotes = true,
  scoredOnly = false,
  footer,
  idle,
  idleTitle,
}) => {
  // Track Notes stay a small "Add a note" link until used, to save room.
  const [notesOpen, setNotesOpen] = React.useState(false);
  React.useEffect(() => setNotesOpen(false), [selectedBubble?.id]);
  const batchStartRef = React.useRef<{ prop: string; startMap: Map<string, number>; startVal: number } | null>(null);

  if (!isOpen) {
    return (
      <button
        id="btn-open-inspector"
        onClick={onToggleOpen}
        title="Open the sound editor"
        className="ml-card shrink-0 h-full w-11 flex flex-col items-center gap-2 pt-3 text-xs font-semibold"
      >
        <ChevronLeft className="w-4 h-4" />
        <Sliders className="w-4 h-4" />
        <span style={{ writingMode: 'vertical-rl' }}>Sound editor</span>
      </button>
    );
  }

  const closeBtn = (
    <button onClick={onToggleOpen} className="ml-icon-btn" title="Hide the editor" aria-label="Hide the editor">
      <ChevronRight className="w-4 h-4" />
    </button>
  );

  // ---------- Several sounds selected: sliders move them all together ----------
  if (selectedBubbles.length > 1) {
    const list = selectedBubbles;
    const count = list.length;
    const avg = (k: keyof SoundBubble) => Math.round(list.reduce((s, b) => s + (Number(b[k]) || 0), 0) / count);
    const push = (updated: SoundBubble[]) => (onUpdateBubbles ? onUpdateBubbles(updated) : updated.forEach(onUpdateBubble));
    const start = (prop: keyof SoundBubble) => {
      batchStartRef.current = { prop, startVal: avg(prop), startMap: new Map(list.map((b) => [b.id, Number(b[prop]) || 0])) };
    };
    // Each sound keeps its offset from the others: the slider moves them all by the same amount.
    const shift = (prop: keyof SoundBubble, v: number, min: number, max: number) => {
      if (!batchStartRef.current || batchStartRef.current.prop !== prop) start(prop);
      const { startVal, startMap } = batchStartRef.current!;
      const d = v - startVal;
      push(
        list.map((b) => {
          const nv = Math.max(min, Math.min(max, Math.round((startMap.get(b.id) ?? (Number(b[prop]) || 0)) + d)));
          return prop === 'z' ? { ...b, z: nv, volume: 100 - nv } : { ...b, [prop]: nv };
        })
      );
    };
    const S = (p: {
      prop: keyof SoundBubble;
      axis?: 'X' | 'Y' | 'Z';
      name: string;
      sub: string;
      min: number;
      max: number;
      word: (v: number) => string;
      scale?: string[];
    }) => {
      const v = avg(p.prop);
      return (
        <Slider
          id={`batch-${String(p.prop)}`}
          axis={p.axis}
          name={p.name}
          sub={p.sub}
          value={v}
          word={p.word(v)}
          min={p.min}
          max={p.max}
          scale={p.scale}
          onStart={() => start(p.prop)}
          onChange={(nv) => shift(p.prop, nv, p.min, p.max)}
        />
      );
    };
    return (
      <PanelShell>
        <div className="flex items-center gap-2">
          <h2 className="ml-display flex-1" style={{ fontSize: 17 }}>
            {count} sounds
          </h2>
          {onDuplicateBubbles && (
            <button onClick={() => onDuplicateBubbles(list.map((b) => b.id))} className="ml-icon-btn" title="Duplicate them" aria-label="Duplicate them">
              <Copy className="w-3.5 h-3.5" />
            </button>
          )}
          {onDeleteBubbles && (
            <button onClick={() => onDeleteBubbles(list.map((b) => b.id))} className="ml-icon-btn danger" title="Delete them" aria-label="Delete them">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          {closeBtn}
        </div>
        <p className="ml-muted" style={{ fontSize: 12.5, marginTop: -4 }}>
          Sliders move them all together and keep their spacing.
        </p>
        <div className="flex flex-wrap gap-1">
          {list.map((b) => (
            <span key={b.id} className="ml-btn" style={{ padding: '1px 4px 1px 8px', fontSize: 11.5 }}>
              <span className="w-2 h-2 rounded-full" style={{ background: b.color }} />
              {b.name}
              {onSelectMultiple && (
                <button
                  onClick={() => onSelectMultiple(list.filter((x) => x.id !== b.id).map((x) => x.id))}
                  aria-label={`Remove ${b.name} from the selection`}
                  className="px-1 ml-muted hover:text-ink"
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
        <div className="ml-grp">
          <h3>
            Where they sit <span className="ml-xyz">X / Y / Z</span>
          </h3>
          {S({ prop: 'x', axis: 'X', name: 'Pan', sub: 'stereo position', min: -PAN_LIMIT, max: PAN_LIMIT, word: panWord, scale: ['L', 'Center', 'R'] })}
          {S({ prop: 'y', axis: 'Y', name: 'Frequency', sub: 'main pitch range', min: 0, max: 100, word: freqWord, scale: ['Low', 'Mid', 'High'] })}
          {S({ prop: 'z', axis: 'Z', name: 'Depth', sub: 'volume & distance', min: 0, max: 100, word: depthWord, scale: ['Front (loud)', 'Mid', 'Back (quiet)'] })}
        </div>
        {!scoredOnly && (
          <>
            <div className="ml-grp">
              <h3>How big they are</h3>
              {S({ prop: 'width', name: 'Width', sub: 'stereo spread', min: 15, max: 300, word: widthWord })}
              {S({ prop: 'height', name: 'Frequency range', sub: 'vertical span', min: 15, max: 200, word: rangeWord })}
            </div>
            <div className="ml-grp">
              <h3>Sound character</h3>
              {S({ prop: 'saturation', name: 'Distortion', sub: 'grit, crunch', min: 0, max: 100, word: distWord })}
              {S({ prop: 'reverb', name: 'Reverb', sub: 'space, echo tail', min: 0, max: 100, word: verbWord })}
            </div>
          </>
        )}
        {footer && <StickyFooter>{footer}</StickyFooter>}
      </PanelShell>
    );
  }

  // ---------- Nothing selected ----------
  if (!selectedBubble) {
    return (
      <PanelShell>
        <div className="flex items-center gap-2">
          <h2 className="ml-display flex-1" style={{ fontSize: 17 }}>
            {(idle && idleTitle) || 'Sound editor'}
          </h2>
          {closeBtn}
        </div>
        {idle ?? (
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 px-2">
          <div className="ml-icon-btn" style={{ width: 44, height: 44, borderRadius: 14 }}>
            <Sliders className="w-5 h-5" />
          </div>
          <p className="font-semibold" style={{ fontSize: 13 }}>
            Click a bubble to edit it
          </p>
          <p className="ml-muted" style={{ fontSize: 12 }}>
            Drag on empty space to select several at once.
          </p>
        </div>
        )}
        {footer && <StickyFooter>{footer}</StickyFooter>}
      </PanelShell>
    );
  }

  // ---------- One sound ----------
  const b = selectedBubble;
  const set = <K extends keyof SoundBubble>(key: K, value: SoundBubble[K]) => onUpdateBubble({ ...b, [key]: value });
  const warning = showGuidance ? getFrequencyAssessment(b) : null;
  const target = showGuidance ? getInstrumentTargetRange(b) : null;
  const inTarget = target ? b.y >= target.min && b.y <= target.max : true;

  return (
    <PanelShell>
      <div className="flex items-center gap-2">
        <span className="shrink-0" aria-hidden>
          {getInstrumentIconComponent(b.category, b.name, 'w-5 h-5')}
        </span>
        <input
          type="text"
          value={b.name}
          aria-label="Sound name"
          onChange={(e) => set('name', e.target.value)}
          className="ml-display flex-1 min-w-0 bg-transparent border-b-2 border-transparent hover:border-hair focus:border-brand focus:outline-none"
          // Long names (e.g. "E Guit (Rhythm)") shrink to fit instead of getting cut off.
          style={{ fontSize: b.name.length > 15 ? 13 : b.name.length > 12 ? 15 : 17 }}
          title={b.name}
        />
        <button onClick={() => onDuplicateBubble(b.id)} className="ml-icon-btn" title="Duplicate (Ctrl+D or Alt-drag)" aria-label="Duplicate">
          <Copy className="w-3.5 h-3.5" />
        </button>
        <button onClick={() => onDeleteBubble(b.id)} className="ml-icon-btn danger" title="Delete (Delete key)" aria-label="Delete">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
        {closeBtn}
      </div>
      {/* On a short screen (a 768px Chromebook) this hint gives its room to the sliders, so Reverb isn't cut off. */}
      <p className="ml-muted hidden roomy:block" style={{ fontSize: 12.5, marginTop: -4 }}>
        Drag the bubble to move it{scoredOnly ? '' : ', or drag its edges to resize'}
      </p>

      <div className="ml-grp">
        <h3>
          Where it sits <span className="ml-xyz">X / Y / Z</span>
        </h3>
        <Slider
          id="sl-pan"
          axis="X"
          name="Pan"
          sub="stereo position"
          value={b.x}
          word={panWord(b.x)}
          min={-PAN_LIMIT}
          max={PAN_LIMIT}
          scale={['L', 'Center', 'R']}
          onChange={(v) => set('x', Math.abs(v) <= 2 ? 0 : v)}
        />
        <Slider
          id="sl-freq"
          axis="Y"
          name="Frequency"
          sub="pitch range"
          value={b.y}
          word={freqWord(b.y)}
          min={0}
          max={100}
          scale={['Low', 'Mid', 'High']}
          onChange={(v) => set('y', v)}
        >
          {target && (
            // Fixed height (room for a two-line note), so the Depth slider below never jumps while dragging.
            <div
              className={`ml-guide ${inTarget ? '' : 'off'}`}
              style={{ display: 'block', height: 55, padding: '4px 8px', overflow: 'hidden' }}
              aria-live="polite"
            >
              <div className="flex justify-between gap-2">
                <span>Guide: {target.categoryLabel}</span>
                <b>{target.formattedRange}</b>
              </div>
              <div style={{ marginTop: 2, lineHeight: 1.3 }}>
                {warning ? (
                  <>
                    <b>{warning.title}.</b> {warning.reason}
                  </>
                ) : (
                  <>✓ In its usual range.</>
                )}
              </div>
            </div>
          )}
        </Slider>
        <Slider
          id="sl-depth"
          axis="Z"
          name="Depth"
          sub="volume & distance"
          value={b.z}
          word={depthWord(b.z)}
          min={0}
          max={100}
          scale={['Front (loud)', 'Mid', 'Back (quiet)']}
          onChange={(v) => onUpdateBubble({ ...b, z: v, volume: 100 - v })}
        />
      </div>

      {!scoredOnly && (
        <>
          <div className="ml-grp">
            <h3>
              How big it is <small>or drag the bubble's edges</small>
            </h3>
            <Slider
              id="sl-width"
              name="Width"
              sub="stereo spread"
              value={b.width}
              word={widthWord(b.width)}
              min={15}
              max={300}
              scale={['Narrow', 'Wide']}
              onChange={(v) => set('width', v)}
            />
            <Slider
              id="sl-range"
              name="Frequency range"
              sub="vertical span"
              value={b.height}
              word={rangeWord(b.height)}
              min={15}
              max={200}
              scale={['Thin', 'Full range']}
              onChange={(v) => set('height', v)}
            />
          </div>
          <div className="ml-grp">
            <h3>
              Sound character <small>shows on the bubble</small>
            </h3>
            <Slider
              id="sl-dist"
              name="Distortion"
              sub="grit, crunch"
              value={b.saturation}
              word={distWord(b.saturation)}
              min={0}
              max={100}
              onChange={(v) => set('saturation', v)}
            />
            <Slider
              id="sl-verb"
              name="Reverb"
              sub="space, echo tail"
              value={b.reverb}
              word={verbWord(b.reverb)}
              min={0}
              max={100}
              onChange={(v) => set('reverb', v)}
            />
          </div>
        </>
      )}

      {showNotes &&
        (!notesOpen && !b.notes ? (
          <button onClick={() => setNotesOpen(true)} className="ml-link self-start font-semibold" style={{ fontSize: 12.5, color: 'var(--ink)' }}>
            + Add a note
          </button>
        ) : (
          <div className="ml-grp">
            <h3>
              Note <small>what you hear, or why it sits here</small>
            </h3>
            <textarea
              autoFocus={notesOpen && !b.notes}
              // The note opens at the bottom of the editor: bring it into view.
              onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
              value={b.notes}
              onChange={(e) => set('notes', e.target.value)}
              rows={3}
              placeholder="e.g. Doubled guitar, one hard left and one hard right"
              className="ml-input w-full resize-y"
              style={{ fontSize: 12.5 }}
            />
          </div>
        ))}

      {footer && <StickyFooter>{footer}</StickyFooter>}
    </PanelShell>
  );
};

export const Inspector = memoIgnoringCallbacks(InspectorInner);
