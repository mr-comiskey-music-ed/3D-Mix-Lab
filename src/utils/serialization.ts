import { Assignment, packAssignment, unpackAssignment, gradeSubmission, FULL_ASSIGNMENT } from './assignment';
import { refreshTrackColor } from './trackColors';
import { SoundBubble, StudentSubmission, RosterStudentRow, TimelineRegion, MySong } from '../types';
import { MIXING_CHALLENGES } from '../data/challenges';
import { SongResult } from './songMatch';
import { DIAGRAM_SONGS } from '../data/diagramSongs';
import { isSongDone, songSearchUrl } from './mySongs';
import { TOTAL_CHECKS, checksIn, challengePercent } from './progress';
import { flagCopies } from './similarity';

/**
 * Student submission codes.
 *
 * New codes look like  VML2-<compressed data>.<checksum>
 *   - The mix is packed into a compact list format first (short keys, numbers rounded,
 *     default values left out), then compressed with the browser's built-in compressor
 *     and written in URL-safe characters. Codes are a fraction of the old length.
 *   - The checksum catches codes that were cut off, mistyped or edited.
 *   - Nothing leaves the browser; the code is the only copy of the student's work.
 *
 * Older codes (VML-<base64>) are still read, so earlier submissions keep working.
 *
 * Since "My 3 Songs", a code holds all three of the student's songs (YouTube link, title,
 * artist and diagram) under "m". Codes made before that hold one Sandbox mix under "b".
 */

const PREFIX_V2 = 'VML2-';
const PREFIX_V1 = 'VML-';
/** Scores are checks passed; the submission's totalStars/maxStars fields hold checks passed / total checks. */
export const MAX_STARS = TOTAL_CHECKS;
export const CHALLENGE_IDS = MIXING_CHALLENGES.map((c) => c.id);

const CATEGORIES: SoundBubble['category'][] = [
  'vocals', 'drums', 'bass', 'guitars', 'keys', 'synths', 'keys_synth', 'orchestral', 'fx',
];

// ---------- small helpers ----------
function hash(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = (h << 5) - h + text.charCodeAt(i);
    h |= 0;
  }
  return (h >>> 0).toString(36);
}

