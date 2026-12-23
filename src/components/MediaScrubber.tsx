import React, { useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Upload,
  Youtube,
  Volume2,
  X,
  Radio,
  FileAudio,
  Minimize2,
  Maximize2,
  AlertTriangle,
} from 'lucide-react';
import { AudioSourceType, YouTubeStatus, extractYouTubeId, audioEngine } from '../utils/audioEngine';
import { ThemeMode } from '../types';

interface MediaScrubberProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  currentTime: number;
  songDuration: number;
  onSeek: (seconds: number) => void;
  onJump: (delta: number) => void;
  onLoadLocalAudio: (file: File) => void;
  onLoadYouTube: (urlOrId: string) => boolean;
  onUnloadMedia: () => void;
  sourceType: AudioSourceType;
  sourceName: string | null;
  /** For a YouTube song: loading, ready or failed. */
  youtubeStatus?: YouTubeStatus | null;
  /** Hide the audio-file / YouTube buttons (My 3 Songs loads songs from its own toolbar). */
  hideLoaders?: boolean;
  isYouTubeExpanded?: boolean;
  onToggleExpandYouTube?: () => void;
  theme?: ThemeMode;
}

export const MediaScrubber: React.FC<MediaScrubberProps> = ({
  isPlaying,
  onTogglePlay,
  currentTime,
  songDuration,
  onSeek,
  onJump,
  onLoadLocalAudio,
  onLoadYouTube,
  onUnloadMedia,
  sourceType,
  sourceName,
  youtubeStatus = null,
  hideLoaders,
  isYouTubeExpanded = false,
  onToggleExpandYouTube,
  theme = 'dark',
}) => {
  const scrubBarRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showYoutubeModal, setShowYoutubeModal] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [youtubeError, setYoutubeError] = useState<string | null>(null);

  const formatTime = (sec: number) => {
    const sInt = Math.max(0, Math.floor(sec));
    const m = Math.floor(sInt / 60);
    const s = sInt % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Click or drag along the bar to move through the song.
  const seekTo = (clientX: number) => {
    if (!scrubBarRef.current) return;
    const rect = scrubBarRef.current.getBoundingClientRect();
    onSeek(Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * songDuration);
  };
  const scrubHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      audioEngine.beginScrub();
      seekTo(e.clientX);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) seekTo(e.clientX);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      audioEngine.endScrub();
    },
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onLoadLocalAudio(file);
    }
  };

  const handleYoutubeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setYoutubeError(null);
    const parsedId = extractYouTubeId(youtubeUrl);
    if (!parsedId) {
      setYoutubeError('Invalid YouTube URL or ID. Please check the link.');
      return;
    }

    const success = onLoadYouTube(youtubeUrl);
    if (success) {
      setShowYoutubeModal(false);
      setYoutubeUrl('');
    } else {
      setYoutubeError('Could not initialize YouTube player with that video.');
    }
  };

  // Until YouTube sends the video's title, the engine only knows its ID: show what's happening instead.
  const ytLabel =
    youtubeStatus === 'error'
      ? "YouTube didn't load this video"
      : !sourceName || /^YouTube: [\w-]{11}$/.test(sourceName)
        ? youtubeStatus === 'loading' ? 'Loading YouTube song…' : 'YouTube song'
        : sourceName.replace(/^YouTube:\s*/, '');
  const progressPct =
    songDuration > 0
      ? Math.max(0, Math.min(100, (currentTime / songDuration) * 100))
      : 0;

  return (
    <div id="docked-media-scrubber" className="w-full shrink-0 z-30 select-none flex flex-col bg-white" style={{ color: 'var(--ink)' }}>
      <div className="h-12 px-3 flex items-center justify-between gap-3">
        {/* Left: what's playing + load buttons */}
        <div className="flex items-center gap-2 min-w-0">
          {sourceType === 'youtube' ? (
            <div className="ml-chip">
              {youtubeStatus === 'error' ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--danger)' }} />
              ) : (
                <Youtube className="w-3.5 h-3.5 shrink-0" style={{ color: '#e11d48' }} />
              )}
              <span
                className="truncate max-w-[130px] sm:max-w-[200px]"
                style={youtubeStatus === 'error' ? { color: 'var(--danger)' } : undefined}
                title={youtubeStatus === 'error' ? "YouTube didn't load this video here. It may be blocked at school: use an MP3 instead." : ytLabel}
              >
                {ytLabel}
              </span>
              {youtubeStatus === 'ready' && <span className="ml-muted hidden md:inline">{isPlaying ? 'Playing' : 'Paused'}</span>}
              <button onClick={onToggleExpandYouTube} className="ml-btn" style={{ padding: '1px 9px', fontSize: 11.5 }}
                title={isYouTubeExpanded ? 'Hide the video' : 'Show the video'}>
                {isYouTubeExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                {isYouTubeExpanded ? 'Hide video' : 'Video'}
              </button>
              <button onClick={onUnloadMedia} title="Remove this song" aria-label="Remove this song" className="ml-x">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : sourceType === 'audio' ? (
            <div className="ml-chip">
              <FileAudio className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand)' }} />
              <span className="truncate max-w-[160px] sm:max-w-[220px]">{sourceName || 'Audio file'}</span>
              <button onClick={onUnloadMedia} title="Remove this audio file" aria-label="Remove this audio file" className="ml-x">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <span className="ml-muted hidden md:inline" style={{ fontSize: 12 }}>
              {hideLoaders ? 'No song loaded yet. Paste a YouTube link or use an MP3 above.' : 'No song loaded. Use an MP3 or a YouTube link to play along.'}
            </span>
          )}

          {!hideLoaders && (<>
          <button onClick={() => fileInputRef.current?.click()} title="Load an .mp3 or .wav file" className="ml-btn">
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Use an MP3</span>
          </button>
          <input ref={fileInputRef} type="file" accept="audio/*" onChange={handleFileChange} className="hidden" />
          <button
            onClick={() => {
              setYoutubeError(null);
              setShowYoutubeModal(true);
            }}
            title="Play along with a YouTube video"
            className="ml-btn"
          >
            <Youtube className="w-3.5 h-3.5" style={{ color: '#e11d48' }} />
            <span className="hidden sm:inline">YouTube</span>
          </button>
          </>)}
        </div>

        {/* Center: transport */}
        <div className="flex items-center gap-2">
          <button onClick={() => onJump(-5)} title="Back 5 seconds (Left Arrow)" aria-label="Back 5 seconds" className="ml-icon-btn" style={{ borderRadius: 999 }}>
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            id="btn-media-play-pause"
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause (Spacebar)' : 'Play (Spacebar)'}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className={`ml-play ${sourceType === 'none' ? 'is-idle' : ''}`}
          >
            {isPlaying ? <Pause className="w-4 h-4" fill="currentColor" /> : <Play className="w-4 h-4 ml-0.5" fill="currentColor" />}
          </button>
          <button onClick={() => onJump(5)} title="Forward 5 seconds (Right Arrow)" aria-label="Forward 5 seconds" className="ml-icon-btn" style={{ borderRadius: 999 }}>
            <RotateCw className="w-4 h-4" />
          </button>
        </div>

        {/* Right: time */}
        <div className="flex items-center gap-1.5 text-xs tabular-nums" style={{ minWidth: 90, justifyContent: 'flex-end' }}>
          <b className="ml-display" style={{ fontSize: 13 }}>{formatTime(currentTime)}</b>
          {/* No song yet: no length to show (the 3:30 is only a placeholder). */}
          <span className="ml-muted">/ {sourceType === 'none' ? '–:––' : formatTime(songDuration)}</span>
        </div>
      </div>

      {/* Scrub bar */}
      <div
        ref={scrubBarRef}
        {...scrubHandlers}
        onPointerCancel={scrubHandlers.onPointerUp}
        className="w-full cursor-pointer touch-none relative group"
        style={{ height: 10, background: '#e9ebf3', borderTop: '2px solid var(--ink)' }}
        role="slider"
        aria-label="Song position"
        aria-valuemin={0}
        aria-valuemax={Math.round(songDuration)}
        aria-valuenow={Math.round(currentTime)}
      >
        <div className="h-full relative" style={{ width: `${progressPct}%`, background: 'var(--brand)' }}>
          <div className="absolute -right-1.5 -top-1 w-3 h-3.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity" style={{ background: 'var(--sun)', border: '2px solid var(--ink)' }} />
        </div>
      </div>

      {/* YouTube URL Attachment Modal */}
      {showYoutubeModal && (
        <div className="ml-scrim">
          <div className="ml-card ml-modal w-full max-w-md">
            <div className="flex items-center justify-between mb-2">
              <h3 className="ml-display flex items-center gap-2" style={{ fontSize: 16 }}>
                <Youtube className="w-4 h-4" style={{ color: '#e11d48' }} />
                <span>Play along with YouTube</span>
              </h3>
              <button onClick={() => setShowYoutubeModal(false)} className="ml-icon-btn" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="ml-muted mb-4" style={{ fontSize: 13 }}>
              Paste a YouTube link. The timeline and play button will follow the video.
            </p>

            <form onSubmit={handleYoutubeSubmit} className="space-y-3">
              <div>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="https://www.youtube.com/watch?v=... or Video ID"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  className="ml-input w-full"
                />
                {youtubeError && (
                  <p className="mt-1.5" style={{ fontSize: 12, color: '#c0264f' }}>
                    {youtubeError}
                  </p>
                )}
              </div>

              <p className="ml-muted" style={{ fontSize: 11.5 }}>Works with youtube.com, youtu.be and music.youtube.com links.</p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowYoutubeModal(false)}
                  className="ml-btn"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="ml-primary"
                  style={{ width: 'auto', padding: '6px 16px' }}
                >
                  <span>Load video</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
