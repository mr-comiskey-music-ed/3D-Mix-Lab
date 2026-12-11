import { MySong } from '../types';

/** The student has begun this song: a link or file, a name, or an instrument. */
export const isSongStarted = (s: MySong) =>
  !!(s.youtubeId || s.audioFile || s.title.trim() || s.artist.trim() || s.bubbles.length);

/** Counts toward "My 3 Songs": the song itself (YouTube link or MP3), its title and artist, and a diagram. */
export const isSongDone = (s: MySong) =>
  !!((s.youtubeId || s.audioFile) && s.title.trim() && s.artist.trim() && s.bubbles.length);

/** Started, but the title or artist box is still empty. */
export const needsSongName = (s: MySong) => isSongStarted(s) && (!s.title.trim() || !s.artist.trim());

/** A YouTube search for the song, so a teacher can listen to a song a student brought in as an MP3. */
export function songSearchUrl(s: Pick<MySong, 'title' | 'artist' | 'audioFile'>): string {
  const words =
    [s.title.trim(), s.artist.trim()].filter(Boolean).join(' ') ||
    (s.audioFile?.name || '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_-]+/g, ' ');
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(words)}`;
}

export const formatLength = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;

/** Same file? Name first; a renamed copy still counts if the length matches to the second. */
export const sameAudioFile = (
  a: { name: string; duration: number | null },
  b: { name: string; duration: number }
) => a.name === b.name || (a.duration !== null && Math.abs(a.duration - b.duration) <= 1);
