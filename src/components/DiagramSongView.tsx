import React, { useEffect, useMemo, useState } from 'react';
import { DiagramSong, MySong, SoundBubble, ViewMode, ThemeMode } from '../types';
import { DIAGRAM_SONGS } from '../data/diagramSongs';
import { Stage3D } from './Stage3D';
import { Inspector } from './Inspector';
import { audioEngine, extractYouTubeId } from '../utils/audioEngine';
import { loadJSON, saveJSON, removeKey, isAuthoringMode } from '../utils/storage';
import { matchSong, startingDiagram, broadFeedback, answerForOverlay, finalScore, SongResult } from '../utils/songMatch';
import { guessSongInfo } from '../utils/songInfo';
import {
  Headphones,
  Eye,
  EyeOff,
  RotateCcw,
  Music2,
  Youtube,
  CheckCircle2,
  Wrench,
  Plus,
  Trash2,
  Save,
  Copy,
} from 'lucide-react';

interface DiagramSongViewProps {
  viewMode: ViewMode;
  theme: ThemeMode;
  currentTime: number;
  /** First-reveal results per song (owned by App so they go into the submission code). */
  results: Record<string, SongResult>;
  /** Finalize: lock in the score (with the first "Submit" check's score, if there was one). */
  onReveal: (songId: string, match: number, placements: SongResult['placements'], firstCheck?: number) => void;
  /** The teacher's own "My 3 Songs" diagrams, offered as answer keys in teacher tools. */
  mySongs: MySong[];
  /** YouTube video loaded in the player right now, and its title/channel once known. */
  loadedYouTubeId: string | null;
  loadedVideoTitle?: string | null;
  loadedVideoAuthor?: string | null;
}

const WORK_KEY = 'songWork:v1';
/** The "Submit" check per song: score and tips, and whether the student chose to keep working. */
const CHECKS_KEY = 'songChecks:v1';
interface SongCheck {
  score: number;
  tips: string[];
  keepWorking?: boolean;
  /** The diagram's own score when finalized (before the keep-working limit). */
  finalRaw?: number;
}
const TEACHER_DRAFT_KEY = 'diagramSongsDraft:v1';

/** The student's diagram for a song, kept in step with the answer key's instruments. */
function workFor(song: DiagramSong, saved: SoundBubble[] | undefined): SoundBubble[] {
  const start = startingDiagram(song.bubbles);
  if (!saved) return start;
  const byId = new Map(saved.map((b) => [b.id, b]));
  return start.map((b) => byId.get(b.id) ?? b);
}

/**
 * "Diagram a Song": the teacher picks songs (YouTube videos) and builds an answer-key
 * diagram for each. Students listen and place each instrument where they hear it —
 * left/right, low/high, front/back. Revealing overlays the answer key and scores how close
 * each placement is. "Submit" gives a score and two broad tips; students can keep working once,
 * then "Finalize" locks the score and shows the full breakdown and the answer.
 */
