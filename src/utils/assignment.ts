import { MySong, SoundBubble, StudentSubmission } from '../types';
import { MIXING_CHALLENGES } from '../data/challenges';
import { DIAGRAM_SONGS } from '../data/diagramSongs';
import { challengePercent } from './progress';
import { isSongStarted } from './mySongs';
import { SongResult } from './songMatch';

/**
 * An assignment: what the teacher wants turned in. Students open it as a link; the link's
 * contents travel inside their Turn In code, so the class roster grades each student only on
 * what was assigned.
 */
export interface Assignment {
  title: string;
  /** How many of My 3 Songs to diagram (0 = none). */
  mySongs: number;
  /** Fewest sounds a song diagram needs for full credit. */
  minSounds: number;
  /** Diagram a Song songs, by id. */
  diagramSongs: string[];
  /** Challenges, by id. */
  challenges: string[];
  /** "Explain your fix" counts toward each challenge. */
  explain: boolean;
}

/** Used when a code has no assignment (or none was opened): everything. */
export const FULL_ASSIGNMENT: Assignment = {
  title: 'Everything',
  mySongs: 3,
  minSounds: 6,
  diagramSongs: DIAGRAM_SONGS.map((s) => s.id),
  challenges: MIXING_CHALLENGES.map((c) => c.id),
  explain: true,
};

/** Grades never drop below this for a part the student actually worked on. */
export const ATTEMPT_FLOOR = 50;

// ---------- link ----------
const toB64Url = (s: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const fromB64Url = (s: string) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)));
};

/** Short form, also what goes into a Turn In code. */
export const packAssignment = (a: Assignment) => ({
  t: a.title,
  n: a.mySongs,
  k: a.minSounds,
  d: a.diagramSongs,
  c: a.challenges,
  ...(a.explain ? { e: 1 } : {}),
});

export function unpackAssignment(p: any): Assignment | null {
  if (!p || typeof p !== 'object') return null;
  const songIds = new Set(DIAGRAM_SONGS.map((s) => s.id));
  const chIds = new Set(MIXING_CHALLENGES.map((c) => c.id));
  return {
    title: String(p.t || 'Assignment').slice(0, 80),
    mySongs: Math.max(0, Math.min(3, Number(p.n) || 0)),
    minSounds: Math.max(1, Math.min(20, Number(p.k) || 6)),
    diagramSongs: (Array.isArray(p.d) ? p.d : []).map(String).filter((id: string) => songIds.has(id)),
    challenges: (Array.isArray(p.c) ? p.c : []).map(String).filter((id: string) => chIds.has(id)),
    explain: p.e === 1,
  };
}

export const ASSIGNMENT_PARAM = 'assignment';

export const assignmentLink = (a: Assignment, base = `${window.location.origin}${window.location.pathname}`) =>
  `${base}?${ASSIGNMENT_PARAM}=${toB64Url(JSON.stringify(packAssignment(a)))}`;

export function readAssignmentParam(search: string): Assignment | null {
  const raw = new URLSearchParams(search).get(ASSIGNMENT_PARAM);
  if (!raw) return null;
  try {
    return unpackAssignment(JSON.parse(fromB64Url(raw)));
  } catch {
    return null;
  }
}

export const sameAssignment = (a: Assignment, b: Assignment) =>
  JSON.stringify(packAssignment(a)) === JSON.stringify(packAssignment(b));

export const assignmentSummary = (a: Assignment) =>
  [
    a.mySongs ? `${a.mySongs} of My 3 Songs` : '',
    a.diagramSongs.length ? `${a.diagramSongs.length} Diagram a Song` : '',
    a.challenges.length ? `${a.challenges.length} challenge${a.challenges.length === 1 ? '' : 's'}` : '',
  ]
    .filter(Boolean)
    .join(' · ') || 'Nothing assigned';

// ---------- grading ----------
export interface PartResult {
  kind: 'song' | 'diagram' | 'challenge';
  label: string;
  /** 0–100 before the floor. */
  raw: number;
  attempted: boolean;
  /** What counts: 0 if not attempted, else at least ATTEMPT_FLOOR. */
  score: number;
  note?: string;
}

export interface GradeInput {
  mySongs: MySong[];
  songResults: Record<string, SongResult>;
  challengeScores: Record<string, number>;
  /** Challenges the student checked at least once (a 0% check still counts as trying). */
  challengesTried?: string[];
  explanations: Record<string, string>;
}

const floor = (raw: number, attempted: boolean) => (attempted ? Math.max(ATTEMPT_FLOOR, Math.round(raw)) : 0);

/** A My Song diagram, judged on completeness (there's no answer key for a student's own song). */
export function mySongRaw(s: MySong, minSounds: number) {
  const info = [!!(s.youtubeId || s.audioFile), !!s.title.trim(), !!s.artist.trim()].filter(Boolean).length / 3;
  const sounds = Math.min(1, s.bubbles.length / Math.max(1, minSounds));
  return Math.round((info * 0.3 + sounds * 0.7) * 100);
}

