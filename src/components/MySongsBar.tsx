import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileAudio, Loader2, Music2, Search, X, Youtube } from 'lucide-react';
import { MySong, ThemeMode } from '../types';
import { AudioSourceInfo, YouTubeStatus, extractYouTubeId } from '../utils/audioEngine';
import { formatLength, isSongDone, isSongStarted, needsSongName, sameAudioFile, songSearchUrl } from '../utils/mySongs';

export { isSongDone, isSongStarted };

interface MySongsBarProps {
  songs: MySong[];
  active: number;
  /** With an assignment link: how many songs it asks for. Song tabs past that look unassigned. */
  assignedSongs?: number | null;
  onSelect: (index: number) => void;
  /** Leave out for a read-only bar (teacher reviewing a student's songs). */
  onChangeInfo?: (patch: Partial<Pick<MySong, 'youtubeId' | 'title' | 'artist' | 'audioFile'>>) => void;
  /** Load the active song's video (or the given one, just pasted) into the player. */
  onLoadVideo: (youtubeId?: string) => void;
  /** The YouTube video that is loaded in the player right now. */
  loadedYouTubeId: string | null;
  /** Whether the YouTube song in the player is loading, ready, or failed to load. */
  youtubeStatus?: YouTubeStatus | null;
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
  assignedSongs,
  onSelect,
  onChangeInfo,
  onLoadVideo,
  loadedYouTubeId,
  youtubeStatus = null,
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
  const linkTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(linkTimer.current), []);
  useEffect(() => {
    setLinkText(savedLink);
    setLinkError(false);
  }, [active, savedLink]);

  const commitLink = (raw = linkText) => {
    if (!onChangeInfo) return;
    const text = raw.trim();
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
    // A good link goes straight into the player: no extra "Load" step.
    if (id !== loadedYouTubeId) onLoadVideo(id);
  };

  if (!song) return null;

  const input = `ml-input h-8 ${readOnly ? 'opacity-80' : ''}`;
  const inPlayer = !!song.youtubeId && song.youtubeId === loadedYouTubeId;
  // "Loaded" only once YouTube says the video is ready; a blocked video is reported, not hidden.
  const ytFailed = inPlayer && youtubeStatus === 'error';
  const ytLoading = inPlayer && youtubeStatus === 'loading';
  const isLoaded = inPlayer && youtubeStatus !== 'error' && youtubeStatus !== 'loading';
  const file = song.audioFile || null;
  const fileLoaded = !!(file && loadedFile && sameAudioFile(loadedFile, file));
  // A different MP3 is playing than the one this song was diagrammed with.
  const wrongFile = !!(file && loadedFile && loadedFile.duration !== null && !fileLoaded);
  const missingName = !readOnly && needsSongName(song);
  const nameBox = (empty: boolean) => (missingName && empty ? 'ml-need' : '');
  const button = 'ml-btn h-8 shrink-0';
  // What to do next, until the song is playing and the first instrument is on the stage.
  const hasSong = !!(song.youtubeId || file);
  const nextStep = readOnly || missingName
    ? null
    : !hasSong
      ? 'Start here: paste the YouTube link for your song. If YouTube is blocked at school, use an MP3 instead.'
      : ytFailed && !file
        ? null
      : ytLoading && !file
        ? null
      : song.youtubeId && !isLoaded && !file
        ? 'Press Load song to play it.'
        : song.bubbles.length === 0 && (isLoaded || fileLoaded)
          ? 'Song loaded. Press play below, listen, and add the first instrument you hear from Instruments.'
          : null;

  return (
    <div
      id="my-songs-bar"
className="@container bg-white px-3 py-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 shrink-0"
    >
      {/* One row that shrinks (labels drop to icons) rather than wrapping on narrow screens */}
      <div className="flex items-center gap-x-2.5 gap-y-2 w-full min-w-0 @max-[900px]:flex-wrap">
      {/* Which song */}
      <div className="flex items-center gap-1 shrink-0 max-w-full">
        {songs.map((s, i) => (
          <button
            key={i}
            onClick={() => onSelect(i)}
            title={s.title ? `${s.title}${s.artist ? ` — ${s.artist}` : ''}` : `Song ${i + 1}`}
            className={`ml-tab ml-tab-sun h-8 max-w-[170px] min-w-0 ${i === active ? 'on' : ''} ${assignedSongs && i >= assignedSongs ? 'ml-unassigned' : ''}`}
          >
            {isSongDone(s) ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: i === active ? 'var(--ink)' : 'var(--brand)' }} />
            ) : (
              <Music2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">{s.title.trim() || `Song ${i + 1}`}</span>
          </button>
        ))}
      </div>

      {/* What song it is */}
      <div className="flex items-center gap-2 flex-1 min-w-0 justify-end @max-[900px]:basis-full @max-[900px]:justify-start">
        {/* With an MP3 in use, the YouTube link is hidden (until the MP3 is removed), so the two can't fight. */}
        {!file && (
        <div className="flex flex-col flex-1" style={{ minWidth: 90, maxWidth: 220 }}>
          <input
            aria-label="YouTube link"
            className={`${input} w-full ${linkError ? 'ml-bad' : ''}`}
            placeholder="YouTube link"
            value={linkText}
            readOnly={readOnly}
            onChange={(e) => {
              setLinkText(e.target.value);
              setLinkError(false);
              // Typed (not pasted) text that still isn't a link a moment after typing stops: say so.
              window.clearTimeout(linkTimer.current);
              const typed = e.target.value.trim();
              if (typed && !extractYouTubeId(typed)) linkTimer.current = window.setTimeout(() => setLinkError(true), 1500);
            }}
            onBlur={() => commitLink()}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text');
              if (extractYouTubeId(pasted)) {
                e.preventDefault();
                setLinkText(pasted.trim());
                commitLink(pasted);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
          />
        </div>
        )}
        <input
          aria-label="Song title"
          style={{ minWidth: 80, maxWidth: 200 }}
          className={`${input} flex-1 ${nameBox(!song.title.trim())}`}
          placeholder={missingName ? 'Song title (needed)' : 'Song title'}
          value={song.title}
          readOnly={readOnly}
          maxLength={80}
          onChange={(e) => onChangeInfo?.({ title: e.target.value })}
        />
        <input
          aria-label="Artist"
          style={{ minWidth: 70, maxWidth: 170 }}
          className={`${input} flex-1 ${nameBox(!song.artist.trim())}`}
          placeholder={missingName ? 'Artist (needed)' : 'Artist'}
          value={song.artist}
          readOnly={readOnly}
          maxLength={60}
          onChange={(e) => onChangeInfo?.({ artist: e.target.value })}
        />
        {isLoaded && !file && (
          <span className="ml-chip h-8 shrink-0" style={{ paddingRight: 10 }} title="This song's video is in the player">
            <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--brand)' }} />
            <span className="@max-[640px]:hidden">Loaded</span>
          </span>
        )}
        {inPlayer && !file && (ytLoading || ytFailed) && (
          // Status text, not a button: when it failed, "Use an MP3" next to it lights up instead.
          <span
            className="inline-flex items-center gap-1.5 h-8 shrink-0 font-semibold"
            style={{ fontSize: 13, ...(ytFailed ? { color: 'var(--danger)' } : {}) }}
            role="status"
            title={ytFailed ? "YouTube didn't load this video here" : 'Waiting for YouTube'}
          >
            {ytFailed ? <AlertTriangle className="w-4 h-4" /> : <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />}
            <span className="@max-[640px]:hidden">{ytFailed ? "Didn't load" : 'Loading…'}</span>
          </span>
        )}
        {!inPlayer && !file && (
          <button
            onClick={() => onLoadVideo()}
            disabled={!song.youtubeId}
            className={button}
            title={song.youtubeId ? 'Load this song into the player' : 'Paste a YouTube link first'}
          >
            <Youtube className="w-4 h-4" style={{ color: '#e11d48' }} />
            <span className="@max-[640px]:hidden">Load song</span>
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
                style={!file && inPlayer && ytFailed ? { background: 'var(--sun)' } : undefined}
                title={file ? 'Pick a different audio file' : 'YouTube video blocked? Use an MP3 from your computer instead'}
              >
                <FileAudio className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                <span className="@max-[640px]:hidden">{file ? 'MP3 loaded' : 'Use an MP3'}</span>
              </button>
            ) : (
              <button
                onClick={() => fileInputRef.current?.click()}
                className="ml-btn h-8" style={{ background: 'var(--sun)' }}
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
            className="ml-chip h-8"
            title="This song uses an MP3 from the student's computer. The file itself isn't turned in."
          >
            <FileAudio className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand)' }} />
            <span className="truncate max-w-[160px]">{file.name}</span>
            <span className="ml-muted tabular-nums">{formatLength(file.duration)}</span>
            {!readOnly && (
              <button
                onClick={() => {
                  if (window.confirm(`Stop using ${file.name} for this song? Your diagram stays.`)) onChangeInfo?.({ audioFile: null });
                }}
                className="ml-x"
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
            className={button}
            title="The student used an MP3, so it isn't included. Find the song on YouTube to listen along."
          >
            <Search className="w-4 h-4" />
            Search on YouTube
          </a>
        )}
      </div>
      </div>

      {/* Nudges: the next step, what's still missing, or the wrong MP3 */}
      {(linkError || (!readOnly && (wrongFile || missingName || nextStep || (ytFailed && !file)))) && (
        <div className="basis-full flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-medium">
          {linkError && (
            <span className="font-semibold" style={{ color: '#c0264f' }}>
              That doesn't look like a YouTube link. Copy it from the address bar of the video's page.
            </span>
          )}
          {!linkError && nextStep && (
            <span className="flex items-center gap-1.5">
              <span className="ml-dot" style={{ background: 'var(--brand)' }} />
              {nextStep}
            </span>
          )}
          {!readOnly && ytFailed && !file && (
            <span className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--danger)' }}>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              YouTube didn't load this video here (it may be blocked at school). Use an MP3 of the song instead.
            </span>
          )}
          {!readOnly && wrongFile && file && (
            <span className="flex items-center gap-1.5" style={{ color: '#c0264f' }}>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              This isn't the file you used for this song ({file.name}).
              {onUseLoadedFile && (
                <button
                  onClick={() => {
                    if (window.confirm(`Use ${loadedFile?.name} for Song ${active + 1} from now on?`)) onUseLoadedFile();
                  }}
                  className="underline font-semibold"
                >
                  Use this file instead
                </button>
              )}
            </span>
          )}
          {!readOnly && missingName && (
            <span className="flex items-center gap-1.5">
              <span className="ml-dot" />
              Type the {!song.title.trim() && !song.artist.trim() ? 'song title and artist' : !song.title.trim() ? 'song title' : 'artist'} so
              your teacher knows which song this is.
            </span>
          )}
        </div>
      )}
    </div>
  );
};