export const DiagramSongView: React.FC<DiagramSongViewProps> = ({
  viewMode,
  theme,
  currentTime,
  results,
  onReveal,
  mySongs,
  loadedYouTubeId,
  loadedVideoTitle,
  loadedVideoAuthor,
}) => {
  // Teachers can edit the song list; their unsaved edits are kept in this browser.
  const [songs, setSongs] = useState<DiagramSong[]>(() =>
    isAuthoringMode ? loadJSON<DiagramSong[] | null>(TEACHER_DRAFT_KEY, null) ?? DIAGRAM_SONGS : DIAGRAM_SONGS
  );
  const [hasDraft, setHasDraft] = useState(() => isAuthoringMode && loadJSON(TEACHER_DRAFT_KEY, null) !== null);
  const editSongs = (fn: (prev: DiagramSong[]) => DiagramSong[]) => {
    setSongs((prev) => {
      const next = fn(prev);
      saveJSON(TEACHER_DRAFT_KEY, next);
      return next;
    });
    setHasDraft(true);
  };

  const [songIdx, setSongIdx] = useState(0);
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
  const [confirmReveal, setConfirmReveal] = useState(false);
  const [checks, setChecks] = useState<Record<string, SongCheck>>(() => loadJSON(CHECKS_KEY, {}));
  useEffect(() => saveJSON(CHECKS_KEY, checks), [checks]);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showAnswer, setShowAnswer] = useState(true);
  const [teacherMsg, setTeacherMsg] = useState<string | null>(null);

  // The song plays in the player as soon as it's picked.
  useEffect(() => {
    if (song?.youtubeId && audioEngine.getSourceInfo().youtubeId !== song.youtubeId) {
      audioEngine.loadYouTubeVideo(song.youtubeId);
    }
  }, [song?.id, song?.youtubeId]);

  // Teacher tools: a new song's title and artist fill in from the video.
  useEffect(() => {
    if (!isAuthoringMode || !song || !loadedVideoTitle || loadedYouTubeId !== song.youtubeId) return;
    if (song.title.trim() && song.artist.trim()) return;
    const guess = guessSongInfo(loadedVideoTitle, loadedVideoAuthor ?? null);
    editSongs((prev) =>
      prev.map((s) =>
        s.id === song.id ? { ...s, title: s.title.trim() || guess.title, artist: s.artist.trim() || guess.artist } : s
      )
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song?.id, loadedYouTubeId, loadedVideoTitle]);

  const result = song ? results[song.id] : undefined;
  const check = song ? checks[song.id] : undefined;
  const revealed = !!result;
  const live = useMemo(() => (song ? matchSong(mine, song.bubbles) : { overall: 0, instruments: [] }), [mine, song]);
  const selected = mine.find((b) => b.id === selectedId) || null;
  const overlay = useMemo(() => (song ? answerForOverlay(mine, song.bubbles) : []), [mine, song]);

  const light = theme === 'light';
  const panel = light ? 'bg-white border-slate-200 text-slate-700' : 'bg-slate-950/95 border-slate-800 text-slate-300';
  const tone = (p: number) => (p >= 85 ? 'text-emerald-400' : p >= 60 ? 'text-amber-300' : 'text-rose-400');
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
    const m = matchSong(mine, song.bubbles);
    setChecks((prev) => ({ ...prev, [song.id]: { score: m.overall, tips: broadFeedback(m, song.bubbles) } }));
  };
  const keepWorking = () => {
    if (!song) return;
    setChecks((prev) => ({ ...prev, [song.id]: { ...prev[song.id], keepWorking: true } }));
  };

  // Step 2 "Finalize": locks the score and shows the full breakdown and the answer.
  const doReveal = () => {
    if (!song) return;
    const m = matchSong(mine, song.bubbles);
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

  // ---------- Teacher tools ----------
  const editCurrent = (patch: Partial<DiagramSong>) =>
    editSongs((prev) => prev.map((s) => (s.id === song?.id ? { ...s, ...patch } : s)));

  const addSong = () => {
    const id = 'song-' + Date.now().toString(36);
    editSongs((prev) => [...prev, { id, youtubeId: '', title: '', artist: '', bubbles: [] }]);
    pickSong(songs.length);
  };

  const removeSong = () => {
    if (!song) return;
    editSongs((prev) => prev.filter((s) => s.id !== song.id));
    pickSong(Math.max(0, songIdx - 1));
  };

  const useAsKey = (i: number) => {
    const src = mySongs[i];
    if (!src?.bubbles.length) return;
    editCurrent({ bubbles: src.bubbles.map((b) => ({ ...b, solo: undefined, mute: undefined })) });
    setTeacherMsg(`Answer key set from My Song ${i + 1} (${src.bubbles.length} instruments). Save to publish it.`);
  };

  const fileContent = () => JSON.stringify(songs, null, 2) + '\n';
  const saveSongs = async () => {
    const missing = songs.filter((s) => !s.youtubeId);
    if (missing.length) {
      setTeacherMsg('Every song needs a YouTube link before saving.');
      return;
    }
    setTeacherMsg('Saving…');
    try {
      const res = await fetch('/api/save-diagram-songs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ songs }),
      });
      if (!res.ok) throw new Error(`the server said ${res.status}`);
      removeKey(TEACHER_DRAFT_KEY);
      setHasDraft(false);
      setTeacherMsg('Saved to src/data/diagramSongs.json. Commit that file to publish it to students.');
    } catch (err) {
      setTeacherMsg(
        `Couldn't save automatically (${(err as Error).message}). Copy the songs instead and replace src/data/diagramSongs.json with them.`
      );
    }
  };
  const copySongs = async () => {
    try {
      await navigator.clipboard.writeText(fileContent());
      setTeacherMsg('Copied. Paste it over src/data/diagramSongs.json.');
    } catch {
      setTeacherMsg("Couldn't copy to the clipboard.");
    }
  };
  const discardDraft = () => {
    removeKey(TEACHER_DRAFT_KEY);
    setHasDraft(false);
    setSongs(DIAGRAM_SONGS);
    pickSong(0);
    setTeacherMsg('Went back to the published songs.');
  };

  const teacherInput = `w-full h-8 px-2 rounded-md border text-xs outline-none ${
    light ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-slate-100'
  }`;

  const teacherTools = isAuthoringMode && (
    <div className={`rounded-lg border p-3 space-y-2.5 ${light ? 'border-amber-300 bg-amber-50' : 'border-amber-600/50 bg-amber-950/20'}`}>
      <div className="flex items-center gap-1.5 font-bold text-amber-400">
        <Wrench className="w-3.5 h-3.5" /> Teacher tools
        {hasDraft && <span className="ml-auto text-[10px] font-normal text-amber-300">unsaved changes</span>}
      </div>
      {song && (
        <>
          <input
            className={teacherInput}
            placeholder="YouTube link"
            defaultValue={song.youtubeId ? `https://youtu.be/${song.youtubeId}` : ''}
            key={`yt-${song.id}`}
            onBlur={(e) => {
              const id = extractYouTubeId(e.target.value);
              if (id && id !== song.youtubeId) editCurrent({ youtubeId: id });
              else if (e.target.value.trim() && !id) setTeacherMsg("That doesn't look like a YouTube link.");
            }}
          />
          <input className={teacherInput} placeholder="Song title" value={song.title} onChange={(e) => editCurrent({ title: e.target.value })} />
          <input className={teacherInput} placeholder="Artist" value={song.artist} onChange={(e) => editCurrent({ artist: e.target.value })} />
          <div>
            <p className="text-slate-400 mb-1">
              Answer key ({song.bubbles.length} instruments). Build it in <b>My 3 Songs</b>, then copy it here:
            </p>
            <div className="flex gap-1">
              {mySongs.map((s, i) => (
                <button
                  key={i}
                  onClick={() => useAsKey(i)}
                  disabled={!s.bubbles.length}
                  title={s.bubbles.length ? `Use ${s.title || `My Song ${i + 1}`} (${s.bubbles.length} instruments)` : 'This song has no instruments yet'}
                  className="flex-1 py-1 rounded-md border border-amber-600/50 hover:bg-amber-500/10 disabled:opacity-40 disabled:cursor-not-allowed font-semibold"
                >
                  Song {i + 1}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      <div className="flex gap-1.5">
        <button onClick={addSong} className="flex-1 py-1 rounded-md border border-amber-600/50 hover:bg-amber-500/10 flex items-center justify-center gap-1">
          <Plus className="w-3.5 h-3.5" /> Add song
        </button>
        {song && (
          <button onClick={removeSong} className="flex-1 py-1 rounded-md border border-rose-600/50 text-rose-400 hover:bg-rose-500/10 flex items-center justify-center gap-1">
            <Trash2 className="w-3.5 h-3.5" /> Remove
          </button>
        )}
      </div>
      <div className="flex gap-1.5">
        <button onClick={saveSongs} className="flex-1 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold flex items-center justify-center gap-1">
          <Save className="w-3.5 h-3.5" /> Save songs
        </button>
        <button onClick={copySongs} title="Copy the song list (for diagramSongs.json)" className="px-2 rounded-md border border-amber-600/50 hover:bg-amber-500/10">
          <Copy className="w-3.5 h-3.5" />
        </button>
      </div>
      {hasDraft && (
        <button onClick={discardDraft} className="text-slate-400 hover:text-slate-200 underline">
          Discard changes
        </button>
      )}
      {teacherMsg && <p className="text-amber-200/90">{teacherMsg}</p>}
    </div>
  );

  if (!song) {
    return (
      <div className="w-full h-full flex items-center justify-center p-6">
        <div className={`max-w-sm w-full space-y-4 text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
          <p className="text-sm text-center">No songs to diagram yet. Your teacher will add them here.</p>
          {teacherTools}
        </div>
      </div>
    );
  }

  return (
    <div id="diagram-song-view" className="w-full h-full flex flex-col overflow-hidden">
      {/* Song picker */}
      <div className={`h-12 border-b px-4 flex items-center gap-1.5 shrink-0 overflow-x-auto ${light ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/90 border-slate-800'}`}>
        <Headphones className="w-4 h-4 text-sky-400 shrink-0 mr-1" />
        {songs.map((t, i) => {
          const r = results[t.id];
          return (
            <button
              key={t.id}
              onClick={() => pickSong(i)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 flex items-center gap-1.5 transition ${
                t.id === song.id
                  ? 'bg-indigo-600 text-white'
                  : light
                  ? 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Music2 className="w-3.5 h-3.5" />
              <span>{label(t)}</span>
              {r && <span className="text-[10px] font-mono text-emerald-300">{r.match}%</span>}
            </button>
          );
        })}
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Left: what to do, then how you did */}
        <div className={`w-72 shrink-0 border-r flex flex-col overflow-y-auto p-4 gap-4 text-xs ${panel}`}>
          <div>
            <h2 className={`text-sm font-bold ${light ? 'text-slate-900' : 'text-white'}`}>{label(song)}</h2>
            {song.artist.trim() && <p className="text-slate-400 mt-0.5">{song.artist}</p>}
          </div>

          {song.youtubeId && song.youtubeId !== loadedYouTubeId && (
            <button
              onClick={() => audioEngine.loadYouTubeVideo(song.youtubeId)}
              className={`w-full py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 border ${
                light ? 'bg-slate-100 border-slate-200 hover:bg-slate-200' : 'bg-slate-900 border-slate-700 hover:bg-slate-800 text-slate-200'
              }`}
            >
              <Youtube className="w-4 h-4 text-red-400" />
              <span>Load the song</span>
            </button>
          )}

          {!hasKey ? (
            <p className={`rounded-lg border p-3 ${light ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-900/60'}`}>
              Your teacher is still setting up this song's instruments. Listen to it for now and check back soon.
            </p>
          ) : (
            <>
              <div className="space-y-1.5">
                <p>
                  Listen to the song and place each instrument where you <em>hear</em> it:
                </p>
                <ul className="space-y-1 pl-3 list-disc marker:text-slate-500">
                  <li><b>Left ↔ right</b>: where it's panned</li>
                  <li><b>Low ↔ high</b>: its main frequency range</li>
                  <li><b>Front ↔ back</b>: how loud and close it feels (use the depth slider or Bird's-Eye)</li>
                </ul>
                <p className="text-slate-400">Wider sounds (stereo spread) and effects are up to you. They aren't scored.</p>
              </div>

              {/* Step 1: Submit for a score and two tips */}
              {!revealed && !check && (
                <div className="space-y-1.5">
                  <button onClick={doCheck} className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                    Submit
                  </button>
                  <p className="text-slate-400">You'll get a score and a couple of tips. Then you can keep working once, or finalize.</p>
                </div>
              )}

              {/* After Submit: score + broad tips, then keep working or finalize */}
              {!revealed && check && (
                <div className="space-y-3">
                  <div className={`rounded-lg border p-3 space-y-2 ${light ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-900/60'}`}>
                    <div className="flex items-baseline justify-between">
                      <span className="text-slate-400">{check.keepWorking ? 'Your score when you submitted' : 'Your score'}</span>
                      <span className={`text-lg font-bold ${tone(check.score)}`}>{check.score}%</span>
                    </div>
                    {check.tips.length > 0 ? (
                      <ul className="space-y-1.5">
                        {check.tips.map((t, i) => (
                          <li key={i} className="flex gap-1.5">
                            <span className="text-amber-300 shrink-0">•</span>
                            <span>{t}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-emerald-400/90">Everything is close. Nice listening!</p>
                    )}
                  </div>
                  {!check.keepWorking && (
                    <button onClick={keepWorking} className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold">
                      Keep Working for More Points
                    </button>
                  )}
                  {check.keepWorking && <p className="text-slate-400">Adjust your diagram, then finalize when you're happy with it.</p>}
                  {!confirmReveal ? (
                    <button
                      onClick={() => setConfirmReveal(true)}
                      className={`w-full py-2.5 rounded-lg font-bold ${
                        check.keepWorking
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : light
                          ? 'border border-slate-300 hover:bg-slate-100'
                          : 'border border-slate-600 hover:bg-white/5 text-slate-200'
                      }`}
                    >
                      Finalize Submission
                    </button>
                  ) : (
                    <div className={`rounded-lg border p-3 space-y-2 ${light ? 'border-emerald-300 bg-emerald-50' : 'border-emerald-700/60 bg-emerald-950/30'}`}>
                      <p className={light ? 'text-emerald-900' : 'text-emerald-200'}>
                        This locks in your score and shows the answer. Ready?
                      </p>
                      <div className="flex gap-2">
                        <button onClick={doReveal} className="flex-1 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                          Yes, finalize
                        </button>
                        <button onClick={() => setConfirmReveal(false)} className="flex-1 py-1.5 rounded-md border border-slate-600 hover:bg-white/5">
                          Not yet
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Finalized: full breakdown and the answer */}
              {revealed && (
                <div className="space-y-3">
                  <div className={`rounded-lg border p-3 ${light ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-900/60'}`}>
                    <div className="flex items-baseline justify-between">
                      <span className="text-slate-400">Final score</span>
                      <span className={`text-lg font-bold ${tone(result!.match)}`}>{result!.match}%</span>
                    </div>
                    {result!.firstCheck !== undefined && result!.firstCheck !== result!.match && (
                      <div className="flex items-baseline justify-between mt-1">
                        <span className="text-slate-400">When you first submitted</span>
                        <span className="font-bold text-slate-300">{result!.firstCheck}%</span>
                      </div>
                    )}
                    {live.overall !== (check?.finalRaw ?? result!.match) && (
                      <div className="flex items-baseline justify-between mt-1">
                        <span className="text-slate-400">Your diagram now</span>
                        <span className={`font-bold ${tone(live.overall)}`}>{live.overall}%</span>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => setShowAnswer((v) => !v)}
                    className={`w-full py-1.5 rounded-lg border flex items-center justify-center gap-1.5 font-semibold ${
                      light ? 'border-slate-200 hover:bg-slate-100' : 'border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    {showAnswer ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showAnswer ? 'Hide the answer' : 'Show the answer'}</span>
                  </button>
                  {showAnswer && <p className="text-slate-400">Dashed outlines show where each sound sits in the song.</p>}

                  <ul className="space-y-2">
                    {live.instruments.map((m) => (
                      <li key={m.id} className="flex gap-2">
                        <span className="w-2.5 h-2.5 rounded-full mt-1 shrink-0" style={{ background: m.color }} />
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between gap-2">
                            <button onClick={() => setSelectedId(m.id)} className={`font-semibold truncate text-left ${light ? 'text-slate-900' : 'text-white'}`}>
                              {m.name}
                            </button>
                            <span className={`font-mono font-bold ${tone(m.overall)}`}>{m.overall}%</span>
                          </div>
                          {m.hints.length > 0 ? (
                            <p className="text-slate-400">It {m.hints.length > 1 ? `${m.hints.slice(0, -1).join(', ')} and ${m.hints[m.hints.length - 1]}` : m.hints[0]}.</p>
                          ) : (
                            <p className="text-emerald-400/90 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Right where it sits in the song.
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {teacherTools}

          {hasKey && (
            <div className="mt-auto pt-2">
              {!confirmReset ? (
                <button onClick={() => setConfirmReset(true)} className="text-slate-400 hover:text-slate-200 flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" /> Start this diagram over
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Clear your placements?</span>
                  <button onClick={doReset} className="px-2 py-1 rounded bg-rose-600 text-white font-semibold">Clear</button>
                  <button onClick={() => setConfirmReset(false)} className="px-2 py-1 rounded border border-slate-600">Keep</button>
                </div>
              )}
              {revealed && <p className="text-slate-500 mt-1">Starting over doesn't change your score.</p>}
            </div>
          )}
        </div>

        {/* Stage */}
        <div className="flex-1 relative">
          <Stage3D
            bubbles={mine}
            selectedId={selectedId}
            onSelectBubble={(id) => setSelectedId(id)}
            onUpdateBubble={updateOne}
            onUpdateBubbles={updateMany}
            onDuplicateBubble={() => {}}
            onDeleteBubble={() => {}}
            viewMode={viewMode}
            theme={theme}
            currentTime={currentTime}
            ghostBubbles={revealed && showAnswer ? overlay : undefined}
            showGuidance={false}
          />
        </div>

        <Inspector
          selectedBubble={selected}
          onUpdateBubble={updateOne}
          onDuplicateBubble={() => {}}
          onDeleteBubble={() => {}}
          isOpen={inspectorOpen}
          onToggleOpen={() => setInspectorOpen((v) => !v)}
          theme={theme}
          showGuidance={false}
        />
      </div>
    </div>
  );
};
