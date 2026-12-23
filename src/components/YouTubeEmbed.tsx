import React, { useEffect, useRef } from 'react';
import {
  Youtube,
  X,
  Minimize2,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import { audioEngine } from '../utils/audioEngine';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YouTubeEmbedProps {
  youtubeId: string | null;
  videoTitle: string | null;
  /** The student's own title/artist for this song, used to suggest a search if the video is blocked. */
  songSearchTerm?: string;
  isPlaying: boolean;
  onUnload: () => void;
  isExpanded: boolean;
  onToggleExpand: () => void;
}

export const YouTubeEmbed: React.FC<YouTubeEmbedProps> = ({
  youtubeId,
  videoTitle,
  songSearchTerm,
  isPlaying,
  onUnload,
  isExpanded,
  onToggleExpand,
}) => {
  const [isApiReady, setIsApiReady] = React.useState(false);
  // The YouTube script itself didn't load (school networks often block it).
  const [apiFailed, setApiFailed] = React.useState(false);
  const playerRef = useRef<any>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  // YouTube's error code for the current video, if it refused to play.
  const [errorCode, setErrorCode] = React.useState<number | null>(null);

  // 1. Ensure YouTube Iframe API is loaded
  useEffect(() => {
    if (window.YT && window.YT.Player) {
      setIsApiReady(true);
      return;
    }

    const checkInterval = setInterval(() => {
      if (window.YT && window.YT.Player) {
        setIsApiReady(true);
        clearInterval(checkInterval);
      }
    }, 100);

    const existingScript = document.getElementById('youtube-iframe-script');
    if (existingScript?.dataset.failed) setApiFailed(true);
    if (!existingScript) {
      const tag = document.createElement('script');
      tag.id = 'youtube-iframe-script';
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.onerror = () => {
        tag.dataset.failed = '1';
        setApiFailed(true);
      };
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag?.parentNode?.insertBefore(tag, firstScriptTag);
    }

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      setIsApiReady(true);
    };

    return () => clearInterval(checkInterval);
  }, []);

  // 2. Create a fresh player for each video. The YouTube API replaces the element it is given
  //    with an iframe and removes it again on destroy(), so we hand it a brand-new element each
  //    time (inside a host div React owns). Reusing one fixed element id meant a second video
  //    loaded straight after another could find nothing to attach to — leaving no player at all.
  useEffect(() => {
    const host = hostRef.current;
    setErrorCode(null);
    if (!youtubeId) return;
    // No answer from YouTube in 12 seconds (or its script was blocked): say so instead of
    // letting the app claim the song loaded.
    if (apiFailed) {
      audioEngine.reportYouTubeError(youtubeId);
      return;
    }
    const giveUp = window.setTimeout(() => audioEngine.reportYouTubeError(youtubeId), 12000);
    if (!isApiReady || !host) return () => window.clearTimeout(giveUp);

    const mount = document.createElement('div');
    mount.style.width = '100%';
    mount.style.height = '100%';
    host.appendChild(mount);

    let player: any = null;
    try {
      player = new window.YT.Player(mount, {
        videoId: youtubeId,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 0,
          controls: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (event: any) => {
            window.clearTimeout(giveUp);
            playerRef.current = event.target;
            audioEngine.attachYouTubePlayer(event.target);
          },
          onStateChange: (event: any) => {
            audioEngine.handleYouTubeStateChange(event.data);
          },
          onError: (err: any) => {
            console.warn('YouTube Player Event Error:', err);
            setErrorCode(typeof err?.data === 'number' ? err.data : -1);
            window.clearTimeout(giveUp);
            audioEngine.reportYouTubeError(youtubeId);
          },
        },
      });
    } catch (err) {
      console.warn('Error setting up YouTube player:', err);
    }

    return () => {
      window.clearTimeout(giveUp);
      try {
        player?.destroy?.();
      } catch {}
      playerRef.current = null;
      host.innerHTML = '';
    };
  }, [isApiReady, apiFailed, youtubeId]);

  // If the video is blocked while the player is collapsed, open it so the student sees why.
  useEffect(() => {
    if (errorCode !== null && !isExpanded) onToggleExpand();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorCode]);

  if (!youtubeId) return null;

  const displayTitle = videoTitle
    ? videoTitle.replace(/^YouTube:\s*/, '')
    : `Video ID: ${youtubeId}`;

  return (
    <div
      id="docked-youtube-container"
      className={`fixed right-4 z-[100] overflow-hidden transition-all duration-300 flex flex-col ${
        isExpanded
          ? 'bottom-16 w-72 sm:w-80 h-52 sm:h-56 opacity-100 pointer-events-auto bg-white border-[2.5px] border-[#0f1533] rounded-[18px] shadow-[0_5px_0_#0f1533]'
          : 'bottom-0 pointer-events-none opacity-0 w-1 h-1'
      }`}
    >
      {/* Title / Header Bar */}
      <div className="h-9 px-3 bg-white flex items-center justify-between select-none shrink-0" style={{ borderBottom: '2px solid var(--ink)', color: 'var(--ink)' }}>
        <div className="flex items-center gap-2 min-w-0">
          <Youtube className="w-4 h-4 shrink-0" style={{ color: '#e11d48' }} />
          <span
            className="text-[12px] font-semibold truncate max-w-[140px] sm:max-w-[170px]"
            title={displayTitle}
          >
            {displayTitle}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <a
            href={`https://www.youtube.com/watch?v=${youtubeId}`}
            target="_blank"
            rel="noopener noreferrer"
            title="Open in YouTube"
            className="ml-x"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            onClick={onToggleExpand}
            title="Hide the video"
            className="ml-x"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onUnload}
            title="Remove this song"
            className="ml-x"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Video Iframe Container */}
      <div className="w-full flex-1 bg-black relative">
        <div ref={hostRef} id="youtube-iframe-host" className="w-full h-full" />
        {errorCode !== null && (
          <BlockedVideoMessage
            errorCode={errorCode}
            searchTerm={(() => {
              if (songSearchTerm) return songSearchTerm;
              const t = videoTitle ? videoTitle.replace(/^YouTube:\s*/, '') : '';
              return t === youtubeId ? '' : t; // a bare video ID is no use as a search
            })()}
          />
        )}
      </div>
    </div>
  );
};

