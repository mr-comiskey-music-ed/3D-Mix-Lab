import { withTrackColor, refreshTrackColor } from './utils/trackColors';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  SoundBubble,
  TimelineRegion,
  ViewMode,
  ActiveTab,
  ThemeMode,
  RosterStudentRow,
  MySong,
  clampPan,
} from './types';
import { useMixHistory, CommitOptions } from './hooks/useMixHistory';
import { loadJSON, saveJSON } from './utils/storage';
import { Assignment, ASSIGNMENT_PARAM, assignmentSummary, gradeAgainst, packAssignment, readAssignmentParam, unpackAssignment } from './utils/assignment';
import { RosterParseResult } from './utils/serialization';
import { ReviewBar } from './components/ReviewBar';
import { DiagramSongView } from './components/DiagramSongView';
import { SongResult } from './utils/songMatch';
import { MIXING_CHALLENGES } from './data/challenges';
import { getDiagramName } from './data/presets';
import { MySongsBar, isSongStarted } from './components/MySongsBar';
import { Header } from './components/Header';
import { Stage3D } from './components/Stage3D';
import { Palette } from './components/Palette';
import { Inspector } from './components/Inspector';
import { Timeline } from './components/Timeline';
import { MediaScrubber } from './components/MediaScrubber';
import { ChallengesView } from './components/ChallengesView';
import { ExamplesView } from './components/ExamplesView';
import { GradeReportView } from './components/GradeReportView';
import { QuickTourModal } from './components/QuickTourModal';
import { ConfirmDeleteModal, ConfirmDeleteState } from './components/ConfirmDeleteModal';
import { PhoneGate, usePhoneGate } from './components/PhoneGate';
import { ArrowLeft } from 'lucide-react';
import { AssignmentWelcome } from './components/AssignmentWelcome';
import { YouTubeEmbed } from './components/YouTubeEmbed';
import { audioEngine, AudioSourceInfo } from './utils/audioEngine';
import { guessSongInfo } from './utils/songInfo';

// ---- Saved work (this browser only) ----
/** The old single Sandbox mix. Read once, to become Song 1 of "My 3 Songs". */
const MY_SONGS_KEY = 'mySongs:v1';
export const MY_SONG_COUNT = 3;
// v2 = checks passed per challenge (v1 stored stars and is no longer read)
const SCORES_KEY = 'scores:v2';
const TRIED_KEY = 'challenges-tried:v1';
const SUBMITTED_KEY = 'challenges-submitted:v1';
const ASSIGNMENT_KEY = 'assignment:v1';
const EXPLAIN_KEY = 'explanations:v1';
const SONG_RESULTS_KEY = 'songResults:v1';

/** Make sure a saved/imported mix is usable: an array of bubbles with pan in range. */
function sanitizeBubbles(value: unknown, fallback: SoundBubble[]): SoundBubble[] {
  if (!Array.isArray(value)) return fallback;
  const ok = value.filter((b) => b && typeof b === 'object' && typeof b.id === 'string' && typeof b.x === 'number');
  return ok.map((b) => refreshTrackColor({ ...b, x: clampPan(b.x), regions: Array.isArray(b.regions) ? b.regions : [] }));
}

const emptySong = (): MySong => ({ youtubeId: null, title: '', artist: '', bubbles: [] });

/** Make sure a saved/imported song list is usable (always MY_SONG_COUNT songs). */
export function sanitizeSongs(value: unknown): MySong[] {
  const list = Array.isArray(value) ? value : [];
  return Array.from({ length: MY_SONG_COUNT }, (_, i) => {
    const s = list[i] && typeof list[i] === 'object' ? list[i] : {};
    return {
      youtubeId: typeof s.youtubeId === 'string' && s.youtubeId ? s.youtubeId : null,
      title: typeof s.title === 'string' ? s.title : '',
      artist: typeof s.artist === 'string' ? s.artist : '',
      bubbles: sanitizeBubbles(s.bubbles, []),
      ...(s.imported ? { imported: true } : {}),
      ...(s.audioFile && typeof s.audioFile.name === 'string' && Number(s.audioFile.duration) > 0
        ? { audioFile: { name: s.audioFile.name.slice(0, 120), duration: Math.round(Number(s.audioFile.duration)) } }
        : {}),
    };
  });
}

function loadMySongs(): { songs: MySong[]; active: number } {
  const saved = loadJSON<{ songs?: unknown; active?: number } | null>(MY_SONGS_KEY, null);
  if (saved && Array.isArray(saved.songs)) {
    return {
      songs: sanitizeSongs(saved.songs),
      active: Math.max(0, Math.min(MY_SONG_COUNT - 1, Number(saved.active) || 0)),
    };
  }
  return { songs: sanitizeSongs([]), active: 0 };
}

const DEFAULT_SCORES: Record<string, number> = {
  'challenge-1': 0,
  'challenge-2': 0,
  'challenge-3': 0,
  'challenge-4': 0,
  'challenge-5': 0,
};

