/**
 * Guess a song's title and artist from a YouTube video's title and channel name.
 *
 *   "Fleetwood Mac - The Chain (Official Music Video)"  →  The Chain / Fleetwood Mac
 *   "So Easy (To Fall in Love)" on "OliviaDeanVEVO"      →  So Easy (To Fall in Love) / Olivia Dean
 *   "Leave the Door Open" on "Silk Sonic - Topic"        →  Leave the Door Open / Silk Sonic
 *
 * It's a best guess: students can always fix the boxes by hand.
 */

// Bracketed bits that describe the video, not the song.
const JUNK =
  /\b(official|video|audio|lyrics?|lyric video|visuali[sz]er|music video|mv|hd|hq|4k|remaster(ed)?|explicit|clean|full song|color coded)\b/i;

function stripJunk(title: string): string {
  return title
    .replace(/[([{【]([^)\]}】]*)[)\]}】]/g, (whole, inner) => (JUNK.test(inner) ? '' : whole))
    .replace(/\s*\|\s*.*$/, '') // "Song | Official Video" → "Song"
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .trim();
}

function cleanChannel(author: string): string {
  return author
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s*(Official)?\s*(YouTube)?\s*Channel$/i, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2') // "OliviaDean" → "Olivia Dean"
    .trim();
}

export function guessSongInfo(videoTitle: string | null, channel: string | null): { title: string; artist: string } {
  const raw = (videoTitle || '').trim();
  if (!raw) return { title: '', artist: cleanChannel(channel || '') };
  // 'Artist "Song"' (quotes kept so they can be spotted before cleaning)
  const quoted = raw.match(/^(.+?)\s+["“]([^"”]+)["”]/);
  if (quoted) return { artist: quoted[1].trim(), title: stripJunk(quoted[2]) };
  const cleaned = stripJunk(raw);
  const dash = cleaned.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (dash) {
    return { artist: dash[1].trim(), title: stripJunk(dash[2]) };
  }
  return { title: cleaned, artist: cleanChannel(channel || '') };
}