const round1 = (n: number) => Math.round((Number(n) || 0) * 10) / 10;

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function compress(text: string): Promise<Uint8Array> {
  const stream = new Blob([new TextEncoder().encode(text)]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function decompress(bytes: Uint8Array): Promise<string> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new TextDecoder().decode(await new Response(stream).arrayBuffer());
}

// ---------- pack / unpack ----------
type PackedBubble = [string, number, string, number, number, number, number, number, number, number, number, Record<string, unknown>?];

function packBubble(b: SoundBubble, duration: number): PackedBubble {
  const extras: Record<string, unknown> = {};
  if (b.notes) extras.o = b.notes;
  const regions = b.regions || [];
  const isDefaultRegion = regions.length === 1 && regions[0].start === 0 && Math.abs(regions[0].end - duration) < 0.5;
  if (!isDefaultRegion) extras.r = regions.map((r) => [round1(r.start), round1(r.end)]);
  if (b.mute) extras.m = 1;
  if (b.solo) extras.s = 1;
  if (Math.round(b.z) !== Math.round(100 - b.volume)) extras.z = round1(b.z);
  const cat = CATEGORIES.indexOf(b.category);
  const row: PackedBubble = [
    b.name,
    cat >= 0 ? cat : 0,
    (b.color || '#888888').replace('#', ''),
    round1(b.x), round1(b.y), round1(b.volume),
    round1(b.width), round1(b.height),
    round1(b.saturation), round1(b.reverb), 0, // retired compression slot, kept so codes line up
  ];
  if (Object.keys(extras).length) row.push(extras);
  return row;
}

function unpackBubble(row: PackedBubble, i: number, duration: number, idPrefix = 'student'): SoundBubble {
  return refreshTrackColor(unpackBubbleRaw(row, i, duration, idPrefix));
}
function unpackBubbleRaw(row: PackedBubble, i: number, duration: number, idPrefix = 'student'): SoundBubble {
  const [name, cat, color, x, y, volume, width, height, saturation, reverb, , extras = {}] = row; // slot 10: retired compression
  const ex = extras as { o?: string; r?: [number, number][]; m?: number; s?: number; z?: number };
  const regions: TimelineRegion[] = ex.r
    ? ex.r.map(([start, end], j) => ({ id: `${idPrefix}-r${i}_${j}`, start, end }))
    : [{ id: `${idPrefix}-r${i}_0`, start: 0, end: duration }];
  return {
    id: `${idPrefix}-${i}`,
    name,
    category: CATEGORIES[cat] ?? 'fx',
    color: `#${color}`,
    x, y, volume, width, height, saturation, reverb,
    z: ex.z ?? 100 - volume,
    notes: ex.o ?? '',
    regions,
    mute: ex.m === 1 || undefined,
    solo: ex.s === 1 || undefined,
  };
}

// ---------- encode ----------
export interface SubmissionExtras {
  explanations?: Record<string, string>;
  songResults?: Record<string, SongResult>;
  assignment?: Assignment | null;
  challengesTried?: string[];
}

/** A song's length as far as its diagram knows: where its last region ends. */
const diagramLength = (bubbles: SoundBubble[]) =>
  Math.round(Math.max(0, ...bubbles.flatMap((b) => (b.regions || []).map((r) => r.end)))) || 210;

// [youtube id, title, artist, length, packed bubbles, imported (1/0), MP3 [file name, seconds]]
// The last two are left off when not needed.
type PackedSong = [string, string, string, number, PackedBubble[], number?, [string, number]?];

function packSong(s: MySong): PackedSong {
  const d = diagramLength(s.bubbles);
  const row: PackedSong = [s.youtubeId || '', s.title.trim(), s.artist.trim(), d, s.bubbles.map((b) => packBubble(b, d))];
  if (s.imported || s.audioFile) row.push(s.imported ? 1 : 0);
  if (s.audioFile) row.push([s.audioFile.name, s.audioFile.duration]);
  return row;
}

function unpackSong(row: PackedSong, i: number): MySong {
  const [youtubeId, title, artist, d, bubbles, imported, file] = row;
  return {
    youtubeId: youtubeId || null,
    title: String(title || ''),
    artist: String(artist || ''),
    bubbles: (bubbles || []).map((b, j) => unpackBubble(b, j, Number(d) || 210, `song${i + 1}`)),
    ...(imported === 1 ? { imported: true } : {}),
    ...(Array.isArray(file) && file[0] && Number(file[1]) > 0
      ? { audioFile: { name: String(file[0]), duration: Number(file[1]) } }
      : {}),
  };
}

export async function encodeStudentSubmission(
  studentName: string,
  challengeScores: Record<string, number>,
  mySongs: MySong[],
  extras: SubmissionExtras = {}
): Promise<string> {
  const packed: Record<string, unknown> = {
    v: 2,
    n: studentName.trim() || 'Anonymous Student',
    t: Date.now(),
    s: CHALLENGE_IDS.map((id) => Math.min(checksIn(id), challengeScores[id] || 0)),
    m: mySongs.map(packSong),
  };
  // "Explain your fix" answers, in challenge order (left out when all are empty)
  const explanations = CHALLENGE_IDS.map((id) => (extras.explanations?.[id] || '').trim());
  if (explanations.some(Boolean)) packed.e = explanations;
  // "Diagram a Song": [final match %, saw answer first (1/0, old codes only), finalized at, placements, first check %]
  const songs = Object.entries(extras.songResults || {});
  if (songs.length) {
    packed.g = Object.fromEntries(
      songs.map(([id, r]) => [
        id,
        [
          r.match,
          r.sawAnswerFirst ? 1 : 0,
          r.revealedAt,
          r.placements.map(([pid, x, y, v]) => [pid, round1(x), round1(y), round1(v)]),
          ...(r.firstCheck !== undefined ? [r.firstCheck] : []),
        ],
      ])
    );
  }
  if (extras.assignment) packed.a = packAssignment(extras.assignment);
  const tried = CHALLENGE_IDS.map((id, i) => (extras.challengesTried?.includes(id) ? i : -1)).filter((i) => i >= 0);
  if (tried.length) packed.ct = tried;
  const json = JSON.stringify(packed);
  return `${PREFIX_V2}${bytesToBase64Url(await compress(json))}.${hash(json)}`;
}

// ---------- decode ----------
export interface DecodeResult {
  success: boolean;
  submission?: StudentSubmission;
  isValidSignature?: boolean;
  error?: string;
}

function buildSubmission(
  studentName: string,
  timestamp: string,
  scores: Record<string, number>,
  bubbles: SoundBubble[],
  songDuration: number,
  signature: string,
  version: string
): StudentSubmission {
  const totalStars = Object.values(scores).reduce((a, b) => a + (Number(b) || 0), 0);
  return {
    version,
    studentName,
    timestamp,
    challengeScores: scores,
    totalStars,
    maxStars: MAX_STARS,
    sandboxSnapshot: { bubbles, songDuration },
    signature,
  };
}

async function decodeV2(code: string, allowEdited = false): Promise<DecodeResult & { edited?: boolean }> {
  const body = code.slice(PREFIX_V2.length);
  const dot = body.lastIndexOf('.');
  if (dot <= 0) return { success: false, error: 'This code is incomplete (the end is missing).' };
  let json: string;
  try {
    json = await decompress(base64UrlToBytes(body.slice(0, dot)));
  } catch {
    return { success: false, error: 'This code is incomplete or was changed after it was made.' };
  }
  // The teacher's class list reads an edited code too (flagged), instead of hiding it; everything else stays strict.
  const edited = hash(json) !== body.slice(dot + 1);
  if (edited && !allowEdited) {
    return { success: false, error: 'This code was changed after it was made, or part of it is missing.' };
  }
  try {
    const p = JSON.parse(json);
    const scores: Record<string, number> = {};
    CHALLENGE_IDS.forEach((id, i) => (scores[id] = Math.max(0, Math.min(checksIn(id), Number(p.s?.[i]) || 0))));
    let mySongs: MySong[] | undefined;
    let bubbles: SoundBubble[];
    let duration: number;
    if (Array.isArray(p.m)) {
      mySongs = (p.m as PackedSong[]).map(unpackSong);
      const first = mySongs.find((s) => s.bubbles.length) || mySongs[0];
      bubbles = first?.bubbles || [];
      duration = diagramLength(bubbles);
    } else {
      // Before "My 3 Songs": one Sandbox mix.
      duration = p.d || 210;
      bubbles = (p.b || []).map((row: PackedBubble, i: number) => unpackBubble(row, i, duration));
    }
    const submission = buildSubmission(p.n, new Date(p.t).toISOString(), scores, bubbles, duration, body.slice(dot + 1), '2');
    if (mySongs) submission.mySongs = mySongs;
    if (Array.isArray(p.e)) {
      submission.explanations = {};
      CHALLENGE_IDS.forEach((id, i) => {
        if (p.e[i]) submission.explanations![id] = String(p.e[i]);
      });
    }
    if (p.g && typeof p.g === 'object') {
      submission.songResults = {};
      for (const [id, row] of Object.entries(p.g as Record<string, any[]>)) {
        const [match, saw, revealedAt, placements, firstCheck] = row;
        submission.songResults[id] = {
          match: Number(match) || 0,
          sawAnswerFirst: saw === 1,
          revealedAt: Number(revealedAt) || 0,
          placements: placements || [],
          ...(firstCheck !== undefined ? { firstCheck: Number(firstCheck) || 0 } : {}),
        };
      }
    }
    const assignment = unpackAssignment(p.a);
    if (assignment) submission.assignment = assignment;
    if (Array.isArray(p.ct)) submission.challengesTried = p.ct.map((i: number) => CHALLENGE_IDS[i]).filter(Boolean);
    return { success: true, isValidSignature: !edited, submission, ...(edited ? { edited: true } : {}) };
  } catch (err) {
    return { success: false, error: `Couldn't read this code: ${(err as Error).message}` };
  }
}

// Original (v1) format, kept so older submissions can still be opened.
function v1Signature(data: Omit<StudentSubmission, 'signature'>): string {
  const str = `${data.studentName}|${data.timestamp}|${data.totalStars}|${JSON.stringify(data.challengeScores)}`;
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h << 5) - h + str.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h).toString(36).toUpperCase().padStart(8, '0');
}

