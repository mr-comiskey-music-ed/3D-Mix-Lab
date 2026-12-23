import React, { useEffect, useMemo, useState } from 'react';
import { DiagramSong, SoundBubble, ViewMode, ThemeMode, PAN_LIMIT } from '../types';
import { DIAGRAM_SONGS } from '../data/diagramSongs';
import { Stage3D } from './Stage3D';
import { Slider, panWord, freqWord, depthWord } from './Inspector';
import { Timeline } from './Timeline';
import { audioEngine, YouTubeStatus } from '../utils/audioEngine';
import { loadJSON, saveJSON } from '../utils/storage';
import { matchPlaced, isMoved, startingDiagram, broadFeedback, answerForOverlay, finalScore, KEEP_WORKING_LINE, SongResult } from '../utils/songMatch';
import {
  ChevronLeft,
  ChevronRight,
  Headphones,
  Eye,
  EyeOff,
  RotateCcw,
  Music2,
  Youtube,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Clock,
} from 'lucide-react';

interface DiagramSongViewProps {
  viewMode: ViewMode;
  theme: ThemeMode;
  currentTime: number;
  /** First-reveal results per song (owned by App so they go into the submission code). */
  results: Record<string, SongResult>;
  /** Finalize: lock in the score (with the first "Submit" check's score, if there was one). */
  onReveal: (songId: string, match: number, placements: SongResult['placements'], firstCheck?: number) => void;
  /** YouTube video loaded in the player right now. */
  loadedYouTubeId: string | null;
  /** Whether the YouTube song in the player is loading, ready, or failed to load. */
  youtubeStatus?: YouTubeStatus | null;
  /** Length of the loaded song, for the (view-only) arrangement timeline. */
  songDuration: number;
  /** Song ids an assignment link asked for (null = no link): it opens on the first, the rest are faded. */
  assigned?: string[] | null;
}

const WORK_KEY = 'songWork:v1';
/** The "Submit" check per song: score and tips, and whether the student chose to keep working. */
/** How close one sound got, in words. */
const closeness = (pct: number) => (pct >= 90 ? 'Spot on' : pct >= 65 ? 'Close' : pct >= 35 ? 'Getting there' : 'Far off');

const TIMELINE_TIP_KEY = 'diagramTimelineTip:v1';
const CHECKS_KEY = 'songChecks:v1';
interface SongCheck {
  score: number;
  tips: string[];
  keepWorking?: boolean;
  /** The diagram's own score when finalized (before the keep-working limit). */
  finalRaw?: number;
}

/** The student's diagram for a song, kept in step with the answer key's instruments. */
function workFor(song: DiagramSong, saved: SoundBubble[] | undefined): SoundBubble[] {
  const start = startingDiagram(song.bubbles);
  if (!saved) return start;
  const byId = new Map(saved.map((b) => [b.id, b]));
  // Colors and the (view-only) arrangement always come from the answer key, so saved work follows its updates.
  return start.map((b) => {
    const s = byId.get(b.id);
    return s ? { ...s, color: b.color, regions: b.regions } : b;
  });
}

/**
 * "Diagram a Song": the teacher picks songs (YouTube videos) and builds an answer-key
 * diagram for each. Students listen and place each instrument where they hear it —
 * left/right, low/high, front/back. Revealing overlays the answer key and scores how close
 * each placement is. "Check my diagram" gives a score and two broad tips; students can keep working once,
 * then "Final submission" locks the score and shows the full breakdown and the answer.
 */
