import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileAudio, Music2, Search, X, Youtube } from 'lucide-react';
import { MySong, ThemeMode } from '../types';
import { AudioSourceInfo, extractYouTubeId } from '../utils/audioEngine';
import { formatLength, isSongDone, isSongStarted, needsSongName, sameAudioFile, songSearchUrl } from '../utils/mySongs';

export { isSongDone, isSongStarted };

interface MySongsBarProps {
  songs: MySong[];
  active: number;
  onSelect: (index: number) => void;
  /** Leave out for a read-only bar (teacher reviewing a student's songs). */
  onChangeInfo?: (patch: Partial<Pick<MySong, 'youtubeId' | 'title' | 'artist' | 'audioFile'>>) => void;
  /** Load the active song's video into the player. */
  onLoadVideo: () => void;
  /** The YouTube video that is loaded in the player right now. */
  loadedYouTubeId: string | null;
  /** The audio file in the player right now, if any. */
  loadedFile?: AudioSourceInfo['file'];
  /** Play an MP3 from the student's computer (it becomes this song's file if it has none). */
  onLoadFile?: (file: File) => void;
  /** Make the MP3 in the player this song's file, replacing the one it had. */
  onUseLoadedFile?: () => void;
  theme: ThemeMode;
}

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
  loadedFile = null,
  onLoadFile,
  onUseLoadedFile,
  theme,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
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
  const file = song.audioFile || null;
  const fileLoaded = !!(file && loadedFile && sameAudioFile(loadedFile, file));
  // A different MP3 is playing than the one this song was diagrammed with.
  const wrongFile = !!(file && loadedFile && loadedFile.duration !== null && !fileLoaded);
  const missingName = !readOnly && needsSongName(song);
  const nameBox = (empty: boolean) => (missingName && empty ? 'border-amber-400 ring-1 ring-amber-400/40' : '');
  const button = `h-8 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 border disabled:opacity-50 disabled:cursor-not-allowed ${
    light ? 'bg-white border-slate-300 hover:bg-slate-100' : 'bg-slate-900 border-slate-700 hover:bg-slate-800 text-slate-200'
  }`;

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
          className={`${input} w-44 ${nameBox(!song.title.trim())}`}
          placeholder={missingName ? 'Song title (needed)' : 'Song title'}
          value={song.title}
          readOnly={readOnly}
          maxLength={80}
          onChange={(e) => onChangeInfo?.({ title: e.target.value })}
        />
        <input
          aria-label="Artist"
          className={`${input} w-36 ${nameBox(!song.artist.trim())}`}
          placeholder={missingName ? 'Artist (needed)' : 'Artist'}
          value={song.artist}
          readOnly={readOnly}
          maxLength={60}
          onChange={(e) => onChangeInfo?.({ artist: e.target.value })}
        />
        {(song.youtubeId || !file) && (
          <button
            onClick={onLoadVideo}
            disabled={!song.youtubeId || isLoaded}
            className={button}
            title={song.youtubeId ? 'Load this song into the player' : 'Paste a YouTube link first'}
          >
            <Youtube className="w-4 h-4 text-red-400" />
            {isLoaded ? 'Song loaded' : 'Load song'}
          </button>
        )}

        {/* MP3 from the student's computer, for songs YouTube won't play at school */}
        {!readOnly && onLoadFile && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.m4a,.wav"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onLoadFile(f);
                e.target.value = '';
              }}
            />
            {!file || fileLoaded ? (
              <button
                onClick={() => fileInputRef.current?.click()}
                className={button}
                title={file ? 'Pick a different audio file' : 'YouTube video blocked? Use an MP3 from your computer instead'}
              >
                <FileAudio className="w-4 h-4 text-sky-400" />
                {file ? 'MP3 loaded' : 'Use an MP3'}
              </button>
            ) : (
              <button
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 border border-amber-400 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25"
                title={`This song was diagrammed with ${file.name}. Load it to keep working.`}
              >
                <FileAudio className="w-4 h-4" />
                <span className="truncate max-w-[180px]">Load {file.name}</span>
              </button>
            )}
          </>
        )}
        {file && (
          <span
            className={`h-8 px-2 rounded-md text-[11px] flex items-center gap-1.5 border ${
              light ? 'border-slate-200 text-slate-600' : 'border-slate-800 text-slate-400'
            }`}
            title="This song uses an MP3 from the student's computer. The file itself isn't turned in."
          >
            <FileAudio className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="truncate max-w-[160px]">{file.name}</span>
            <span className="font-mono">{formatLength(file.duration)}</span>
            {!readOnly && (
              <button
                onClick={() => {
                  if (window.confirm(`Stop using ${file.name} for this song? Your diagram stays.`)) onChangeInfo?.({ audioFile: null });
                }}
                className="p-0.5 rounded hover:text-rose-400"
                title="Stop using this MP3 for this song"
                aria-label="Remove MP3"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </span>
        )}
        {readOnly && file && (
          <a
            href={songSearchUrl(song)}
            target="_blank"
            rel="noopener noreferrer"
            className={`${button} text-sky-400`}
            title="The student used an MP3, so it isn't included. Find the song on YouTube to listen along."
          >
            <Search className="w-4 h-4" />
            Search on YouTube
          </a>
        )}
        {linkError && <span className="text-[11px] text-rose-400">That doesn't look like a YouTube link.</span>}
      </div>

      {/* Nudges: what's still missing, or the wrong MP3 */}
      {!readOnly && (wrongFile || missingName) && (
        <div className="basis-full flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          {wrongFile && file && (
            <span className="flex items-center gap-1.5 text-rose-300">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              This isn't the file you used for this song ({file.name}).
              {onUseLoadedFile && (
                <button
                  onClick={() => {
                    if (window.confirm(`Use ${loadedFile?.name} for Song ${active + 1} from now on?`)) onUseLoadedFile();
                  }}
                  className="underline hover:text-rose-200"
                >
                  Use this file instead
                </button>
              )}
            </span>
          )}
          {missingName && (
            <span className="flex items-center gap-1.5 text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Type the {!song.title.trim() && !song.artist.trim() ? 'song title and artist' : !song.title.trim() ? 'song title' : 'artist'} so
              your teacher knows which song this is.
            </span>
          )}
        </div>
      )}
    </div>
  );
};
