import React, { useEffect, useState } from 'react';
import { CheckCircle2, Music2, Youtube } from 'lucide-react';
import { MySong, ThemeMode } from '../types';
import { extractYouTubeId } from '../utils/audioEngine';

interface MySongsBarProps {
  songs: MySong[];
  active: number;
  onSelect: (index: number) => void;
  /** Leave out for a read-only bar (teacher reviewing a student's songs). */
  onChangeInfo?: (patch: Partial<Pick<MySong, 'youtubeId' | 'title' | 'artist'>>) => void;
  /** Load the active song's video into the player. */
  onLoadVideo: () => void;
  /** The YouTube video that is loaded in the player right now. */
  loadedYouTubeId: string | null;
  theme: ThemeMode;
}

export const isSongStarted = (s: MySong) => !!(s.youtubeId || s.title.trim() || s.bubbles.length);
export const isSongDone = (s: MySong) => !!(s.youtubeId && s.title.trim() && s.bubbles.length);

/**
 * "My 3 Songs": the strip above the stage. Students pick which of their three songs they're
 * diagramming, and say which song it is (YouTube link, title, artist).
 */
export const MySongsBar: React.FC<MySongsBarProps> = ({
  songs,
  active,
  onSelect,
  onChangeInfo,
  onLoadVideo,
  loadedYouTubeId,
  theme,
}) => {
  const song = songs[active];
  const readOnly = !onChangeInfo;
  const light = theme === 'light';

  // The link box keeps what the student typed until it's a real YouTube link.
  const savedLink = song?.youtubeId ? `https://youtu.be/${song.youtubeId}` : '';
  const [linkText, setLinkText] = useState(savedLink);
  const [linkError, setLinkError] = useState(false);
  useEffect(() => {
    setLinkText(savedLink);
    setLinkError(false);
  }, [active, savedLink]);

  const commitLink = () => {
    if (!onChangeInfo) return;
    const text = linkText.trim();
    if (!text) {
      setLinkError(false);
      if (song.youtubeId) onChangeInfo({ youtubeId: null });
      return;
    }
    const id = extractYouTubeId(text);
    if (!id) {
      setLinkError(true);
      return;
    }
    setLinkError(false);
    if (id !== song.youtubeId) onChangeInfo({ youtubeId: id });
  };

  if (!song) return null;

  const input = `h-8 px-2.5 rounded-md border text-xs outline-none focus:ring-2 focus:ring-indigo-500/50 ${
    light ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-slate-100'
  } ${readOnly ? 'opacity-80' : ''}`;
  const isLoaded = !!song.youtubeId && song.youtubeId === loadedYouTubeId;

  return (
    <div
      id="my-songs-bar"
      className={`border-b px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-2 shrink-0 ${
        light ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/90 border-slate-800'
      }`}
    >
      {/* Which song */}
      <div className="flex items-center gap-1">
        {songs.map((s, i) => (
          <button
            key={i}
            onClick={() => onSelect(i)}
            title={s.title ? `${s.title}${s.artist ? ` — ${s.artist}` : ''}` : `Song ${i + 1}`}
            className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 max-w-[200px] transition ${
              i === active
                ? 'bg-indigo-600 text-white'
                : light
                ? 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {isSongDone(s) ? (
              <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${i === active ? 'text-white' : 'text-emerald-400'}`} />
            ) : (
              <Music2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">{s.title.trim() || `Song ${i + 1}`}</span>
          </button>
        ))}
      </div>

      {/* What song it is */}
      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
        <div className="flex flex-col">
          <input
            aria-label="YouTube link"
            className={`${input} w-56 ${linkError ? 'border-rose-500' : ''}`}
            placeholder="Paste the YouTube link"
            value={linkText}
            readOnly={readOnly}
            onChange={(e) => {
              setLinkText(e.target.value);
              setLinkError(false);
            }}
            onBlur={commitLink}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
          />
        </div>
        <input
          aria-label="Song title"
          className={`${input} w-44`}
          placeholder="Song title"
          value={song.title}
          readOnly={readOnly}
          maxLength={80}
          onChange={(e) => onChangeInfo?.({ title: e.target.value })}
        />
        <input
          aria-label="Artist"
          className={`${input} w-36`}
          placeholder="Artist"
          value={song.artist}
          readOnly={readOnly}
          maxLength={60}
          onChange={(e) => onChangeInfo?.({ artist: e.target.value })}
        />
        <button
          onClick={onLoadVideo}
          disabled={!song.youtubeId || isLoaded}
          className={`h-8 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 border disabled:opacity-50 disabled:cursor-not-allowed ${
            light ? 'bg-white border-slate-300 hover:bg-slate-100' : 'bg-slate-900 border-slate-700 hover:bg-slate-800 text-slate-200'
          }`}
          title={song.youtubeId ? 'Load this song into the player' : 'Paste a YouTube link first'}
        >
          <Youtube className="w-4 h-4 text-red-400" />
          {isLoaded ? 'Song loaded' : 'Load song'}
        </button>
        {linkError && <span className="text-[11px] text-rose-400">That doesn't look like a YouTube link.</span>}
      </div>
    </div>
  );
};