export const DiagramSongView: React.FC<DiagramSongViewProps> = ({
  viewMode,
  theme,
  currentTime,
  results,
  onReveal,
  loadedYouTubeId,
  youtubeStatus = null,
  songDuration,
  assigned = null,
}) => {
  // Teacher-chosen songs and their answer keys (src/data/diagramSongs.json).
  const songs = DIAGRAM_SONGS;

  const [songIdx, setSongIdx] = useState(() => {
    const first = assigned?.length ? DIAGRAM_SONGS.findIndex((s) => assigned.includes(s.id)) : -1;
    return first >= 0 ? first : 0;
  });
  const song: DiagramSong | undefined = songs[Math.min(songIdx, songs.length - 1)];
  const hasKey = !!song && song.bubbles.length > 0;

  // Each song's diagram in progress, kept in this browser.
  const [work, setWork] = useState<Record<string, SoundBubble[]>>(() => loadJSON(WORK_KEY, {}));
  useEffect(() => {
    const t = setTimeout(() => saveJSON(WORK_KEY, work), 400);
    return () => clearTimeout(t);
  }, [work]);

  const mine: SoundBubble[] = useMemo(() => (song ? workFor(song, work[song.id]) : []), [work, song]);
  const setMine = (fn: (prev: SoundBubble[]) => SoundBubble[]) => {
    if (!song) return;
    setWork((prev) => ({ ...prev, [song.id]: fn(workFor(song, prev[song.id])) }));
  };

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [timelineOpen, setTimelineOpen] = useState(false);
  // First visit only: point at the Timeline, since songs start with most sounds faded (not playing yet).
  const [timelineTipSeen, setTimelineTipSeen] = useState(() => loadJSON(TIMELINE_TIP_KEY, false));
  // The Timeline reminder waits until the song has played: before that, fading means nothing yet.
  const [hasPlayed, setHasPlayed] = useState(false);
  useEffect(() => audioEngine.subscribe((_t, playing) => playing && setHasPlayed(true)), []);
  const dismissTimelineTip = () => {
    setTimelineTipSeen(true);
    saveJSON(TIMELINE_TIP_KEY, true);
  };
  const [confirmReveal, setConfirmReveal] = useState(false);
  const [checks, setChecks] = useState<Record<string, SongCheck>>(() => loadJSON(CHECKS_KEY, {}));
  useEffect(() => saveJSON(CHECKS_KEY, checks), [checks]);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showAnswer, setShowAnswer] = useState(true);
  // Show only the song's real diagram (no student sounds or "move here" lines), to compare cleanly.
  const [answerOnly, setAnswerOnly] = useState(false);
  // Mine + answer: walk through the answers one sound at a time (default), tick the ones to see, or show all.
  const [answerMode, setAnswerMode] = useState<'one' | 'pick' | 'all'>('one');
  const [oneIdx, setOneIdx] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    setOneIdx(0);
    setPicked([]);
  }, [song?.id]);

  // The song plays in the player as soon as it's picked.
  useEffect(() => {
    if (song?.youtubeId && audioEngine.getSourceInfo().youtubeId !== song.youtubeId) {
      audioEngine.loadYouTubeVideo(song.youtubeId);
    }
  }, [song?.id, song?.youtubeId]);

  const result = song ? results[song.id] : undefined;
  const check = song ? checks[song.id] : undefined;
  const revealed = !!result;
  const answerView = revealed && showAnswer && answerOnly;
  const live = useMemo(() => (song ? matchPlaced(mine, song.bubbles) : { overall: 0, instruments: [] }), [mine, song]);
  const selected = mine.find((b) => b.id === selectedId) || null;
  // Submit guard: how many instruments the student has moved from where they start.
  const placed = useMemo(() => {
    if (!song) return 0;
    const start = new Map(startingDiagram(song.bubbles).map((b) => [b.id, b]));
    return mine.filter((b) => isMoved(b, start.get(b.id))).length;
  }, [mine, song]);
  const needPlaced = Math.ceil(mine.length / 2);
  const canSubmit = placed >= needPlaced;
  const overlay = useMemo(() => (song ? answerForOverlay(mine, song.bubbles) : []), [mine, song]);
  // The final list, furthest-off first; "one at a time" walks through it in this order.
  const ranked = useMemo(() => [...live.instruments].sort((a, b) => a.overall - b.overall), [live]);
  const oneId = ranked[Math.min(oneIdx, Math.max(0, ranked.length - 1))]?.id ?? null;
  const shownIds =
    answerOnly || answerMode === 'all' ? null : answerMode === 'one' ? (oneId ? [oneId] : []) : picked;
  const shownOverlay = shownIds ? overlay.filter((g) => shownIds.includes(g.id)) : overlay;
  const focusOne = (id: string) => {
    const i = ranked.findIndex((m) => m.id === id);
    if (i >= 0) setOneIdx(i);
    setSelectedId(id);
  };
  const stepOne = (d: number) => {
    if (!ranked.length) return;
    const i = (oneIdx + d + ranked.length) % ranked.length;
    setOneIdx(i);
    setSelectedId(ranked[i].id);
  };

  const light = theme === 'light';
  const label = (s: DiagramSong) => s.title.trim() || 'Untitled song';

  const pickSong = (i: number) => {
    setSongIdx(i);
    setSelectedId(null);
    setConfirmReveal(false);
    setConfirmReset(false);
  };

  const updateOne = (u: SoundBubble) => setMine((prev) => prev.map((b) => (b.id === u.id ? u : b)));
  const updateMany = (list: SoundBubble[]) => {
    const m = new Map(list.map((b) => [b.id, b]));
    setMine((prev) => prev.map((b) => m.get(b.id) || b));
  };

  // Step 1 "Submit": a score and two broad tips. No answer, no per-instrument breakdown.
  const doCheck = () => {
    if (!song) return;
    const m = matchPlaced(mine, song.bubbles);
    setChecks((prev) => ({ ...prev, [song.id]: { score: m.overall, tips: broadFeedback(m, song.bubbles) } }));
    // Show the score and tips, not a sound's sliders.
    setSelectedId(null);
  };

  // Step 2 "Finalize": locks the score and shows the full breakdown and the answer.
  const doReveal = () => {
    if (!song) return;
    const m = matchPlaced(mine, song.bubbles);
    const first = checks[song.id]?.score;
    setChecks((prev) => ({ ...prev, [song.id]: { score: first ?? m.overall, tips: [], ...prev[song.id], finalRaw: m.overall } }));
    onReveal(
      song.id,
      finalScore(m.overall, first),
      mine.map((b) => [b.id, b.x, b.y, b.volume]),
      checks[song.id]?.score
    );
    setConfirmReveal(false);
    setShowAnswer(true);
  };

  const doReset = () => {
    if (!song) return;
    setWork((prev) => ({ ...prev, [song.id]: startingDiagram(song.bubbles) }));
    setConfirmReset(false);
    setSelectedId(null);
    setShowAnswer(false);
  };

  if (!song) {
    return (
      <div className="w-full h-full flex items-center justify-center p-6">
        <div className={`max-w-sm w-full space-y-4 text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
          <p className="text-sm text-center">No songs to diagram yet. Your teacher will add them here.</p>
        </div>
      </div>
    );
  }

  const hint = (m: { hints: string[] }) => {
    if (!m.hints.length) return null;
    const h = m.hints.map((x) => x.replace(' in the song', ''));
    const txt = h.length > 1 ? `${h.slice(0, -1).join(', ')} and ${h[h.length - 1]}` : h[0];
    return `It ${txt}.`;
  };
  const sel = selected;

  return (
    <div id="diagram-song-view" className="w-full h-full flex gap-2.5 px-3 pb-2.5 overflow-hidden">
      {/* Left: song picker, stage, arrangement */}
      <div className="flex-1 min-w-0 flex flex-col gap-2.5 overflow-hidden">
        <div className="flex items-center gap-1.5 shrink-0 overflow-x-auto no-scrollbar" role="group" aria-label="Songs to diagram">
          {songs.map((t, i) => {
            const r = results[t.id];
            const c = checks[t.id];
            const pct = r ? r.match : c ? c.score : null;
            return (
              <button
                key={t.id}
                onClick={() => pickSong(i)}
                className={`ml-pill ${t.id === song.id ? 'on' : ''} ${assigned && !assigned.includes(t.id) ? 'ml-unassigned' : ''}`}
                aria-pressed={t.id === song.id}
                title={assigned && !assigned.includes(t.id) ? 'Not part of this assignment' : undefined}
              >
                ♫ {label(t)}
                {pct !== null && <em>{pct}%</em>}
              </button>
            );
          })}
        </div>

        <div className="ml-card flex-1 min-h-0 relative overflow-hidden">
          {answerView ? (
            // The song's real diagram on its own (view only)
            <Stage3D
              key="answer-only"
              bubbles={song?.bubbles || []}
              selectedId={null}
              onSelectBubble={() => {}}
              onUpdateBubble={() => {}}
              onUpdateBubbles={() => {}}
              onDuplicateBubble={() => {}}
              onDeleteBubble={() => {}}
              viewMode={viewMode}
              theme={theme}
              currentTime={currentTime}
              showGuidance={false}
            />
          ) : (
            <Stage3D
              key="mine"
              bubbles={mine}
              // One at a time: the sound being looked at is highlighted (selected sounds always show fully).
              selectedId={revealed && showAnswer && !answerOnly && answerMode === 'one' ? oneId : selectedId}
              onSelectBubble={(id) => (revealed && answerMode === 'one' && id ? focusOne(id) : setSelectedId(id))}
              onUpdateBubble={updateOne}
              onUpdateBubbles={updateMany}
              onDuplicateBubble={() => {}}
              onDeleteBubble={() => {}}
              viewMode={viewMode}
              theme={theme}
              currentTime={currentTime}
              ghostBubbles={revealed && showAnswer ? shownOverlay : undefined}
              ghostArrows={revealed && answerMode !== 'all' ? 'all' : 'selected'}
              showGuidance={false}
            />
          )}
          {answerView && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 ml-pill on pointer-events-none">The song's real diagram</div>
          )}
        </div>

        {/* The song's arrangement (set by your teacher, view only) */}
        <div className="relative shrink-0">
        {!timelineTipSeen && !timelineOpen && hasPlayed && !revealed && (
          <div
            role="note"
            className="ml-timeline-tip absolute right-3 bottom-full mb-2.5 z-30 flex items-start gap-2.5"
          >
            <Clock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p style={{ fontSize: 12.5, lineHeight: 1.4 }}>
              <b>Faded sounds aren't playing right now.</b> Open the Timeline to see when each instrument comes in and drops out.
            </p>
            <button type="button" className="ml-btn shrink-0" style={{ padding: '1px 10px', fontSize: 12 }} onClick={dismissTimelineTip}>
              Got it
            </button>
          </div>
        )}
        <div className="ml-card-wrap">
          <Timeline
            bubbles={answerView ? song?.bubbles || [] : mine}
            selectedId={answerView ? null : selectedId}
            onSelectBubble={(id) => !answerView && setSelectedId(id)}
            onUpdateBubble={() => {}}
            currentTime={currentTime}
            songDuration={songDuration}
            onSeek={(t) => audioEngine.seek(t)}
            isOpen={timelineOpen}
            onToggleOpen={() => {
              setTimelineOpen((v) => !v);
              if (!timelineTipSeen) dismissTimelineTip();
            }}
            theme={theme}
            readOnly
          />
        </div>
        </div>
      </div>

      {/* Right: the song, how to place things, the selected sound, then Submit */}
      <aside className="ml-card w-80 shrink-0 h-full flex flex-col overflow-y-auto" style={{ padding: '14px 16px', gap: 9 }}>
        <div>
          <h2 className="ml-display" style={{ fontSize: 19 }}>
            {label(song)}
          </h2>
          {song.artist.trim() && <p className="ml-muted" style={{ fontSize: 12.5 }}>{song.artist}</p>}
        </div>
        {song.youtubeId &&
          (song.youtubeId === loadedYouTubeId ? (
            youtubeStatus === 'error' ? (
              <div className="grid gap-1.5" role="alert" style={{ fontSize: 12.5 }}>
                <span className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--danger)' }}>
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> YouTube didn't load this song
                </span>
                <span className="ml-muted">
                  It may be blocked at school. Ask your teacher for the audio file, then load it with <b>Use an MP3</b> at the bottom.
                </span>
                <button onClick={() => audioEngine.loadYouTubeVideo(song.youtubeId)} className="ml-btn self-start">
                  <Youtube className="w-3.5 h-3.5" /> Try YouTube again
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 ml-muted" style={{ fontSize: 12 }}>
                <span className="ml-btn" style={{ padding: '2px 10px', fontSize: 12 }}>
                  {youtubeStatus === 'loading' ? (
                    <><Loader2 className="w-3 h-3 animate-spin motion-reduce:animate-none" /> Loading the song…</>
                  ) : (
                    <><span className="w-2 h-2 rounded-full" style={{ background: 'var(--brand)' }} /> Song loaded</>
                  )}
                </span>
                from YouTube
              </div>
            )
          ) : (
            <button onClick={() => audioEngine.loadYouTubeVideo(song.youtubeId)} className="ml-btn self-start">
              <Youtube className="w-3.5 h-3.5" /> Load the song
            </button>
          ))}

        {!hasKey ? (
          <p className="ml-muted" style={{ fontSize: 12.5 }}>
            Your teacher is still setting up this song's instruments. Listen to it for now and check back soon.
          </p>
        ) : (
          <>
            {/* After the check, this space goes to the score, tips and Final submission. */}
            {!revealed && !check && (
              <div className="ml-grp">
                <h3 style={{ textWrap: 'balance' }}>Place each instrument where you hear it</h3>
                <div className="grid gap-1.5" style={{ fontSize: 12.5 }}>
                  <div className="flex items-center gap-2"><span className="ml-ax">X</span><span><b>Left / right:</b> where it's panned</span></div>
                  <div className="flex items-center gap-2"><span className="ml-ax">Y</span><span><b>Low / high:</b> its main frequency range</span></div>
                  <div className="flex items-center gap-2"><span className="ml-ax">Z</span><span><b>Front / back:</b> how loud and close it feels</span></div>
                </div>
              </div>
            )}

            {!revealed && (
              sel ? (
                <div className="ml-grp">
                  <h3>
                    <span className="flex items-center gap-1.5 normal-case tracking-normal" style={{ fontSize: 12.5 }}>
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: sel.color, border: '1.5px solid var(--ink)' }} />
                      {sel.name}
                    </span>
                    <span className="ml-xyz">X / Y / Z</span>
                  </h3>
                  <Slider id="ds-pan" axis="X" name="Pan" sub="stereo position" value={sel.x} word={panWord(sel.x)} min={-PAN_LIMIT} max={PAN_LIMIT} scale={['L', 'Center', 'R']} onChange={(v) => updateOne({ ...sel, x: Math.abs(v) <= 2 ? 0 : v })} />
                  <Slider id="ds-freq" axis="Y" name="Frequency" sub="main pitch range" value={sel.y} word={freqWord(sel.y)} min={0} max={100} scale={['Low', 'Mid', 'High']} onChange={(v) => updateOne({ ...sel, y: v })} />
                  <Slider id="ds-depth" axis="Z" name="Depth" sub="volume & distance" value={sel.z} word={depthWord(sel.z)} min={0} max={100} scale={['Front (loud)', 'Mid', 'Back (quiet)']} onChange={(v) => updateOne({ ...sel, z: v, volume: 100 - v })} />
                  <p className="ml-muted" style={{ fontSize: 12 }}>Width and effects are up to you. They aren't scored.</p>
                </div>
              ) : (
                <div className="ml-grp">
                  <p className="ml-muted" style={{ fontSize: 12.5 }}>
                    Click a bubble to place it, or drag it on the stage. Use Bird's-Eye to set how far back it sits.
                  </p>
                </div>
              )
            )}

            {/* Step 1: Submit for a score and two tips */}
            {!revealed && !check && (
              <div className="mt-auto grid gap-1.5">
                <div className="flex items-center justify-between font-semibold" style={{ fontSize: 12.5 }}>
                  <span>Placed</span>
                  <span>{placed} of {mine.length} instruments</span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--hair)' }} aria-hidden="true">
                  <div className="h-full" style={{ width: `${mine.length ? (100 * placed) / mine.length : 0}%`, background: 'var(--brand)' }} />
                </div>
                <button onClick={doCheck} className="ml-primary disabled:opacity-50 disabled:cursor-not-allowed" disabled={!canSubmit}>
                  Check my diagram
                </button>
                <p className="ml-muted text-center" style={{ fontSize: 12 }}>
                  {canSubmit
                    ? "You get one check: a score and two tips. Then keep working and make your final submission."
                    : `Listen and move at least ${needPlaced - placed} more ${needPlaced - placed === 1 ? 'instrument' : 'instruments'} to where you hear ${needPlaced - placed === 1 ? 'it' : 'them'}, then check.`}
                </p>
              </div>
            )}

            {/* After Submit: score + broad tips, then keep working or finalize */}
            {!revealed && check && (
              <>
                <div className="ml-nudge flex items-baseline justify-between" style={{ padding: '8px 12px' }} role="status">
                  <span className="font-semibold" style={{ fontSize: 12.5 }}>Score at your check</span>
                  <b className="ml-display" style={{ fontSize: 28 }}>{check.score}%</b>
                </div>
                {check.tips.length > 0 ? (
                  <ul className="grid gap-1.5" style={{ fontSize: 12.5 }}>
                    {check.tips.map((t, i) => (
                      <li key={i} className="flex gap-1.5"><b>→</b><span>{t}</span></li>
                    ))}
                  </ul>
                ) : (
                  <p style={{ fontSize: 12.5 }}>Everything is close. Nice listening!</p>
                )}
                <p className="ml-muted" style={{ fontSize: 12 }}>These are hints, not answers. Listen again, then move things.</p>
                <p style={{ fontSize: 12.5 }}>{KEEP_WORKING_LINE}</p>
                <div className="mt-auto grid gap-2">
                  {!confirmReveal ? (
                    <button onClick={() => setConfirmReveal(true)} className="ml-primary">
                      Final submission
                    </button>
                  ) : (
                    <div className="ml-nudge grid gap-2">
                      <p>This is your final submission. It locks in your score and shows the answer. Ready?</p>
                      <div className="flex gap-2">
                        <button onClick={doReveal} className="ml-btn flex-1" style={{ background: 'var(--sun)' }}>Yes, submit</button>
                        <button onClick={() => setConfirmReveal(false)} className="ml-btn flex-1">Not yet</button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Finalized: score, the answer, and each instrument */}
            {revealed && (
              <>
                <div className="ml-nudge flex items-center justify-between" style={{ padding: '8px 12px' }}>
                  <span style={{ fontSize: 12.5 }}>
                    <b>Final score</b>
                    {result!.firstCheck !== undefined && result!.firstCheck !== result!.match && (
                      <span className="block ml-muted" style={{ fontSize: 11 }}>At your check: {result!.firstCheck}%</span>
                    )}
                    {live.overall !== (check?.finalRaw ?? result!.match) && (
                      <span className="block ml-muted" style={{ fontSize: 11 }}>Your diagram now: {live.overall}%</span>
                    )}
                  </span>
                  <b className="ml-display" style={{ fontSize: 28 }}>{result!.match}%</b>
                </div>
                <div className="grid grid-cols-2 p-0.5 rounded-full" style={{ border: '2px solid var(--ink)', fontSize: 12, fontWeight: 600 }} role="group" aria-label="What to show">
                  {[
                    { v: 'mine', label: 'Mine + answer' },
                    { v: 'answer', label: 'Answer only' },
                  ].map((o) => {
                    const on = o.v === 'answer' ? showAnswer && answerOnly : showAnswer && !answerOnly;
                    return (
                      <button
                        key={o.v}
                        aria-pressed={on}
                        onClick={() => {
                          setShowAnswer(true);
                          setAnswerOnly(o.v === 'answer');
                        }}
                        className="py-1 rounded-full"
                        style={on ? { background: 'var(--ink)', color: '#fff' } : undefined}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </div>
                {!answerOnly && showAnswer && (
                  <div className="grid grid-cols-3 p-0.5 rounded-full" style={{ border: '2px solid var(--ink)', fontSize: 12, fontWeight: 600 }} role="group" aria-label="Which answers to show">
                    {([
                      ['one', 'One at a time'],
                      ['pick', 'Pick'],
                      ['all', 'All'],
                    ] as const).map(([v, label]) => (
                      <button
                        key={v}
                        aria-pressed={answerMode === v}
                        onClick={() => {
                          setAnswerMode(v);
                          if (v === 'one' && oneId) setSelectedId(oneId);
                        }}
                        className="py-1 rounded-full"
                        style={answerMode === v ? { background: 'var(--sun)', color: 'var(--ink)' } : undefined}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                {!answerOnly && showAnswer && answerMode === 'one' && ranked.length > 0 && (() => {
                  const m = ranked[Math.min(oneIdx, ranked.length - 1)];
                  return (
                    <div className="ml-nudge grid gap-1" style={{ padding: '8px 10px' }} aria-live="polite">
                      <div className="flex items-center gap-2">
                        <button onClick={() => stepOne(-1)} className="ml-icon-btn" aria-label="Previous sound" title="Previous sound">
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="flex-1 text-center" style={{ fontSize: 13 }}>
                          <span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5" style={{ background: m.color, border: '1.5px solid var(--ink)' }} />
                          <b>Your {m.name}</b>
                          <span className="ml-muted whitespace-nowrap"> · {Math.min(oneIdx, ranked.length - 1) + 1}/{ranked.length}</span>
                        </span>
                        <button onClick={() => stepOne(1)} className="ml-icon-btn" aria-label="Next sound" title="Next sound">
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                      <p style={{ fontSize: 12.5 }}>
                        <b>{closeness(m.overall)}.</b> {hint(m) ?? 'Right where it sits.'}
                      </p>
                    </div>
                  );
                })()}
                <div className="flex items-center justify-between">
                  <p className="ml-muted" style={{ fontSize: 12 }}>
                    {answerOnly
                      ? "This is the song's real diagram."
                      : answerMode === 'one'
                        ? 'The dashed outline is where this sound really sits. The arrow shows which way to move it.'
                        : answerMode === 'pick'
                          ? picked.length
                            ? 'Dashed outlines show where the ticked sounds really sit.'
                            : 'Tick sounds below to see where they really sit.'
                          : 'Dashed outlines show where every sound really sits. Click a sound for its arrow.'}
                  </p>
                  <button onClick={() => setShowAnswer((v) => !v)} className="ml-link shrink-0 ml-2" title={showAnswer ? 'Hide the answer' : 'Show the answer'}>
                    {showAnswer ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <ul className="grid" style={{ fontSize: 12 }}>
                  {ranked.map((m) => {
                    const pickable = !answerOnly && showAnswer && answerMode === 'pick';
                    const current = answerMode === 'one' && m.id === oneId && !answerOnly;
                    return (
                      <li
                        key={m.id}
                        className="grid items-start gap-2 py-1"
                        style={{
                          gridTemplateColumns: pickable ? '16px 10px 1fr auto' : '10px 1fr auto',
                          borderTop: '1px solid var(--hair)',
                          background: current ? 'var(--tint)' : undefined,
                        }}
                      >
                        {pickable && (
                          <input
                            type="checkbox"
                            className="mt-0.5 accent-[var(--brand)]"
                            aria-label={`Show where ${m.name} really sits`}
                            checked={picked.includes(m.id)}
                            onChange={(e) => setPicked((p) => (e.target.checked ? [...p, m.id] : p.filter((id) => id !== m.id)))}
                          />
                        )}
                        <span className="w-2.5 h-2.5 rounded-full mt-1" style={{ background: m.color, border: '1.5px solid var(--ink)' }} />
                        <span>
                          <button
                            onClick={() => {
                              if (answerMode === 'one') focusOne(m.id);
                              else if (pickable) {
                                setPicked((p) => (p.includes(m.id) ? p : [...p, m.id]));
                                setSelectedId(m.id);
                              } else setSelectedId(m.id);
                            }}
                            className="font-bold text-left hover:underline"
                          >
                            {m.name}
                          </button>
                          <span className="block ml-muted" style={{ fontSize: 11.5 }}>
                            {hint(m) ?? (
                              <>
                                <CheckCircle2 className="inline w-3 h-3 -mt-0.5" /> Right where it sits.
                              </>
                            )}
                          </span>
                        </span>
                        {/* A word, not a percent: how close this one sound got. */}
                        <b className="text-right" style={{ fontSize: 11.5 }} title={`${m.overall}% match`}>{closeness(m.overall)}</b>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            <div className={revealed ? 'mt-auto' : ''}>
              {!confirmReset ? (
                <button onClick={() => setConfirmReset(true)} className="ml-link flex items-center gap-1.5 mx-auto">
                  <RotateCcw className="w-3 h-3" /> Start this diagram over
                </button>
              ) : (
                <div className="flex items-center justify-center gap-2" style={{ fontSize: 12 }}>
                  <span>Clear your placements?</span>
                  <button onClick={doReset} className="ml-btn" style={{ padding: '2px 10px' }}>Clear</button>
                  <button onClick={() => setConfirmReset(false)} className="ml-btn" style={{ padding: '2px 10px' }}>Keep</button>
                </div>
              )}
              {revealed && <p className="ml-muted text-center mt-1" style={{ fontSize: 11.5 }}>Starting over doesn't change your score.</p>}
            </div>
          </>
        )}
      </aside>
    </div>
  );
};