function decodeV1(code: string): DecodeResult {
  try {
    const submission: StudentSubmission = JSON.parse(decodeURIComponent(atob(code.slice(PREFIX_V1.length))));
    if (!submission.studentName || submission.totalStars === undefined) {
      return { success: false, error: 'Missing required submission fields' };
    }
    const { signature, ...rest } = submission;
    return { success: true, submission, isValidSignature: signature === v1Signature(rest) };
  } catch (err) {
    return { success: false, error: `Couldn't read this code: ${(err as Error).message}` };
  }
}

export async function decodeStudentSubmission(code: string): Promise<DecodeResult> {
  const trimmed = code.trim().replace(/\s+/g, '');
  if (trimmed.startsWith(PREFIX_V2)) return decodeV2(trimmed);
  if (trimmed.startsWith(PREFIX_V1)) return decodeV1(trimmed);
  return { success: false, error: 'This doesn\'t look like a Mix Lab code (they start with "VML").' };
}

// ---------- batch roster ----------

/** Turn pasted HTML-ish text (tags, <br>, &nbsp;, invisible characters) into plain lines. */
export function cleanPastedText(text: string): string {
  const decode = (t: string) =>
    t
      .replace(/&nbsp;/gi, ' ')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/&amp;/gi, '&');
  return decode(decode(text))
    .replace(/<\s*br\s*\/?\s*>/gi, '\n')
    .replace(/<\/\s*(p|div|li|tr|h\d)\s*>/gi, '\n')
    .replace(/<[^>]{0,200}>/g, ' ')
    .replace(/\\n/g, '\n')
    .replace(/[​-‍⁠﻿­]/g, '')
    .replace(/[   ]/g, ' ');
}