export default function App() {
  // Navigation & View State
  const [activeTab, setActiveTab] = useState<ActiveTab>('sandbox');
  // Leaving a tab: Diagram a Song's song stays with Diagram a Song if YouTube failed (its error shouldn't
  // follow the student around), and Turn In pauses the music since it has no player.
  const prevTab = useRef(activeTab);
  useEffect(() => {
    const was = prevTab.current;
    prevTab.current = activeTab;
    if (was === activeTab) return;
    if (was === 'songs' && audioEngine.getSourceInfo().youtubeStatus === 'error') audioEngine.unloadCurrentMedia();
    if (activeTab === 'grader' && audioEngine.getIsPlaying()) audioEngine.togglePlay();
  }, [activeTab]);
  // Phones get a "use a Chromebook" screen, with Turn In still reachable on its own.
  const phone = usePhoneGate();
  const [phoneTurnIn, setPhoneTurnIn] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('front');
  // Every tab opens in the Front view, even if you were looking around in 3D on the last one.
  useEffect(() => setViewMode('front'), [activeTab]);
  // One look now (the 2026 redesign): light panels on jade green.
  const [theme, setTheme] = useState<ThemeMode>('light');

  // Modals
  const [isTourOpen, setIsTourOpen] = useState(false);
  // The tour opens every panel to point at it; put them back the way the student had them afterwards.
  const panelsBeforeTour = useRef<{ palette: boolean; inspector: boolean; timeline: boolean; tab: ActiveTab } | null>(null);

  // Panels Open/Close
  const [isPaletteOpen, setIsPaletteOpen] = useState(true);
  const [isInspectorOpen, setIsInspectorOpen] = useState(true);
  const [isTimelineOpen, setIsTimelineOpen] = useState(false);
  const [isYouTubeExpanded, setIsYouTubeExpanded] = useState(false);

  // Audio Playback State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [songDuration, setSongDuration] = useState(210); // 3:30 default
  const [audioSource, setAudioSource] = useState<AudioSourceInfo>({
    type: 'none',
    name: null,
    youtubeId: null,
    duration: 210,
    videoTitle: null,
    videoAuthor: null,
    file: null,
    youtubeStatus: null,
  });

  // Challenge Scores (stars earned per challenge)
  const [challengeScores, setChallengeScores] = useState<Record<string, number>>(() => ({
    ...DEFAULT_SCORES,
    ...loadJSON<Record<string, number>>(SCORES_KEY, {}),
  }));

  // "My 3 Songs": the student's three songs, each with its own diagram. The song being worked
  // on lives in the undo/redo history; the others wait in mySongs.
  const [mySongsInit] = useState(loadMySongs);
  const [mySongs, setMySongs] = useState<MySong[]>(mySongsInit.songs);
  const [activeSong, setActiveSong] = useState(mySongsInit.active);
  const history = useMixHistory(mySongsInit.songs[mySongsInit.active].bubbles);
  /** All three songs, with the live diagram for the one being worked on. */
  const mySongsLive = useMemo(
    () => mySongs.map((s, i) => (i === activeSong ? { ...s, bubbles: history.bubbles } : s)),
    [mySongs, activeSong, history.bubbles]
  );
  const [selectedBubbleIds, setSelectedBubbleIds] = useState<string[]>([]);

  // ---- Teacher review mode: step through student submissions without touching your own mix ----
  const [roster, setRoster] = useState<RosterParseResult | null>(null);
  const [rosterInput, setRosterInput] = useState('');
  const [review, setReview] = useState<{ rows: RosterStudentRow[]; index: number; song: number; songs: MySong[] } | null>(null);
  const [reviewBubbles, setReviewBubbles] = useState<SoundBubble[]>([]);

  // What the stage shows: the student being reviewed, or your own mix.
  const bubbles = review ? reviewBubbles : history.bubbles;
  const bubblesRef = useRef(bubbles);
  bubblesRef.current = bubbles;

  /** Every edit goes through here. In review mode edits are temporary and never saved. */
  const applyUpdate = useCallback(
    (fn: (prev: SoundBubble[]) => SoundBubble[], options?: CommitOptions) => {
      if (review) {
        setReviewBubbles((prev) => fn(prev));
      } else {
        history.update(fn, options);
      }
    },
    [review, history.update]
  );

  const selectedBubbleId = selectedBubbleIds[0] || null;
  const selectedBubbles = useMemo(
    () => bubbles.filter((b) => selectedBubbleIds.includes(b.id)),
    [bubbles, selectedBubbleIds]
  );
  const selectedBubble = selectedBubbles[0] || null;

  // Autosave the student's own songs and stars (debounced). Never saves a reviewed student's mix.
  useEffect(() => {
    const t = setTimeout(() => saveJSON(MY_SONGS_KEY, { songs: mySongsLive, active: activeSong }), 400);
    return () => clearTimeout(t);
  }, [mySongsLive, activeSong]);
  useEffect(() => {
    saveJSON(SCORES_KEY, challengeScores);
  }, [challengeScores]);

  // Challenges checked at least once (a 0% check still counts as an attempt for grading).
  const [challengesTried, setChallengesTried] = useState<string[]>(() => loadJSON(TRIED_KEY, []));
  useEffect(() => saveJSON(TRIED_KEY, challengesTried), [challengesTried]);
  // Challenges the student submitted (their score is locked in).
  const [challengesSubmitted, setChallengesSubmitted] = useState<string[]>(() => loadJSON(SUBMITTED_KEY, []));
  useEffect(() => saveJSON(SUBMITTED_KEY, challengesSubmitted), [challengesSubmitted]);

  // A just-opened assignment link gets a one-time welcome (read before the link is cleared from the address bar).
  const [showWelcome, setShowWelcome] = useState(() => !!readAssignmentParam(window.location.search));
  // The teacher's assignment, from an assignment link (?assignment=...). Kept until another link is opened.
  const [assignment, setAssignment] = useState<Assignment | null>(() => {
    const fromLink = readAssignmentParam(window.location.search);
    if (fromLink) {
      saveJSON(ASSIGNMENT_KEY, packAssignment(fromLink));
      const url = new URL(window.location.href);
      url.searchParams.delete(ASSIGNMENT_PARAM);
      window.history.replaceState(null, '', url.toString());
      return fromLink;
    }
    return unpackAssignment(loadJSON(ASSIGNMENT_KEY, null));
  });

  // "Explain your fix" answers per challenge (go into the submission code)
  const [explanations, setExplanations] = useState<Record<string, string>>(() => loadJSON(EXPLAIN_KEY, {}));
  useEffect(() => {
    const t = setTimeout(() => saveJSON(EXPLAIN_KEY, explanations), 400);
    return () => clearTimeout(t);
  }, [explanations]);

  // "Diagram a Song": first-reveal results
  const [songResults, setSongResults] = useState<Record<string, SongResult>>(() => loadJSON(SONG_RESULTS_KEY, {}));
  useEffect(() => saveJSON(SONG_RESULTS_KEY, songResults), [songResults]);
  const handleSongReveal = useCallback(
    (songId: string, match: number, placements: SongResult['placements'], firstCheck?: number) => {
      setSongResults((prev) =>
        prev[songId]
          ? prev // finalized once: that's the score
          : { ...prev, [songId]: { match, placements, revealedAt: Date.now(), firstCheck } }
      );
    },
    []
  );

  // Depth Hotkey HUD Toast
  const [hotkeyToast, setHotkeyToast] = useState<{
    key: string;
    z: number;
    volume: number;
    name: string;
  } | null>(null);

  useEffect(() => {
    if (!hotkeyToast) return;
    const t = setTimeout(() => setHotkeyToast(null), 2200);
    return () => clearTimeout(t);
  }, [hotkeyToast]);

  const canUndo = history.canUndo && !review;
  const canRedo = history.canRedo && !review;
  const handleUndo = useCallback(() => {
    if (!review) history.undo();
  }, [review, history.undo]);
  const handleRedo = useCallback(() => {
    if (!review) history.redo();
  }, [review, history.redo]);

  // When a real song loads for the first time over the 3:30 placeholder (no song loaded yet),
  // blocks that ran to the placeholder's end keep running to the end of the real song.
  // Nothing else is touched: switching between real songs (or between My 3 Songs, each
  // with its own video) never stretches or cuts blocks — the timeline just doesn't draw
  // past the end. This is automatic, so it doesn't add an undo step.
  const PLACEHOLDER_LENGTH = 210;
  const prevDurationRef = useRef(songDuration);
  useEffect(() => {
    const prev = prevDurationRef.current;
    prevDurationRef.current = songDuration;
    if (!songDuration || Math.abs(prev - PLACEHOLDER_LENGTH) > 0.01 || Math.abs(prev - songDuration) < 0.5) return;
    history.update((list) => {
      let changed = false;
      const next = list.map((b) => {
        const regions = (b.regions || []).map((r) => {
          if (Math.abs(r.end - PLACEHOLDER_LENGTH) > 0.5 || songDuration < r.end) return r;
          changed = true;
          return { ...r, end: songDuration };
        });
        return regions.some((r, i) => r !== b.regions[i]) ? { ...b, regions } : b;
      });
      return changed ? next : list;
    }, { record: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songDuration]);

  // Sync with audio engine
  useEffect(() => {
    const unsub = audioEngine.subscribe((time, playing, source) => {
      setCurrentTime(time);
      setIsPlaying(playing);
      setAudioSource(source);
      if (source.duration && source.duration > 0 && Math.abs(source.duration - songDuration) > 1) {
        setSongDuration(source.duration);
      }
    });
    return () => unsub();
  }, [songDuration]);

  // My 3 Songs: on the songs tab, the player plays the song being diagrammed.
  useEffect(() => {
    if (activeTab !== 'sandbox' || review) return;
    // A song that uses an MP3 doesn't use its YouTube link.
    const id = mySongs[activeSong]?.audioFile ? null : mySongs[activeSong]?.youtubeId;
    if (id && audioEngine.getSourceInfo().youtubeId !== id) audioEngine.loadYouTubeVideo(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);
  // A YouTube video loaded from the player bar while on a song with no link becomes that song's link.
  const prevYouTubeRef = useRef(audioSource.youtubeId);
  useEffect(() => {
    const prev = prevYouTubeRef.current;
    const id = audioSource.youtubeId;
    prevYouTubeRef.current = id;
    if (!id || id === prev || review || activeTab !== 'sandbox') return;
    if (!mySongs[activeSong]?.youtubeId) {
      setMySongs((list) => list.map((s, i) => (i === activeSong ? { ...s, youtubeId: id } : s)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioSource.youtubeId]);

  // Fill in an empty song title/artist from the YouTube video (students can still edit them).
  useEffect(() => {
    const { youtubeId, videoTitle, videoAuthor } = audioSource;
    if (review || !youtubeId || !videoTitle) return;
    const song = mySongs[activeSong];
    if (!song || song.youtubeId !== youtubeId || (song.title.trim() && song.artist.trim())) return;
    const guess = guessSongInfo(videoTitle, videoAuthor);
    setMySongs((list) =>
      list.map((s, i) =>
        i === activeSong && s.youtubeId === youtubeId
          ? { ...s, title: s.title.trim() ? s.title : guess.title, artist: s.artist.trim() ? s.artist : guess.artist }
          : s
      )
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioSource.youtubeId, audioSource.videoTitle, activeSong, review]);

  // An MP3 loaded while diagramming a song with no file yet becomes that song's file (its name
  // and length — the file stays on the student's computer). Title/artist are guessed from the
  // file name when the boxes are empty, e.g. "Fleetwood Mac - The Chain.mp3".
  const loadedFileName = audioSource.file?.name ?? null;
  const loadedFileLength = audioSource.file?.duration ?? null;
  useEffect(() => {
    if (review || activeTab !== 'sandbox' || !loadedFileName || !loadedFileLength) return;
    const song = mySongs[activeSong];
    if (!song || song.audioFile) return;
    const guess = guessSongInfo(loadedFileName.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_+/g, ' '), null);
    setMySongs((list) =>
      list.map((s, i) =>
        i === activeSong && !s.audioFile
          ? {
              ...s,
              audioFile: { name: loadedFileName, duration: loadedFileLength },
              title: s.title.trim() ? s.title : guess.title,
              artist: s.artist.trim() ? s.artist : guess.artist,
            }
          : s
      )
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedFileName, loadedFileLength, activeSong, activeTab, review]);

  /** The student says the MP3 now in the player is the right one for this song. */
  const adoptLoadedFile = useCallback(() => {
    if (!loadedFileName || !loadedFileLength) return;
    setMySongs((list) =>
      list.map((s, i) => (i === activeSong ? { ...s, audioFile: { name: loadedFileName, duration: loadedFileLength } } : s))
    );
  }, [activeSong, loadedFileName, loadedFileLength]);

  // Bubble Manipulation Handlers
  // Drags, sliders, resizes and timeline edits: one undo step per gesture.
  const handleUpdateBubble = useCallback(
    (updated: SoundBubble) => {
      const fixed = { ...updated, x: clampPan(updated.x) };
      applyUpdate((prev) => prev.map((b) => (b.id === fixed.id ? fixed : b)), { coalesce: true });
    },
    [applyUpdate]
  );

  const handleUpdateBubbles = useCallback(
    (updatedList: SoundBubble[], options: CommitOptions = { coalesce: true }) => {
      const updateMap = new Map(updatedList.map((b) => [b.id, { ...b, x: clampPan(b.x) }]));
      applyUpdate((prev) => prev.map((b) => updateMap.get(b.id) || b), options);
    },
    [applyUpdate]
  );

  const handleAddBubble = useCallback(
    (template: Omit<SoundBubble, 'id' | 'regions'>, opts?: { spread?: boolean }) => {
      const newId = 'bubble-' + Date.now().toString(36);
      const bubbleName = getDiagramName(template.name) || template.name;
      const newBubble: SoundBubble = {
        x: 0, // Default panned in the middle if not specified
        y: 60, // Default frequency at 60% if not specified
        width: 120, // Default 120px wide
        height: 100, // Default 100px tall
        ...template,
        id: newId,
        name: bubbleName,
        z: 100 - (template.volume !== undefined ? template.volume : 80),
        regions: [{ id: 'r_' + Date.now().toString(36), start: 0, end: songDuration }],
      };
      newBubble.x = clampPan(newBubble.x);
      applyUpdate((prev) => {
        if (!opts?.spread) return [...prev, newBubble];
        // Added with a click or the keyboard: step sideways (center, right, left, further…) until it
        // doesn't land on top of a sound that is already there, so labels don't pile up.
        // A name label is about 30 pan units wide and a bubble about 18 frequency units tall on the Front view.
        const taken = (x: number) => prev.some((b) => Math.abs(b.x - x) < 30 && Math.abs(b.y - newBubble.y) < 18);
        const start = newBubble.x;
        for (let i = 0; i < 5; i++) {
          const x = clampPan(start + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 32);
          if (!taken(x)) return [...prev, { ...newBubble, x }];
        }
        return [...prev, newBubble];
      });
      setSelectedBubbleIds([newId]);
    },
    [songDuration, applyUpdate]
  );

  // Selected Arrangement Timeline Region (when user interacts with a region block)
  const [selectedTimelineRegion, setSelectedTimelineRegion] = useState<{
    bubbleId: string;
    regionId: string;
  } | null>(null);

  // Deletion Confirmation Modal State
  const [deleteConfirmState, setDeleteConfirmState] = useState<ConfirmDeleteState | null>(null);

  const handleDuplicateBubble = useCallback(
    (id: string, inPlace = false): string | undefined => {
      const target = bubbles.find((b) => b.id === id);
      if (!target) return;
      const dupId = 'bubble-' + Date.now().toString(36);
      const dup: SoundBubble = {
        ...target,
        id: dupId,
        name: target.name,
        x: inPlace ? target.x : clampPan(target.x + 8),
        y: inPlace ? target.y : Math.min(100, target.y + 5),
        regions: target.regions.map((r) => ({
          ...r,
          id: 'r_' + Math.random().toString(36).slice(2, 8),
        })),
      };
      applyUpdate((prev) => [...prev, dup]);
      setSelectedBubbleIds([dupId]);
      setSelectedTimelineRegion(null);
      return dupId;
    },
    [bubbles, applyUpdate]
  );

  const handleDuplicateMultipleBubbles = useCallback(
    (ids: string[], inPlace = false): string[] => {
      // In the order given, so each copy lines up with its original.
      const targets = ids.map((id) => bubbles.find((b) => b.id === id)).filter((b): b is SoundBubble => !!b);
      if (targets.length === 0) return [];
      const newDups: SoundBubble[] = [];
      const newIds: string[] = [];

      targets.forEach((target) => {
        const dupId = 'bubble-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        newDups.push({
          ...target,
          id: dupId,
          name: target.name,
          x: inPlace ? target.x : clampPan(target.x + 6),
          y: inPlace ? target.y : Math.min(100, target.y + 4),
          regions: target.regions.map((r) => ({
            ...r,
            id: 'r_' + Math.random().toString(36).slice(2, 8),
          })),
        });
        newIds.push(dupId);
      });

      applyUpdate((prev) => [...prev, ...newDups]);
      setSelectedBubbleIds(newIds);
      setSelectedTimelineRegion(null);
      return newIds;
    },
    [bubbles, applyUpdate]
  );

  const requestDeleteBubble = useCallback(
    (id: string) => {
      const target = bubbles.find((b) => b.id === id);
      if (!target) return;
      setDeleteConfirmState({
        type: 'instrument',
        bubbleId: target.id,
        bubbleName: target.name,
      });
    },
    [bubbles]
  );

  const requestDeleteMultipleBubbles = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      if (ids.length === 1) {
        requestDeleteBubble(ids[0]);
        return;
      }
      const targets = bubbles.filter((b) => ids.includes(b.id));
      setDeleteConfirmState({
        type: 'multiple-instruments',
        bubbleIds: ids,
        bubbleNames: targets.map((t) => t.name),
      });
    },
    [bubbles, requestDeleteBubble]
  );

  // Blocks selected together on the timeline (Shift+click or a drag box).
  // Kept in a ref so the Delete key always sees the latest selection.
  const timelinePicked = useRef<{ bubbleId: string; regionId: string }[]>([]);
  const setTimelinePicked = useCallback((list: { bubbleId: string; regionId: string }[]) => {
    timelinePicked.current = list;
  }, []);
  const requestDeleteTimelineRegions = useCallback(
    (regions: { bubbleId: string; regionId: string }[]) => {
      const names = [...new Set(regions.map((r) => bubbles.find((b) => b.id === r.bubbleId)?.name || 'Track'))];
      setDeleteConfirmState({ type: 'timeline-regions', regions, bubbleNames: names });
    },
    [bubbles]
  );

  const requestDeleteTimelineRegion = useCallback(
    (bubble: SoundBubble, region: TimelineRegion) => {
      const formatTime = (sec: number) => {
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        return `${m}:${s < 10 ? '0' : ''}${s}`;
      };
      setDeleteConfirmState({
        type: 'timeline-region',
        bubbleId: bubble.id,
        bubbleName: bubble.name,
        regionId: region.id,
        timeRange: `${formatTime(region.start)} - ${formatTime(region.end)}`,
      });
    },
    []
  );

  const handleConfirmDelete = useCallback(() => {
    if (!deleteConfirmState) return;

    if (deleteConfirmState.type === 'instrument') {
      const id = deleteConfirmState.bubbleId;
      applyUpdate((prev) => prev.filter((b) => b.id !== id));
      setSelectedBubbleIds((prev) => prev.filter((i) => i !== id));
      if (selectedTimelineRegion?.bubbleId === id) {
        setSelectedTimelineRegion(null);
      }
    } else if (deleteConfirmState.type === 'multiple-instruments') {
      const ids = deleteConfirmState.bubbleIds;
      applyUpdate((prev) => prev.filter((b) => !ids.includes(b.id)));
      setSelectedBubbleIds((prev) => prev.filter((id) => !ids.includes(id)));
      if (selectedTimelineRegion && ids.includes(selectedTimelineRegion.bubbleId)) {
        setSelectedTimelineRegion(null);
      }
    } else if (deleteConfirmState.type === 'timeline-region') {
      const { bubbleId, regionId } = deleteConfirmState;
      applyUpdate((prev) =>
        prev.map((b) =>
          b.id !== bubbleId ? b : { ...b, regions: (b.regions || []).filter((r) => r.id !== regionId) }
        )
      );
      if (selectedTimelineRegion?.regionId === regionId) {
        setSelectedTimelineRegion(null);
      }
    } else if (deleteConfirmState.type === 'timeline-regions') {
      const gone = new Set(deleteConfirmState.regions.map((r) => `${r.bubbleId}|${r.regionId}`));
      applyUpdate((prev) =>
        prev.map((b) => {
          const regions = b.regions || [];
          return regions.some((r) => gone.has(`${b.id}|${r.id}`))
            ? { ...b, regions: regions.filter((r) => !gone.has(`${b.id}|${r.id}`)) }
            : b;
        })
      );
      setSelectedTimelineRegion(null);
    }

    setDeleteConfirmState(null);
  }, [deleteConfirmState, selectedTimelineRegion, applyUpdate]);

  const handleLoadPresetTemplate = useCallback(
    (presetName: string) => {
      if (presetName === 'modern-pop') {
        const popBubbles: SoundBubble[] = [
          {
            id: 'b-pop-kick',
            name: 'Sub Kick',
            category: 'drums',
            color: '#ef4444',
            x: 0,
            y: 14,
            z: 12,
            width: 34,
            height: 28,
            volume: 88,
            saturation: 20,
            reverb: 5,
            notes: 'Punched at 55Hz center.',
            regions: [{ id: 'r1', start: 0, end: 180 }],
          },
          {
            id: 'b-pop-808',
            name: '808 Bass',
            category: 'bass',
            color: '#8b5cf6',
            x: 0,
            y: 18,
            z: 14,
            width: 30,
            height: 30,
            volume: 88,
            saturation: 30,
            reverb: 0,
            notes: 'Sub foundation.',
            regions: [{ id: 'r2', start: 0, end: 180 }],
          },
          {
            id: 'b-pop-vox',
            name: 'Lead Vocal',
            category: 'vocals',
            color: '#ec4899',
            x: 0,
            y: 58,
            z: 8,
            width: 44,
            height: 48,
            volume: 92,
            saturation: 18,
            reverb: 16,
            notes: 'In-your-face foreground presence.',
            regions: [{ id: 'r3', start: 15, end: 175 }],
          },
          {
            id: 'b-pop-pads',
            name: 'Sidechain Pad',
            category: 'synths',
            color: '#3b82f6',
            x: 52,
            y: 60,
            z: 60,
            width: 75,
            height: 44,
            volume: 65,
            saturation: 12,
            reverb: 65,
            notes: 'Wide stereo ambient texture.',
            regions: [{ id: 'r4', start: 30, end: 180 }],
          },
        ];
        applyUpdate(() => popBubbles.map(withTrackColor));
        setSelectedBubbleIds(['b-pop-vox']);
      } else if (presetName === 'rock-band') {
        const rockBubbles: SoundBubble[] = [
          {
            id: 'b-rock-kick',
            name: 'Rock Kick',
            category: 'drums',
            color: '#ef4444',
            x: 0,
            y: 16,
            z: 16,
            width: 34,
            height: 30,
            volume: 86,
            saturation: 20,
            reverb: 10,
            notes: 'Solid punch center.',
            regions: [{ id: 'r1', start: 0, end: 200 }],
          },
          {
            id: 'b-rock-snare',
            name: 'Snare Drum',
            category: 'drums',
            color: '#f97316',
            x: 2,
            y: 46,
            z: 20,
            width: 36,
            height: 32,
            volume: 84,
            saturation: 25,
            reverb: 22,
            notes: '2.5kHz crack.',
            regions: [{ id: 'r2', start: 0, end: 200 }],
          },
          {
            id: 'b-rock-bass',
            name: 'P-Bass',
            category: 'bass',
            color: '#8b5cf6',
            x: 0,
            y: 22,
            z: 14,
            width: 32,
            height: 32,
            volume: 86,
            saturation: 50,
            reverb: 5,
            notes: 'Warm vintage tone.',
            regions: [{ id: 'r3', start: 0, end: 200 }],
          },
          {
            id: 'b-rock-gtr-l',
            name: 'Guitar Left',
            category: 'guitars',
            color: '#eab308',
            x: -64,
            y: 52,
            z: 28,
            width: 46,
            height: 40,
            volume: 80,
            saturation: 75,
            reverb: 18,
            notes: 'Hard panned rhythm left.',
            regions: [{ id: 'r4', start: 0, end: 200 }],
          },
          {
            id: 'b-rock-gtr-r',
            name: 'Guitar Right',
            category: 'guitars',
            color: '#ca8a04',
            x: 64,
            y: 52,
            z: 28,
            width: 46,
            height: 40,
            volume: 80,
            saturation: 75,
            reverb: 18,
            notes: 'Hard panned rhythm right.',
            regions: [{ id: 'r5', start: 0, end: 200 }],
          },
          {
            id: 'b-rock-vox',
            name: 'Rock Vocal',
            category: 'vocals',
            color: '#ec4899',
            x: 0,
            y: 60,
            z: 8,
            width: 46,
            height: 46,
            volume: 90,
            saturation: 35,
            reverb: 20,
            notes: 'Front of stage.',
            regions: [{ id: 'r6', start: 10, end: 195 }],
          },
        ];
        applyUpdate(() => rockBubbles.map(withTrackColor));
        setSelectedBubbleIds(['b-rock-vox']);
      }
    },
    [applyUpdate]
  );

  // ---- Review mode controls ----
  /** Show one of the reviewed student's songs: their diagram, with their song in the player. */
  const showReviewSong = useCallback((songs: MySong[], song: number) => {
    setReviewBubbles(sanitizeBubbles(songs[song]?.bubbles, []));
    const id = songs[song]?.youtubeId;
    if (id) audioEngine.loadYouTubeVideo(id);
    else audioEngine.unloadCurrentMedia();
    setSelectedBubbleIds([]);
    setSelectedTimelineRegion(null);
  }, []);
  const showReviewEntry = useCallback(
    (rows: RosterStudentRow[], index: number) => {
      const sub = rows[index].submission;
      // Older codes have one Sandbox mix and no song info: show it as Song 1.
      const songs = sub.mySongs?.length
        ? sanitizeSongs(sub.mySongs)
        : sanitizeSongs([{ bubbles: sub.sandboxSnapshot?.bubbles }]);
      const first = Math.max(0, songs.findIndex(isSongStarted));
      setReview({ rows, index, song: first, songs });
      showReviewSong(songs, first);
    },
    [showReviewSong]
  );
  const pickReviewSong = useCallback(
    (song: number) => {
      if (!review || song === review.song) return;
      setReview({ ...review, song });
      showReviewSong(review.songs, song);
    },
    [review, showReviewSong]
  );

  const startReview = useCallback(
    (rows: RosterStudentRow[], index: number) => {
      if (!rows.length) return;
      showReviewEntry(rows, Math.max(0, Math.min(rows.length - 1, index)));
      setActiveTab('sandbox');
    },
    [showReviewEntry]
  );

  const stepReview = useCallback(
    (delta: number) => {
      if (!review) return;
      const next = review.index + delta;
      if (next < 0 || next >= review.rows.length) return;
      showReviewEntry(review.rows, next);
    },
    [review, showReviewEntry]
  );

  const exitReview = useCallback(
    (backToList: boolean) => {
      setReview(null);
      setReviewBubbles([]);
      setSelectedBubbleIds([]);
      setSelectedTimelineRegion(null);
      // Put your own song back in the player.
      const id = mySongs[activeSong]?.audioFile ? null : mySongs[activeSong]?.youtubeId;
      if (id) audioEngine.loadYouTubeVideo(id);
      else audioEngine.unloadCurrentMedia();
      if (backToList) setActiveTab('grader');
    },
    [mySongs, activeSong]
  );

  // ---- My 3 Songs: switching songs and naming them ----
  const selectMySong = useCallback(
    (i: number) => {
      if (i === activeSong) return;
      const live = mySongsLive;
      setMySongs(live);
      setActiveSong(i);
      history.reset(live[i].bubbles);
      setSelectedBubbleIds([]);
      setSelectedTimelineRegion(null);
      const id = live[i].audioFile ? null : live[i].youtubeId;
      if (id) audioEngine.loadYouTubeVideo(id);
      else audioEngine.unloadCurrentMedia();
    },
    [activeSong, mySongsLive, history.reset]
  );
  /** Teacher tools: put a song into one of my 3 slots (replacing it); `open` switches to it. */
  const loadIntoMySong = useCallback(
    (slot: number, song: MySong, open: boolean) => {
      const clean = sanitizeSongs([song])[0];
      const live = mySongsLive.map((s, i) => (i === slot ? clean : s));
      setMySongs(live);
      if (slot === activeSong || open) {
        setActiveSong(slot);
        history.reset(live[slot].bubbles);
        setSelectedBubbleIds([]);
        setSelectedTimelineRegion(null);
      }
      if (open) {
        setActiveTab('sandbox');
        if (clean.youtubeId && !clean.audioFile) audioEngine.loadYouTubeVideo(clean.youtubeId);
      }
    },
    [mySongsLive, activeSong, history.reset]
  );

  const updateMySongInfo = useCallback(
    (patch: Partial<Pick<MySong, 'youtubeId' | 'title' | 'artist' | 'audioFile'>>) => {
      setMySongs((prev) =>
        prev.map((s, i) => {
          if (i !== activeSong) return s;
          // A link to a different video is a different song: its old name no longer fits.
          const newSong = patch.youtubeId && s.youtubeId && patch.youtubeId !== s.youtubeId;
          return { ...s, ...(newSong ? { title: '', artist: '' } : {}), ...patch };
        })
      );
      if (patch.youtubeId) audioEngine.loadYouTubeVideo(patch.youtubeId);
    },
    [activeSong]
  );

  // Z-Axis Depth Hotkeys Mapping: 1 corresponds to 0% and 0 corresponds to 100%
  const Z_HOTKEY_MAP: Record<string, number> = {
    '1': 0,
    '2': 10,
    '3': 20,
    '4': 30,
    '5': 40,
    '6': 50,
    '7': 60,
    '8': 75,
    '9': 90,
    '0': 100,
  };

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in input, textarea, or select
      const activeEl = document.activeElement;
      const isInput =
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        activeEl instanceof HTMLSelectElement;
      // A control already handled this key (e.g. arrow keys on a stage sound).
      if (e.defaultPrevented) return;
      // The tour owns the keyboard while it's open (arrows step through it, Esc closes it).
      if (isTourOpen) return;
      // Space on a button reached with the keyboard presses that button instead of playing the song.
      const onButton =
        (activeEl instanceof HTMLButtonElement || activeEl instanceof HTMLAnchorElement) && activeEl.matches(':focus-visible');

      // Numbers 1-0: Hotkeys for Depth in the mix (1 = 0% Z, 0 = 100% Z)
      if (
        !isInput &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        activeTab === 'sandbox' &&
        Object.prototype.hasOwnProperty.call(Z_HOTKEY_MAP, e.key)
      ) {
        const targetZ = Z_HOTKEY_MAP[e.key];
        const targetVol = 100 - targetZ;

        if (selectedBubbleIds.length > 0) {
          e.preventDefault();
          const updated = bubbles
            .filter((b) => selectedBubbleIds.includes(b.id))
            .map((b) => ({
              ...b,
              z: targetZ,
              volume: targetVol,
            }));
          handleUpdateBubbles(updated, { coalesce: false });
          setHotkeyToast({
            key: e.key,
            z: targetZ,
            volume: targetVol,
            name:
              selectedBubbleIds.length === 1
                ? bubbles.find((b) => b.id === selectedBubbleIds[0])?.name || 'Track'
                : `${selectedBubbleIds.length} tracks`,
          });
        } else {
          e.preventDefault();
          setHotkeyToast({
            key: e.key,
            z: targetZ,
            volume: targetVol,
            name: 'Select an instrument bubble first',
          });
        }
      }

      // Select All: Ctrl+A / Cmd+A
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        if (!isInput && activeTab === 'sandbox' && bubbles.length > 0) {
          e.preventDefault();
          setSelectedBubbleIds(bubbles.map((b) => b.id));
          setSelectedTimelineRegion(null);
        }
      }

      // Deselect All: Escape
      if (e.key === 'Escape') {
        if (!isInput) {
          if (selectedBubbleIds.length > 0) setSelectedBubbleIds([]);
          setSelectedTimelineRegion(null);
        }
      }

      // Undo: Ctrl+Z / Cmd+Z
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (!isInput) {
          e.preventDefault();
          handleUndo();
        }
      }

      // Redo: Ctrl+Y or Ctrl+Shift+Z / Cmd+Shift+Z
      if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        if (!isInput) {
          e.preventDefault();
          handleRedo();
        }
      }

      // Duplicate Selected Bubble(s): Ctrl+D / Cmd+D
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (!isInput && selectedBubbleIds.length > 0 && activeTab === 'sandbox') {
          e.preventDefault();
          handleDuplicateMultipleBubbles(selectedBubbleIds);
        }
      }

      // Delete Selected Bubble(s) or Arrangement Region: Backspace / Delete
      if (e.key === 'Backspace' || e.key === 'Delete') {
        if (!isInput && activeTab === 'sandbox') {
          // Several timeline blocks selected: delete all of them (not the instruments).
          if (selectedTimelineRegion && timelinePicked.current.length > 1) {
            e.preventDefault();
            requestDeleteTimelineRegions(timelinePicked.current);
            return;
          }
          // If the user has just been interacting with an Arrangement Timeline bubble, delete that timeline region, not the instrument
          if (selectedTimelineRegion) {
            const bubble = bubbles.find((b) => b.id === selectedTimelineRegion.bubbleId);
            const region = bubble?.regions?.find((r) => r.id === selectedTimelineRegion.regionId);
            if (bubble && region) {
              e.preventDefault();
              requestDeleteTimelineRegion(bubble, region);
              return;
            }
          }
          if (selectedBubbleIds.length > 0) {
            e.preventDefault();
            requestDeleteMultipleBubbles(selectedBubbleIds);
          }
        }
      }

      // Media Play / Pause: Spacebar
      if (e.code === 'Space' && !isInput && !onButton) {
        e.preventDefault();
        audioEngine.togglePlay();
      }

      // In review mode, Left/Right step through students (handled by the review bar).
      if (review && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;

      // Media Jump: Left Arrow (-5s), Right Arrow (+5s)
      if (e.key === 'ArrowLeft' && !isInput) {
        e.preventDefault();
        audioEngine.jump(-5);
      }
      if (e.key === 'ArrowRight' && !isInput) {
        e.preventDefault();
        audioEngine.jump(5);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleUndo,
    handleRedo,
    selectedBubbleIds,
    bubbles,
    handleUpdateBubbles,
    activeTab,
    handleDuplicateMultipleBubbles,
    selectedTimelineRegion,
    requestDeleteTimelineRegion,
    requestDeleteTimelineRegions,
    requestDeleteMultipleBubbles,
    review,
    isTourOpen,
  ]);


  // Assignment steps in the tabs (same idea as the other labs' step bar): My 3 Songs, Diagram a Song and Challenges
  // in that order when assigned, then Turn In. "Next" goes to the next unfinished assigned tab after this one, else Turn In.
  const stepInfo = (() => {
    if (!assignment) return null;
    const g = gradeAgainst(assignment, { mySongs: mySongsLive, songResults, challengeScores, challengesTried, explanations });
    const order: { tab: ActiveTab; kind: 'song' | 'diagram' | 'challenge'; label: string }[] = [
      { tab: 'sandbox', kind: 'song', label: 'My 3 Songs' },
      { tab: 'songs', kind: 'diagram', label: 'Diagram a Song' },
      { tab: 'challenges', kind: 'challenge', label: 'Challenges' },
    ];
    const steps: Partial<Record<ActiveTab, { n: number; done: number; total: number }>> = {};
    const list: { tab: ActiveTab; label: string; finished: boolean }[] = [];
    for (const o of order) {
      const parts = g.parts.filter((p) => p.kind === o.kind);
      if (!parts.length) continue;
      // A challenge is done once submitted; songs and diagrams by their score.
      const done =
        o.kind === 'challenge'
          ? assignment.challenges.filter((id) => challengesSubmitted.includes(id)).length
          : parts.filter((p) => p.raw >= 90).length;
      steps[o.tab] = { n: list.length + 1, done, total: parts.length };
      list.push({ tab: o.tab, label: o.label, finished: done >= parts.length });
    }
    steps.grader = { n: list.length + 1, done: 0, total: 0 };
    const here = list.findIndex((s) => s.tab === activeTab);
    const next = list.slice(here + 1).find((s) => !s.finished);
    return { steps, next: next ? { tab: next.tab, label: next.label } : { tab: 'grader' as ActiveTab, label: 'Turn In' }, hereDone: here >= 0 && list[here].finished };
  })();

  const turnInView = (
    <GradeReportView
      theme={theme}
      challengeScores={challengeScores}
      mySongs={mySongsLive}
      onLoadIntoMySong={loadIntoMySong}
      roster={roster}
      onRosterChange={setRoster}
      rosterInput={rosterInput}
      onRosterInputChange={setRosterInput}
      onReviewStudents={startReview}
      explanations={explanations}
      songResults={songResults}
      assignment={assignment}
      challengesTried={challengesTried}
    />
  );

  // On a phone, render the gate (or Turn In alone) instead of the app, so the page stays phone-wide.
  if (phone.gated) {
    return phoneTurnIn ? (
      <div className="ml-app font-sans" style={{ minHeight: '100dvh', width: '100dvw', overflowX: 'hidden' }}>
        <div className="max-w-2xl mx-auto px-3 pt-3">
          <button type="button" className="ml-btn" onClick={() => setPhoneTurnIn(false)}>
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
        </div>
        <div className="pt-2">{turnInView}</div>
      </div>
    ) : (
      <PhoneGate onTurnIn={() => setPhoneTurnIn(true)} onSkip={phone.skip} />
    );
  }

  return (
    <div
      id="visual-mix-lab-app"
      className="ml-app w-screen h-screen flex flex-col overflow-hidden select-none font-sans"
    >
      {/* 1. Persistent Top Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        viewMode={viewMode}
        setViewMode={setViewMode}
        theme={theme}
        setTheme={setTheme}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenTour={() => {
          panelsBeforeTour.current = { palette: isPaletteOpen, inspector: isInspectorOpen, timeline: isTimelineOpen, tab: activeTab };
          setActiveTab('sandbox');
          setIsPaletteOpen(true);
          setIsInspectorOpen(true);
          setIsTimelineOpen(true);
          setIsTourOpen(true);
        }}
        challengesDone={{ done: MIXING_CHALLENGES.filter((c) => challengesSubmitted.includes(c.id)).length, total: MIXING_CHALLENGES.length }}
        steps={stepInfo?.steps ?? null}
      >
        {assignment && stepInfo && activeTab !== 'grader' && (
          // Set apart from the view switcher (Front / Bird's-Eye / 3D) next to it.
          <div className="flex items-center gap-2 mr-1 shrink-0">
          <span className="hidden min-[1500px]:inline truncate max-w-[220px] font-semibold" style={{ color: '#fff', fontSize: 12.5 }} title={assignment.title}>
            {assignment.title}
          </span>
          <button
            id="assignment-next"
            className={`ml-pill inline-flex ${stepInfo.hereDone ? 'animate-pulse motion-reduce:animate-none' : ''}`}
            style={{ background: 'var(--sun)', color: 'var(--ink)', borderColor: 'var(--ink)' }}
            onClick={() => setActiveTab(stepInfo.next.tab)}
            title={`Next: ${stepInfo.next.label}. ${assignment.title}: ${assignmentSummary(assignment)}`}
            aria-label={`Next: ${stepInfo.next.label}`}
          >
            <span className="truncate max-w-[200px] hidden min-[1500px]:inline">Next: {stepInfo.next.label} →</span>
            <span className="min-[1500px]:hidden">Next →</span>
          </button>
          </div>
        )}
      </Header>

      {/* 2. Main Content Area */}
      <main className="flex-1 flex overflow-hidden relative">
        {/* Tab 1: Mix Sandbox */}
        {activeTab === 'sandbox' && (
          <div className="w-full h-full flex gap-2.5 px-3 pb-2.5 overflow-hidden relative">
            {/* Song bar, palette and stage, then the arrangement; the editor runs full height on the right */}
            <div className="flex-1 min-w-0 flex flex-col gap-2.5 overflow-hidden">
            <div className="ml-card-wrap">
            {/* Which of my 3 songs, and what song it is */}
            {review ? (
              <MySongsBar
                songs={review.songs.map((s, i) => (i === review.song ? { ...s, bubbles: reviewBubbles } : s))}
                active={review.song}
                onSelect={pickReviewSong}
                onLoadVideo={() => {
                  const id = review.songs[review.song]?.youtubeId;
                  if (id) audioEngine.loadYouTubeVideo(id);
                }}
                loadedYouTubeId={audioSource.youtubeId}
                theme={theme}
              />
            ) : (
              <MySongsBar
                songs={mySongsLive}
                active={activeSong}
                assignedSongs={assignment ? assignment.mySongs : null}
                onSelect={selectMySong}
                onChangeInfo={updateMySongInfo}
                onLoadVideo={(pasted) => {
                  const id = pasted ?? mySongs[activeSong]?.youtubeId;
                  if (id) audioEngine.loadYouTubeVideo(id);
                }}
                loadedYouTubeId={audioSource.youtubeId}
                youtubeStatus={audioSource.youtubeStatus}
                loadedFile={audioSource.file}
                onLoadFile={(file) => audioEngine.loadAudioFile(file)}
                onUseLoadedFile={adoptLoadedFile}
                theme={theme}
              />
            )}
            </div>
            {/* Palette + Stage */}
            <div className="ml-card flex-1 min-h-0 flex overflow-hidden relative">
              {/* Collapsible Instrument Palette */}
              <Palette
                onAddBubble={handleAddBubble}
                isOpen={isPaletteOpen}
                onToggleOpen={() => setIsPaletteOpen(!isPaletteOpen)}
                onLoadPresetTemplate={handleLoadPresetTemplate}
                theme={theme}
              />

              {/* Mix Diagram Stage (Dominates Viewport) */}
              <div className="flex-1 w-full h-full relative overflow-hidden">
                <Stage3D
                  bubbles={bubbles}
                  selectedId={selectedBubbleId}
                  selectedIds={selectedBubbleIds}
                  onSelectBubble={(id, isMulti) => {
                    setSelectedTimelineRegion(null);
                    if (!id) {
                      setSelectedBubbleIds([]);
                    } else if (isMulti) {
                      setSelectedBubbleIds((prev) =>
                        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                      );
                    } else {
                      setSelectedBubbleIds([id]);
                    }
                  }}
                  onSelectMultiple={(ids) => {
                    setSelectedTimelineRegion(null);
                    setSelectedBubbleIds(ids);
                  }}
                  onUpdateBubble={handleUpdateBubble}
                  onUpdateBubbles={handleUpdateBubbles}
                  onDuplicateBubble={handleDuplicateBubble}
                  onDuplicateBubbles={handleDuplicateMultipleBubbles}
                  onDeleteBubble={requestDeleteBubble}
                  onDeleteBubbles={requestDeleteMultipleBubbles}
                  onAddBubble={handleAddBubble}
                  viewMode={viewMode}
                  theme={theme}
                  currentTime={currentTime}
                />
              </div>
            </div>
            <div className="ml-card-wrap">
            {/* DAW Arrangement Timeline Drawer */}
            <Timeline
              bubbles={bubbles}
              selectedId={selectedBubbleId}
              selectedRegion={selectedTimelineRegion}
              onSelectBubble={(id) => {
                setSelectedBubbleIds(id ? [id] : []);
                setSelectedTimelineRegion(null);
              }}
              onSelectRegion={(reg) => setSelectedTimelineRegion(reg)}
              onRequestDeleteRegion={requestDeleteTimelineRegion}
              onRequestDeleteRegions={requestDeleteTimelineRegions}
              onPickedChange={setTimelinePicked}
              onUpdateBubble={handleUpdateBubble}
              onUpdateBubbles={handleUpdateBubbles}
              onAddBubble={handleAddBubble}
              currentTime={currentTime}
              songDuration={songDuration}
              onSeek={(s) => audioEngine.seek(s)}
              isOpen={isTimelineOpen}
              onToggleOpen={() => setIsTimelineOpen(!isTimelineOpen)}
              theme={theme}
            />
            </div>
            </div>

              {/* Collapsible Track Inspector */}
              <Inspector
                selectedBubble={selectedBubble}
                selectedBubbles={selectedBubbles}
                onUpdateBubble={handleUpdateBubble}
                onUpdateBubbles={handleUpdateBubbles}
                onDuplicateBubble={handleDuplicateBubble}
                onDuplicateBubbles={handleDuplicateMultipleBubbles}
                onDeleteBubble={requestDeleteBubble}
                onDeleteBubbles={requestDeleteMultipleBubbles}
                onSelectBubble={(id) => {
                  setSelectedBubbleIds(id ? [id] : []);
                  setSelectedTimelineRegion(null);
                }}
                onSelectMultiple={(ids) => {
                  setSelectedBubbleIds(ids);
                  setSelectedTimelineRegion(null);
                }}
                isOpen={isInspectorOpen}
                onToggleOpen={() => setIsInspectorOpen(!isInspectorOpen)}
                theme={theme}
              />

          </div>
        )}

        {/* Tab 2: Mixing Challenges */}
        {activeTab === 'challenges' && (
          <ChallengesView
            viewMode={viewMode}
            theme={theme}
            currentTime={currentTime}
            challengeScores={challengeScores}
            onUpdateScore={(id, passed) => {
              setChallengeScores((prev) => ({
                ...prev,
                [id]: passed,
              }));
              setChallengesTried((prev) => (prev.includes(id) ? prev : [...prev, id]));
            }}
            onSubmitted={(id) => setChallengesSubmitted((prev) => (prev.includes(id) ? prev : [...prev, id]))}
            explanations={explanations}
            onExplanationChange={(id, text) => setExplanations((prev) => ({ ...prev, [id]: text }))}
            assigned={assignment ? assignment.challenges : null}
            explainRequired={assignment ? assignment.explain : true}
          />
        )}

        {/* Tab 3: Multitrack Reference Examples */}
        {activeTab === 'examples' && (
          <ExamplesView
            viewMode={viewMode}
            theme={theme}
            currentTime={currentTime}
          />
        )}

        {/* Tab 4: Diagram a Song (ear training against the example diagrams) */}
        {activeTab === 'songs' && (
          <DiagramSongView
            viewMode={viewMode}
            theme={theme}
            currentTime={currentTime}
            results={songResults}
            onReveal={handleSongReveal}
            loadedYouTubeId={audioSource.youtubeId}
            youtubeStatus={audioSource.youtubeStatus}
            songDuration={songDuration}
            assigned={assignment ? assignment.diagramSongs : null}
          />
        )}

        {/* Tab 4: Grade Report & Batch Roster Grader */}
        {activeTab === 'grader' && turnInView}
      </main>

      {/* Docked YouTube Embed Player */}
      <YouTubeEmbed
        youtubeId={audioSource.youtubeId}
        videoTitle={audioSource.name}
        songSearchTerm={(() => {
          const song = mySongs[activeSong];
          return song && song.youtubeId === audioSource.youtubeId
            ? [song.title, song.artist].map((x) => x.trim()).filter(Boolean).join(' ')
            : '';
        })()}
        isPlaying={isPlaying}
        onUnload={() => audioEngine.unloadCurrentMedia()}
        isExpanded={isYouTubeExpanded}
        onToggleExpand={() => setIsYouTubeExpanded((prev) => !prev)}
      />

      {/* 3. Docked Bottom Media Scrubber (every tab but Turn In, where there's nothing to play along to) */}
      <div className={`px-3 pb-2.5 shrink-0 ${activeTab === 'grader' ? 'hidden' : ''}`}><div className="ml-card-wrap">
      <MediaScrubber
        isPlaying={isPlaying}
        onTogglePlay={() => audioEngine.togglePlay()}
        currentTime={currentTime}
        songDuration={songDuration}
        onSeek={(s) => audioEngine.seek(s)}
        onJump={(delta) => audioEngine.jump(delta)}
        onLoadLocalAudio={(file) => audioEngine.loadAudioFile(file)}
        onLoadYouTube={(urlOrId) => !!audioEngine.loadYouTubeVideo(urlOrId)}
        onUnloadMedia={() => audioEngine.unloadCurrentMedia()}
        sourceType={audioSource.type}
        sourceName={audioSource.name}
        youtubeStatus={audioSource.youtubeStatus}
        hideLoaders={activeTab === 'sandbox'}
        isYouTubeExpanded={isYouTubeExpanded}
        onToggleExpandYouTube={() => setIsYouTubeExpanded((prev) => !prev)}
        theme={theme}
      />
      </div></div>

      {/* Teacher review bar: who you're looking at, their scores, previous/next */}
      {review && activeTab === 'sandbox' && (
        <ReviewBar
          theme={theme}
          row={review.rows[review.index]}
          position={review.index}
          total={review.rows.length}
          onPrev={() => stepReview(-1)}
          onNext={() => stepReview(1)}
          onBackToList={() => exitReview(true)}
          onExit={() => exitReview(false)}
        />
      )}

      {/* Depth Hotkey Notification HUD Toast */}
      {hotkeyToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-all duration-200 animate-in fade-in slide-in-from-top-2">
          <div className="bg-slate-950/95 text-slate-100 border border-sky-500/50 shadow-[0_0_24px_rgba(56,189,248,0.4)] px-4 py-2.5 rounded-xl backdrop-blur-md flex items-center gap-3 font-mono text-xs">
            <span className="w-6 h-6 rounded-md bg-sky-500/20 text-sky-400 font-bold flex items-center justify-center border border-sky-500/40 text-sm">
              {hotkeyToast.key}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-white">{hotkeyToast.name}</span>
                <span className="text-[11px] text-sky-400 font-bold">· Depth: {hotkeyToast.z}%</span>
                <span className="text-[11px] text-amber-400 font-bold">· Vol: {hotkeyToast.volume}%</span>
              </div>
              <div className="text-[10px] text-slate-400">
                {hotkeyToast.z === 0
                  ? 'Foreground Position (0% Z · 100% Vol)'
                  : hotkeyToast.z === 100
                  ? 'Deep Wall Position (100% Z · 0% Vol)'
                  : `Z-Mix Plane: ${hotkeyToast.z}%`}
              </div>
            </div>
          </div>
        </div>
      )}

      {assignment && showWelcome && (
        <AssignmentWelcome
          assignment={assignment}
          onStart={(tab) => {
            setActiveTab(tab);
            setShowWelcome(false);
          }}
          onClose={() => setShowWelcome(false)}
        />
      )}

      {/* Guided Walkthrough Tour Modal */}
      <QuickTourModal
        isOpen={isTourOpen}
        onClose={() => {
          setIsTourOpen(false);
          const before = panelsBeforeTour.current;
          if (before) {
            setIsPaletteOpen(before.palette);
            setIsInspectorOpen(before.inspector);
            setIsTimelineOpen(before.timeline);
            // The tour shows My 3 Songs; afterwards, go back to the tab it was opened from.
            setActiveTab(before.tab);
            panelsBeforeTour.current = null;
          }
        }}
      />

      {/* Confirmation Modal for Instrument & Arrangement Region Deletion */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteConfirmState)}
        state={deleteConfirmState}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteConfirmState(null)}
        theme={theme}
      />
    </div>
  );
}
