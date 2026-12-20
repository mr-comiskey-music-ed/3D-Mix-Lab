import React, { useState, useEffect, useRef } from 'react';
import { EXAMPLE_TRACKS } from '../data/examples';
import { SoundBubble, ViewMode, ThemeMode, ExampleTrack } from '../types';
import { Stage3D } from './Stage3D';
import { panWord, freqWord, depthWord, widthWord, rangeWord, distWord, verbWord } from './Inspector';

import { audioEngine } from '../utils/audioEngine';
import { ConfirmDeleteModal, ConfirmDeleteState } from './ConfirmDeleteModal';
import {
  Layers,
  Volume2,
  VolumeX,
  Info,
  Music2,
  Save,
  Download,
  Copy,
  Check,
  RotateCcw,
  Plus,
  Trash2,
  Edit3,
  Eye,
  Youtube,
  Upload,
  Sliders,
  ExternalLink,
  Play,
  Pause,
  Radio,
  FileCode2,
  Sparkles
} from 'lucide-react';

interface ExamplesViewProps {
  viewMode: ViewMode;
  theme: ThemeMode;
  currentTime: number;
  /** Called when a song's diagram is shown (it's the answer key for "Diagram a Song"). */
  onViewAnswer?: (songId: string) => void;
}

export const ExamplesView: React.FC<ExamplesViewProps> = ({
  viewMode,
  theme,
  currentTime,
  onViewAnswer,
}) => {
  // Master list of tracks (editable in memory)
  const [tracks, setTracks] = useState<ExampleTrack[]>(() =>
    JSON.parse(JSON.stringify(EXAMPLE_TRACKS))
  );
  const [activeTrackIdx, setActiveTrackIdx] = useState(0);

  // Edit Mode toggle: 'view' (clean read-only playback) vs 'edit' (interactive drag & tune)
  const [isEditMode, setIsEditMode] = useState(false);

  // Active selected stem inside the current diagram
  const [selectedBubbleId, setSelectedBubbleId] = useState<string | null>(null);

  // Sidebar navigation tabs
  const [sidebarTab, setSidebarTab] = useState<'stems' | 'inspector' | 'track_audio'>('stems');

  // Persistence status state
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Audio Engine tracking
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeTrack = tracks[activeTrackIdx] || tracks[0];
  const bubbles = activeTrack.bubbles;

  // Let the app know this song's answer diagram has been seen
  useEffect(() => {
    if (activeTrack?.id) onViewAnswer?.(activeTrack.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTrack?.id]);

  // Track audio engine state
  useEffect(() => {
    const unsub = audioEngine.subscribe((_time, playing) => {
      setIsPlayingAudio(playing);
    });
    return () => unsub();
  }, []);

  // When switching tracks
  const handleSelectTrack = (idx: number) => {
    setActiveTrackIdx(idx);
    setSelectedBubbleId(null);
    if (sidebarTab === 'inspector') {
      setSidebarTab('stems');
    }
  };

  // Helper to update active track's bubbles
  const updateCurrentBubbles = (newBubbles: SoundBubble[]) => {
    setTracks((prev) => {
      const updated = [...prev];
      updated[activeTrackIdx] = {
        ...updated[activeTrackIdx],
        bubbles: newBubbles,
      };
      return updated;
    });
    setHasUnsavedChanges(true);
    setSaveStatus('idle');
  };

  // Helper to update active track metadata (title, genre, bpm, description, audioUrl, youtubeId)
  const updateCurrentTrackMeta = (updates: Partial<ExampleTrack>) => {
    setTracks((prev) => {
      const updated = [...prev];
      updated[activeTrackIdx] = {
        ...updated[activeTrackIdx],
        ...updates,
      };
      return updated;
    });
    setHasUnsavedChanges(true);
    setSaveStatus('idle');
  };

  // Stem interaction handlers
  const handleSelectBubble = (id: string | null) => {
    setSelectedBubbleId(id);
    if (id && sidebarTab === 'stems') {
      setSidebarTab('inspector');
    }
  };

  const handleUpdateBubble = (updated: SoundBubble) => {
    const nextBubbles = bubbles.map((b) => (b.id === updated.id ? updated : b));
    updateCurrentBubbles(nextBubbles);
  };

  const [deleteConfirmState, setDeleteConfirmState] = useState<ConfirmDeleteState | null>(null);

  const handleDuplicateBubble = (id: string) => {
    const target = bubbles.find((b) => b.id === id);
    if (!target) return;
    const duplicated: SoundBubble = {
      ...JSON.parse(JSON.stringify(target)),
      id: `stem-${Date.now()}`,
      name: target.name,
      x: Math.min(100, Math.max(-100, target.x + 12)),
      z: Math.min(100, target.z + 5),
    };
    updateCurrentBubbles([...bubbles, duplicated]);
    setSelectedBubbleId(duplicated.id);
  };

  const requestDeleteBubble = (id: string) => {
    const target = bubbles.find((b) => b.id === id);
    if (!target) return;
    setDeleteConfirmState({
      type: 'instrument',
      bubbleId: target.id,
      bubbleName: target.name,
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteConfirmState) return;
    // Examples only deletes whole instruments (one, or several at once).
    const ids =
      deleteConfirmState.type === 'multiple-instruments'
        ? deleteConfirmState.bubbleIds
        : deleteConfirmState.type === 'instrument'
        ? [deleteConfirmState.bubbleId]
        : [];
    if (!ids.length) {
      setDeleteConfirmState(null);
      return;
    }
    updateCurrentBubbles(bubbles.filter((b) => !ids.includes(b.id)));
    if (selectedBubbleId && ids.includes(selectedBubbleId)) {
      setSelectedBubbleId(null);
      setSidebarTab('stems');
    }
    setDeleteConfirmState(null);
  };

  const handleAddStem = () => {
    const newStem: SoundBubble = {
      id: `stem-${Date.now()}`,
      name: 'New Track Stem',
      category: 'keys_synth',
      color: '#06b6d4',
      x: 0,
      y: 50,
      z: 25,
      width: 40,
      height: 35,
      volume: 80,
      saturation: 10,
      reverb: 15,
      compression: 60,
      notes: '',
      regions: [{ id: `r-${Date.now()}`, start: 0, end: 180 }],
      solo: false,
      mute: false,
    };
    updateCurrentBubbles([...bubbles, newStem]);
    setSelectedBubbleId(newStem.id);
    setSidebarTab('inspector');
  };

  const handleToggleSolo = (bubbleId: string) => {
    const nextBubbles = bubbles.map((b) =>
      b.id === bubbleId ? { ...b, solo: !b.solo } : b
    );
    updateCurrentBubbles(nextBubbles);
  };

  const handleToggleMute = (bubbleId: string) => {
    const nextBubbles = bubbles.map((b) =>
      b.id === bubbleId ? { ...b, mute: !b.mute } : b
    );
    updateCurrentBubbles(nextBubbles);
  };

  const handleClearSolos = () => {
    updateCurrentBubbles(bubbles.map((b) => ({ ...b, solo: false })));
  };

  const handleClearMutes = () => {
    updateCurrentBubbles(bubbles.map((b) => ({ ...b, mute: false })));
  };

  // Add a brand-new Example Diagram
  const handleCreateNewExample = () => {
    const newExample: ExampleTrack = {
      id: `example-${Date.now()}`,
      title: 'Custom Production Diagram',
      genre: 'Alternative / Custom',
      bpm: 120,
      description: 'Custom reference diagram created in 3D Mix Lab.',
      bubbles: [
        {
          id: `ex-${Date.now()}-kick`,
          name: 'Kick Drum',
          category: 'drums',
          color: '#ef4444',
          x: 0,
          y: 20,
          z: 12,
          width: 32,
          height: 30,
          volume: 85,
          saturation: 15,
          reverb: 5,
          compression: 80,
          notes: 'Anchor punch in dead center.',
          regions: [{ id: 'r1', start: 0, end: 180 }],
        },
        {
          id: `ex-${Date.now()}-bass`,
          name: 'Bass Foundation',
          category: 'bass',
          color: '#8b5cf6',
          x: 0,
          y: 25,
          z: 14,
          width: 30,
          height: 32,
          volume: 86,
          saturation: 20,
          reverb: 5,
          compression: 85,
          notes: 'Deep low groove foundation.',
          regions: [{ id: 'r2', start: 0, end: 180 }],
        },
        {
          id: `ex-${Date.now()}-vocal`,
          name: 'Lead Vocal',
          category: 'vocals',
          color: '#ec4899',
          x: 0,
          y: 60,
          z: 8,
          width: 44,
          height: 44,
          volume: 90,
          saturation: 20,
          reverb: 18,
          compression: 80,
          notes: 'Lead focus upfront.',
          regions: [{ id: 'r3', start: 0, end: 180 }],
        },
      ],
    };
    const nextTracks = [...tracks, newExample];
    setTracks(nextTracks);
    setActiveTrackIdx(nextTracks.length - 1);
    setIsEditMode(true);
    setHasUnsavedChanges(true);
  };

  // Revert track to file version
  const handleRevertChanges = () => {
    if (confirm('Discard your unsaved modifications and revert back to the file version of examples.ts?')) {
      setTracks(JSON.parse(JSON.stringify(EXAMPLE_TRACKS)));
      setHasUnsavedChanges(false);
      setSaveStatus('idle');
      setStatusMessage('Reverted back to file version.');
      setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  // --- AUDIO ENGINE INTEGRATION ---
  const handleLoadTrackAudio = () => {
    if (activeTrack.youtubeId) {
      audioEngine.loadYouTubeVideo(activeTrack.youtubeId);
      setStatusMessage(`Loaded YouTube audio: ${activeTrack.youtubeId}`);
      setTimeout(() => setStatusMessage(null), 3500);
      return;
    }
    if (activeTrack.audioUrl) {
      audioEngine.loadAudioUrl(activeTrack.audioUrl, activeTrack.title);
      setStatusMessage(`Loaded remote audio: ${activeTrack.title}`);
      setTimeout(() => setStatusMessage(null), 3500);
      return;
    }
    // If neither exists, trigger file input
    fileInputRef.current?.click();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    audioEngine.loadAudioFile(file);
    setStatusMessage(`Loaded local audio stem: ${file.name}`);
    setTimeout(() => setStatusMessage(null), 3500);
  };

  const handleTogglePlayAudio = () => {
    audioEngine.togglePlay();
  };

  // --- SAVE DIRECTLY TO examples.ts ---
  const handleSaveToExamplesFile = async () => {
    setSaveStatus('saving');
    setStatusMessage('Saving diagrams to src/data/examples.ts...');

    try {
      const response = await fetch('/api/save-examples', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tracks }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Server responded with ${response.status}`);
      }

      setSaveStatus('saved');
      setHasUnsavedChanges(false);
      setStatusMessage('Saved to src/data/examples.ts successfully!');
      setTimeout(() => {
        setSaveStatus('idle');
        setStatusMessage(null);
      }, 4000);
    } catch (err: any) {
      console.warn('Direct file save encountered issue, offering export options:', err);
      setSaveStatus('error');
      setStatusMessage(`Could not save automatically: ${err.message}. You can download the file or copy code.`);
    }
  };

  // Generate clean TypeScript representation of current tracks
  const generateTypeScriptContent = () => {
    return `import { ExampleTrack } from '../types';\n\nexport const EXAMPLE_TRACKS: ExampleTrack[] = ${JSON.stringify(
      tracks,
      null,
      2
    )};\n`;
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(generateTypeScriptContent());
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      alert('Clipboard access denied. Please download the file instead.');
    }
  };

  const handleDownloadFile = () => {
    const content = generateTypeScriptContent();
    const blob = new Blob([content], { type: 'text/typescript;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'examples.ts';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const anySolo = bubbles.some((b) => b.solo);
  const selectedBubble = bubbles.find((b) => b.id === selectedBubbleId);

  const facts = (b: SoundBubble): [string, string][] => [
    ['Pan', panWord(b.x)],
    ['Frequency', freqWord(b.y)],
    ['Depth', depthWord(b.z)],
    ['Width', widthWord(b.width)],
    ['Frequency range', rangeWord(b.height)],
    ['Distortion', distWord(b.saturation)],
    ['Reverb', verbWord(b.reverb)],
  ];

  return (
    <div id="examples-view" className="w-full h-full flex gap-2.5 px-3 pb-2.5 overflow-hidden select-none">
      <input ref={fileInputRef} type="file" accept="audio/*" className="hidden" onChange={handleFileUpload} />

      <div className="flex-1 min-w-0 flex flex-col gap-2.5 overflow-hidden">
        {/* Example picker + listen */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar" role="group" aria-label="Examples">
            {tracks.map((track, idx) => (
              <button
                key={track.id}
                onClick={() => handleSelectTrack(idx)}
                className={`ml-pill ${activeTrackIdx === idx ? 'on' : ''}`}
                aria-pressed={activeTrackIdx === idx}
              >
                ♫ {track.title.split(' (')[0]}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={handleLoadTrackAudio} className="ml-pill" title={activeTrack.youtubeId || activeTrack.audioUrl ? 'Load this example\'s audio' : 'Pick an audio file from your computer'}>
              {activeTrack.youtubeId ? <Youtube className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
              <span>Load audio</span>
            </button>
            <button onClick={handleTogglePlayAudio} className="ml-pill on" title={isPlayingAudio ? 'Pause' : 'Play'}>
              {isPlayingAudio ? <Pause className="w-3.5 h-3.5" fill="currentColor" /> : <Play className="w-3.5 h-3.5" fill="currentColor" />}
              <span>{isPlayingAudio ? 'Pause' : 'Play'}</span>
            </button>
          </div>
        </div>

        {statusMessage && (
          <div className="ml-nudge flex items-center justify-between shrink-0">
            <span>{statusMessage}</span>
            <button onClick={() => setStatusMessage(null)} className="ml-link text-[12px]">Dismiss</button>
          </div>
        )}

        <div className="ml-card flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="px-4 pt-3 pb-2.5 shrink-0" style={{ borderBottom: '2px solid var(--ink)' }}>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="ml-display" style={{ fontSize: 16 }}>{activeTrack.title}</h2>
              <span className="ml-chip" style={{ padding: '0 8px', fontSize: 11 }}>{activeTrack.genre}</span>
              <span className="ml-chip" style={{ padding: '0 8px', fontSize: 11 }}>{activeTrack.bpm} BPM</span>
            </div>
            <p className="mt-1 line-clamp-2" style={{ fontSize: 13 }}>{activeTrack.description}</p>
          </div>
          <div className="flex-1 min-h-0 w-full">
            <Stage3D
              bubbles={bubbles}
              selectedId={selectedBubbleId}
              onSelectBubble={handleSelectBubble}
              onUpdateBubble={handleUpdateBubble}
              onDuplicateBubble={handleDuplicateBubble}
              onDeleteBubble={requestDeleteBubble}
              viewMode={viewMode}
              theme={theme}
              currentTime={currentTime}
              readOnly={!isEditMode}
              onToggleSolo={handleToggleSolo}
              onToggleMute={handleToggleMute}
            />
          </div>
        </div>
      </div>

      {/* Sounds list + the selected sound */}
      <aside className="ml-card w-80 shrink-0 h-full flex flex-col overflow-hidden" style={{ padding: '14px 16px', gap: 10 }}>
        <div className="flex items-center justify-between">
          <h3 className="ml-display" style={{ fontSize: 15 }}>Sounds <span className="ml-muted" style={{ fontSize: 12 }}>({bubbles.length})</span></h3>
          <div className="flex items-center gap-1.5">
            {anySolo && <button onClick={handleClearSolos} className="ml-btn" style={{ padding: '1px 9px', fontSize: 11.5 }}>Clear solos</button>}
            {bubbles.some((b) => b.mute) && <button onClick={handleClearMutes} className="ml-btn" style={{ padding: '1px 9px', fontSize: 11.5 }}>Clear mutes</button>}
          </div>
        </div>
        <p className="ml-muted" style={{ fontSize: 12, marginTop: -6 }}>S plays one sound by itself. M mutes it.</p>

        <div className="flex-1 min-h-0 overflow-y-auto grid content-start gap-1.5 pr-0.5">
          {bubbles.map((b) => {
            const sel = selectedBubbleId === b.id;
            return (
              <div key={b.id} className="ml-inst" style={sel ? { background: 'var(--tint)', borderWidth: 2.5 } : undefined}>
                <div className="flex items-center justify-between gap-2 cursor-pointer" onClick={() => handleSelectBubble(sel ? null : b.id)}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: b.color, border: '1.5px solid var(--ink)' }} />
                    <span className="font-semibold text-[12.5px] truncate">{b.name}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleSolo(b.id);
                      }}
                      title={b.solo ? 'Stop soloing' : 'Solo: hear only this sound'}
                      aria-pressed={!!b.solo}
                      className="ml-sm"
                      style={b.solo ? { background: 'var(--sun)' } : undefined}
                    >
                      S
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleMute(b.id);
                      }}
                      title={b.mute ? 'Unmute' : 'Mute this sound'}
                      aria-pressed={!!b.mute}
                      className="ml-sm"
                      style={b.mute ? { background: 'var(--ink)', color: '#fff' } : undefined}
                    >
                      M
                    </button>
                  </div>
                </div>
                {sel && (
                  <div className="mt-2 grid gap-0.5" style={{ fontSize: 12 }}>
                    {facts(b).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2">
                        <span className="ml-muted">{k}</span>
                        <b style={{ color: 'var(--cobalt)' }}>{v}</b>
                      </div>
                    ))}
                    {b.notes && <p className="mt-1.5" style={{ fontSize: 12 }}>{b.notes}</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="ml-nudge shrink-0">
          <b>What to notice:</b> the kick and bass stay centered and up front, while pads and strings sit wider and further back, wrapping around the lead vocal without clashing.
        </div>
      </aside>

      <ConfirmDeleteModal
        isOpen={Boolean(deleteConfirmState)}
        state={deleteConfirmState}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteConfirmState(null)}
        theme={theme}
      />
    </div>
  );
};