export interface RosterParseResult {
  rows: RosterStudentRow[];
  unreadable: string[];
  duplicatesRemoved: number;
}

function toRow(sub: StudentSubmission, rawCode: string): RosterStudentRow {
  const g = gradeSubmission(sub);
  const percentage = g.percent;
  const status: RosterStudentRow['status'] = g.missing ? 'Missing parts' : 'Done';
  return {
    parts: g.parts,
    studentName: sub.studentName,
    timestamp: sub.timestamp,
    totalStars: sub.totalStars,
    maxStars: sub.maxStars,
    percentage,
    status,
    rawCode,
    submission: sub,
  };
}

/**
 * Pull every Mix Lab code out of pasted text and read it. Copes with what Google Classroom
 * and spreadsheets paste: names, "Turned in", HTML tags, &nbsp;, invisible characters,
 * text glued to either end of a code, and codes broken across lines.
 */
export async function parseBatchRoster(batchInput: string): Promise<RosterParseResult> {
  const text = cleanPastedText(batchInput);
  // Split into pieces made only of characters a code can contain.
  const pieces = text.split(/[^A-Za-z0-9_.+/=-]+/).filter(Boolean);

  const rows: RosterStudentRow[] = [];
  const unreadable: string[] = [];
  const seen = new Set<string>();
  let duplicatesRemoved = 0;
  // How often each exact code was pasted: two students turning in one code looks like this.
  const pasted = new Map<string, number>();
  const editedCodes = new Set<string>();

  const tryRead = async (candidate: string) => {
    if (candidate.startsWith(PREFIX_V2)) {
      // Text glued on after the checksum: try shorter tails (checksums are ≤ 7 characters).
      const dot = candidate.lastIndexOf('.');
      if (dot > 0) {
        const tail = (candidate.slice(dot + 1).match(/^[a-z0-9]{1,7}/) || [''])[0];
        for (let len = tail.length; len >= 1; len--) {
          const code = `${candidate.slice(0, dot)}.${tail.slice(0, len)}`;
          const res = await decodeV2(code);
          if (res.success) return { code, res };
        }
      }
      return null;
    }
    const res = decodeV1(candidate);
    return res.success ? { code: candidate, res } : null;
  };

  for (let i = 0; i < pieces.length; i++) {
    const start = pieces[i].search(/VML2?-/);
    if (start < 0) continue;
    const piece = pieces[i].slice(start);

    let found = await tryRead(piece);
    let used = 0;
    if (!found) {
      // A code broken across lines or spaces: join the next few pieces.
      let joined = piece;
      for (let j = 1; j <= 8 && i + j < pieces.length; j++) {
        if (/VML2?-/.test(pieces[i + j])) break; // the next student's code
        joined += pieces[i + j];
        found = await tryRead(joined);
        if (found) {
          used = j;
          break;
        }
      }
    }
    // Last try: a whole code that unpacks but fails its check (edited by hand, or damaged): shown, flagged.
    if (!found && piece.startsWith(PREFIX_V2)) {
      const res = await decodeV2(piece, true);
      if (res.success && res.submission) {
        found = { code: piece, res };
        editedCodes.add(piece);
      }
    }
    if (!found || !found.res.submission) {
      unreadable.push(`code starting ${piece.slice(0, 14)}…`);
      continue;
    }
    i += used;
    pasted.set(found.code, (pasted.get(found.code) || 0) + 1);
    if (seen.has(found.code)) {
      duplicatesRemoved++;
      continue;
    }
    seen.add(found.code);
    rows.push(toRow(found.res.submission, found.code));
  }

  // Flag students who appear more than once (e.g. resubmitted) so the teacher can pick.
  const key = (r: RosterStudentRow) => r.studentName.trim().toLowerCase();
  const counts = new Map<string, number>();
  rows.forEach((r) => counts.set(key(r), (counts.get(key(r)) || 0) + 1));
  rows.forEach((r) => (r.hasMultipleSubmissions = (counts.get(key(r)) || 0) > 1));
  flagCopies(rows);
  rows.forEach((r) => {
    const extra: string[] = [];
    if (editedCodes.has(r.rawCode)) extra.push('Edited or damaged: this code fails its check, so it may have been changed by hand');
    const times = pasted.get(r.rawCode) || 1;
    if (times > 1) extra.push(`This exact code was pasted ${times} times: two students may have turned in the same code`);
    if (r.hasMultipleSubmissions) extra.push('More than one code with this name');
    if (extra.length) r.flags = [...extra, ...(r.flags || [])];
  });

  // Codes made under a different assignment than most of the class (e.g. an edited link).
  const keyOf = (r: RosterStudentRow) => JSON.stringify(packAssignment(r.submission.assignment || FULL_ASSIGNMENT));
  const tally = new Map<string, number>();
  rows.forEach((r) => tally.set(keyOf(r), (tally.get(keyOf(r)) || 0) + 1));
  const common = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (tally.size > 1) rows.forEach((r) => (r.otherAssignment = keyOf(r) !== common));

  rows.sort((a, b) => a.studentName.localeCompare(b.studentName) || b.timestamp.localeCompare(a.timestamp));
  return { rows, unreadable, duplicatesRemoved };
}