export function gradeAgainst(a: Assignment, g: GradeInput): { parts: PartResult[]; percent: number; missing: number } {
  const parts: PartResult[] = [];

  // My 3 Songs: the student's best N count.
  if (a.mySongs > 0) {
    const ranked = g.mySongs
      .map((s, i) => ({ s, i, raw: mySongRaw(s, a.minSounds) }))
      .sort((x, y) => y.raw - x.raw)
      .slice(0, a.mySongs);
    for (let k = 0; k < a.mySongs; k++) {
      const r = ranked[k];
      const attempted = !!r && isSongStarted(r.s);
      parts.push({
        kind: 'song',
        label: r && attempted ? `My Song ${r.i + 1}: ${r.s.title.trim() || 'no title'}` : `My Song (${k + 1} of ${a.mySongs})`,
        raw: r ? r.raw : 0,
        attempted,
        score: floor(r ? r.raw : 0, attempted),
        note: r && attempted && r.s.bubbles.length < a.minSounds ? `${r.s.bubbles.length} of ${a.minSounds} sounds` : undefined,
      });
    }
  }

  for (const id of a.diagramSongs) {
    const song = DIAGRAM_SONGS.find((s) => s.id === id);
    const res = g.songResults[id];
    parts.push({
      kind: 'diagram',
      label: `Diagram a Song: ${song?.title || 'song'}`,
      raw: res ? res.match : 0,
      attempted: !!res,
      score: floor(res ? res.match : 0, !!res),
      note: res ? undefined : 'not finalized',
    });
  }

  for (const id of a.challenges) {
    const ch = MIXING_CHALLENGES.find((c) => c.id === id);
    const pct = challengePercent(id, g.challengeScores[id] || 0);
    const explained = !!(g.explanations[id] || '').trim();
    const attempted = pct > 0 || explained || !!g.challengesTried?.includes(id);
    // With explanations required, the fix is 80% and the explanation 20%.
    const raw = a.explain ? pct * 0.8 + (explained ? 20 : 0) : pct;
    parts.push({
      kind: 'challenge',
      label: ch ? ch.title.replace(/^Challenge (#\d+):/, 'Challenge $1') : id,
      raw: Math.round(raw),
      attempted,
      score: floor(raw, attempted),
      note: a.explain && attempted && !explained ? 'no explanation' : undefined,
    });
  }

  const percent = parts.length ? Math.round(parts.reduce((t, p) => t + p.score, 0) / parts.length) : 0;
  return { parts, percent, missing: parts.filter((p) => !p.attempted).length };
}

export const gradeSubmission = (sub: StudentSubmission) =>
  gradeAgainst(sub.assignment || FULL_ASSIGNMENT, {
    mySongs: sub.mySongs || [],
    songResults: sub.songResults || {},
    challengeScores: sub.challengeScores || {},
    challengesTried: sub.challengesTried,
    explanations: sub.explanations || {},
  });

// ---------- listening prompts ----------
const has = (bs: SoundBubble[], re: RegExp) => bs.some((b) => re.test(b.name));

/**
 * Nudges that send students back to listen again, rather than telling them what's there.
 * Shown while they work; they never lower a grade on their own.
 */
export function listeningPrompts(s: MySong, minSounds = 6): string[] {
  const bs = s.bubbles;
  if (!bs.length) return [];
  const out: string[] = [];
  if (bs.length < minSounds)
    out.push(`Only ${bs.length} sound${bs.length === 1 ? '' : 's'} so far. Listen again for quieter parts: pads, backing vocals, percussion, effects.`);
  const kick = has(bs, /kick|808|bass drum/i);
  if (kick && !has(bs, /snare|clap|rim/i) && !has(bs, /hat|shaker|ride|cymbal|tamb/i))
    out.push("There's a kick but no snare or hi-hats. What plays between the kicks?");
  if (!kick && has(bs, /snare|clap/i)) out.push('There\'s a snare but no kick. Listen low: what hits on the beat?');
  if (bs.length >= 3 && !bs.some((b) => b.category === 'bass' || /bass|808/i.test(b.name)))
    out.push('No bass yet. Listen for the low notes underneath everything.');
  if (bs.length >= 4 && bs.every((b) => Math.abs(b.x) < 5))
    out.push('Everything is panned to the center. On headphones, is anything more on one side?');
  if (bs.length >= 4 && Math.max(...bs.map((b) => b.z)) - Math.min(...bs.map((b) => b.z)) < 10)
    out.push('Everything is at the same depth. Which parts sound close and which sound further away?');
  if (bs.length >= 4) {
    const len = Math.max(...bs.flatMap((b) => (b.regions || []).map((r) => r.end)));
    const whole = bs.every((b) => (b.regions || []).length === 1 && b.regions[0].start <= 1 && b.regions[0].end >= len - 1);
    if (whole) out.push('Every part plays for the whole song. Do any parts drop out or come in later? Try the Timeline.');
  }
  return out;
}