/**
 * Shown over the player when YouTube refuses to play a video. On school accounts this is
 * almost always YouTube Restricted Mode (set by the school's Google admin), which judges
 * each upload separately — so a different upload of the same song often works.
 */
const BlockedVideoMessage: React.FC<{ errorCode: number; searchTerm: string }> = ({
  errorCode,
  searchTerm,
}) => {
  const blocked = errorCode === 100 || errorCode === 101 || errorCode === 150 || errorCode === -1;
  const query = `${searchTerm || 'song name'} official audio`;
  return (
    <div className="absolute inset-0 bg-white flex flex-col gap-1.5 p-3 overflow-y-auto text-[12px] leading-snug" style={{ color: 'var(--ink)' }}>
      <div className="flex items-center gap-1.5 font-bold text-[13px]">
        <ShieldAlert className="w-4 h-4 shrink-0" />
        {blocked ? 'This video is blocked here' : "This video won't play"}
      </div>
      {blocked ? (
        <p>
          Your school's YouTube settings may block this upload, or the owner doesn't allow it to play
          in other sites. Other uploads of the same song often work.
        </p>
      ) : (
        <p>YouTube couldn't play this video. Try reloading, or use a different upload of the song.</p>
      )}
      <p>
        <span className="font-semibold">Try this:</span> search YouTube for{' '}
        <a
          href={`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold" style={{ color: "var(--brand)" }}
        >
          "{query}"
        </a>{' '}
        and paste that link instead. Look for one that says "Provided to YouTube by…".
      </p>
      <p className="ml-muted">Still stuck? Ask your teacher to approve the video.</p>
    </div>
  );
};