export function generateRosterCSV(rows: RosterStudentRow[]): string {
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const challengeHeaders = MIXING_CHALLENGES.map((c) => `${c.title.split(':')[0].replace('Challenge ', 'Ch. ')} %`);
  const songHeaders = DIAGRAM_SONGS.flatMap((t) => [`Diagram a Song: ${t.title} first check %`, `Diagram a Song: ${t.title} final %`]);
  const explainHeaders = MIXING_CHALLENGES.map((c) => `${c.title.split(':')[0].replace('Challenge ', 'Ch. ')} explanation`);
  const mySongHeaders = [1, 2, 3].flatMap((n) => [`My Song ${n} title`, `My Song ${n} artist`, `My Song ${n} link`, `My Song ${n} instruments`]);
  const headers = ['Student Name', 'My Songs done', ...mySongHeaders, ...songHeaders, ...challengeHeaders, 'Assignment', 'Grade %', 'Status', 'Not started', 'Submitted', 'Flags', ...explainHeaders];
  const isDone = (s?: MySong) => !!(s && isSongDone(s));
  const lines = rows.map((r) =>
    [
      r.studentName,
      r.submission.mySongs ? r.submission.mySongs.filter(isDone).length : '',
      ...[0, 1, 2].flatMap((i) => {
        const s = r.submission.mySongs?.[i];
        if (!s) return ['', '', '', ''];
        const link = s.youtubeId
          ? `https://youtu.be/${s.youtubeId}`
          : s.audioFile
          ? `MP3 (${s.audioFile.name}) - search: ${songSearchUrl(s)}`
          : '';
        return [s.title, s.artist, link, s.bubbles.length];
      }),
      ...DIAGRAM_SONGS.flatMap((t) => {
        const res = r.submission.songResults?.[t.id];
        return [res?.firstCheck ?? '', res?.match ?? ''];
      }),
      ...CHALLENGE_IDS.map((id) =>
        r.submission.version === '2' ? challengePercent(id, r.submission.challengeScores?.[id] ?? 0) : ''
      ),
      (r.submission.assignment || FULL_ASSIGNMENT).title,
      r.percentage,
      r.status,
      (r.parts || []).filter((p) => !p.attempted).map((p) => p.label).join('; '),
      new Date(r.timestamp).toLocaleString(),
      (r.flags || []).join('; '),
      ...CHALLENGE_IDS.map((id) => r.submission.explanations?.[id] ?? ''),
    ]
      .map(esc)
      .join(',')
  );
  return [headers.map(esc).join(','), ...lines].join('\n');
}
