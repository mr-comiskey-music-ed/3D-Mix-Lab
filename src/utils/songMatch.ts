import { SoundBubble, clampPan } from '../types';

/**
 * "Diagram a Song" scoring.
 *
 * A student's diagram is compared with the reference (answer key) diagram, instrument by
 * instrument, on the three things Gibson's diagrams are about:
 *   - pan (left / right)
 *   - frequency (low / high)
 *   - depth (front / back, which in this app comes from volume)
 * Being close counts fully; the score falls off gradually as the placement gets further away,
 * so a near miss still earns most of the credit. Effects (reverb, saturation)
 * are not scored — they are much harder to hear reliably — but students can still set them.
 */

// [distance that still counts as 100%, distance that counts as 0%]
const TOLERANCE = {
  pan: [8, 40],   // pan units (-64 … +64)
  freq: [6, 30],  // frequency position (0 … 100)
  depth: [8, 40], // depth (0 = front … 100 = back)
} as const;

const closeness = (err: number, [full, zero]: readonly [number, number]) =>
  err <= full ? 100 : err >= zero ? 0 : Math.round((100 * (zero - err)) / (zero - full));

const depthOf = (b: SoundBubble) => 100 - b.volume;

export interface InstrumentMatch {
  id: string;
  name: string;
  color: string;
  pan: number;
  freq: number;
  depth: number;
  overall: number;
  hints: string[];
  category: SoundBubble['category'];
  /** Which way the student's placement is off: mine minus answer (depth: + = too far back). */
  dPan: number;
  dFreq: number;
  dDepth: number;
}

export function matchInstrument(mine: SoundBubble, answer: SoundBubble): InstrumentMatch {
  const dPan = clampPan(mine.x) - clampPan(answer.x);
  const dFreq = mine.y - answer.y;
  const dDepth = depthOf(mine) - depthOf(answer);
  const pan = closeness(Math.abs(dPan), TOLERANCE.pan);
  const freq = closeness(Math.abs(dFreq), TOLERANCE.freq);
  const depth = closeness(Math.abs(dDepth), TOLERANCE.depth);

  const hints: string[] = [];
  if (pan < 70) hints.push(dPan > 0 ? 'sits further left in the song' : 'sits further right in the song');
  if (freq < 70) hints.push(dFreq > 0 ? 'is lower in the song' : 'is higher in the song');
  if (depth < 70) hints.push(dDepth > 0 ? 'is further forward (louder) in the song' : 'is further back (quieter) in the song');

  return {
    id: answer.id,
    name: answer.name,
    color: answer.color,
    pan,
    freq,
    depth,
    overall: Math.round((pan + freq + depth) / 3),
    hints,
    category: answer.category,
    dPan,
    dFreq,
    dDepth,
  };
}

function permutations<T>(list: T[]): T[][] {
  if (list.length <= 1) return [list];
  return list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest]));
}

/**
 * Pair each answer instrument with the student's placement of it. Instruments that share a
 * name (say two "Backing Vocals", one left and one right) are interchangeable, so they're
 * paired up whichever way scores best: swapping them is not a mistake.
 */
function pairUp(mine: SoundBubble[], answer: SoundBubble[]): Map<string, SoundBubble> {
  const byId = new Map(mine.map((b) => [b.id, b]));
  const groups = new Map<string, SoundBubble[]>();
  answer.forEach((a) => {
    const key = a.name.trim().toLowerCase();
    groups.set(key, [...(groups.get(key) || []), a]);
  });
  const pairs = new Map<string, SoundBubble>();
  for (const group of groups.values()) {
    const placed = group.map((a) => byId.get(a.id));
    if (group.length < 2 || group.length > 5 || placed.some((m) => !m)) {
      group.forEach((a, i) => placed[i] && pairs.set(a.id, placed[i]!));
      continue;
    }
    let best = placed as SoundBubble[];
    let bestScore = -1;
    for (const order of permutations(placed as SoundBubble[])) {
      const score = order.reduce((sum, m, i) => sum + matchInstrument(m, group[i]).overall, 0);
      if (score > bestScore) {
        bestScore = score;
        best = order;
      }
    }
    group.forEach((a, i) => pairs.set(a.id, best[i]));
  }
  return pairs;
}

/**
 * The answer key for the answer overlay, with each answer instrument tied to the placement it
 * was scored against. So with two "Backing Vocals", each dotted line runs from a student's
 * backing vocal to the nearest answer one, the same way it was scored.
 */
export function answerForOverlay(mine: SoundBubble[], answer: SoundBubble[]): SoundBubble[] {
  const pairs = pairUp(mine, answer);
  return answer.map((a) => ({ ...a, id: pairs.get(a.id)?.id ?? a.id }));
}

/**
 * After the first Submit, changes count at this share: 75% of whatever was gained (or lost)
 * by keeping working. E.g. 75% at Submit, 95% at Finalize → 75 + 0.75 × 20 = 90%.
 */
export const KEEP_WORKING_SHARE = 0.75;

/** Shown to students right after their check (Diagram a Song and Challenges). */
export const KEEP_WORKING_LINE = 'Changes you make now count for ¾ of what they gain.';

/** The score that counts when finalizing, given the first Submit's score (if any). */
export function finalScore(now: number, firstCheck?: number): number {
  if (firstCheck === undefined) return now;
  return Math.round(firstCheck + KEEP_WORKING_SHARE * (now - firstCheck));
}

export function matchSong(mine: SoundBubble[], answer: SoundBubble[]) {
  const pairs = pairUp(mine, answer);
  const instruments = answer
    .map((a) => {
      const m = pairs.get(a.id);
      return m ? { ...matchInstrument(m, a), id: m.id } : null;
    })
    .filter((x): x is InstrumentMatch => !!x);
  const overall = instruments.length
    ? Math.round(instruments.reduce((s, i) => s + i.overall, 0) / instruments.length)
    : 0;
  return { overall, instruments };
}

/** A sound counts as placed once it has been moved off its starting spot (pan, height or depth). */
export function isMoved(b: SoundBubble, start?: SoundBubble): boolean {
  return !start || Math.abs(b.x - start.x) > 1 || Math.abs(b.y - start.y) > 1 || Math.abs(b.volume - start.volume) > 1;
}

/**
 * Score a student's diagram, giving no credit to sounds still on their starting spot: the
 * neutral starting row lands partway to most answers, and an untouched sound shouldn't earn that.
 */
export function matchPlaced(mine: SoundBubble[], answer: SoundBubble[]) {
  const start = new Map(startingDiagram(answer).map((b) => [b.id, b]));
  const unmoved = new Set(mine.filter((b) => !isMoved(b, start.get(b.id))).map((b) => b.id));
  const m = matchSong(mine, answer);
  if (!unmoved.size) return m;
  const instruments = m.instruments.map((i) => (unmoved.has(i.id) ? { ...i, overall: 0 } : i));
  const overall = instruments.length ? Math.round(instruments.reduce((t, i) => t + i.overall, 0) / instruments.length) : 0;
  return { overall, instruments };
}

/**
 * Starting point for a student: the song's instruments (names and colors only), lined up
 * across the middle of the room at a neutral height and depth, with no effects — nothing
 * that gives away where they belong. Their on/off timing is kept so sounds still come and
 * go with the song.
 */
export function startingDiagram(answer: SoundBubble[]): SoundBubble[] {
  // Staggered rows so names don't overlap: two rows for most songs, three for big ones.
  const n = answer.length;
  const rowsY = n > 9 ? [30, 52, 74] : n > 4 ? [38, 62] : [50];
  return answer.map((a, i) => ({
    ...a,
    x: n > 1 ? Math.round(-52 + (104 * i) / (n - 1)) : 0,
    y: rowsY[i % rowsY.length],
    volume: 60,
    z: 40,
    width: 80,
    height: 70,
    saturation: 0,
    reverb: 0,
    notes: '',
    solo: undefined,
    mute: undefined,
  }));
}

/** What gets saved and put into the submission code for each song. */
export interface SongResult {
  /** Final match %: the score when the student finalized (later changes don't count). */
  match: number;
  /** Score at the student's first "Submit" check, before they kept working (if they did). */
  firstCheck?: number;
  /** The student looked at this song's answer diagram (Examples tab) before revealing. */
  sawAnswerFirst?: boolean;
  /** When the student first revealed (ms since 1970). */
  revealedAt: number;
  /** Their placements at the first reveal: [id, pan, frequency, volume] per instrument. */
  placements: [string, number, number, number][];
}

// ---------- Broad feedback (after "Submit", before the answer is shown) ----------

const FAMILY: Record<SoundBubble['category'], string> = {
  vocals: 'vocals',
  drums: 'percussion',
  bass: 'bass',
  guitars: 'guitars',
  keys: 'keyboards',
  synths: 'synths',
  keys_synth: 'keyboards',
  orchestral: 'orchestral instruments',
  fx: 'effects',
};

/** Below this, a placement counts as a mistake on that dimension (same as the hints). */
const OFF = 70;

/**
 * Up to two general tips about the student's biggest mistakes, by instrument family —
 * e.g. "Some of your drums and percussion are too low." Enough to steer them, without
 * saying which instrument goes where.
 */
export function broadFeedback(result: { instruments: InstrumentMatch[] }, answer: SoundBubble[]): string[] {
  type Issue = { dim: 'pan' | 'freq' | 'depth'; dir: string; weight: number; families: Map<string, number> };
  const issues = new Map<string, Issue>();
  const add = (dim: Issue['dim'], dir: string, family: string, miss: number) => {
    const key = `${dim}:${dir}`;
    const issue = issues.get(key) ?? { dim, dir, weight: 0, families: new Map() };
    issue.weight += miss;
    issue.families.set(family, (issue.families.get(family) ?? 0) + 1);
    issues.set(key, issue);
  };
  for (const m of result.instruments) {
    const family = FAMILY[m.category] ?? 'sounds';
    if (m.pan < OFF) add('pan', 'any', family, 100 - m.pan);
    if (m.freq < OFF) add('freq', m.dFreq > 0 ? 'high' : 'low', family, 100 - m.freq);
    if (m.depth < OFF) add('depth', m.dDepth > 0 ? 'back' : 'front', family, 100 - m.depth);
  }
  const familySize = (family: string) => answer.filter((a) => (FAMILY[a.category] ?? 'sounds') === family).length;

  return [...issues.values()]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 2)
    .map((issue) => {
      const fams = [...issue.families.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
      const names = fams.map(([f]) => f).join(' and ');
      const all = fams.every(([f, n]) => n >= familySize(f));
      const one = fams.length === 1 && familySize(fams[0][0]) === 1;
      const who = `${all ? 'Your' : 'Some of your'} ${names}`;
      const are = one ? 'is' : 'are';
      const they = one ? 'it' : 'they';
      switch (`${issue.dim}:${issue.dir}`) {
        case 'pan:any':
          return `Listen again for where ${who.charAt(0).toLowerCase() + who.slice(1)} ${one ? 'sits' : 'sit'} left to right.`;
        case 'freq:low':
          return `${who} ${are} too low. Listen for how bright ${they} sound${one ? 's' : ''}.`;
        case 'freq:high':
          return `${who} ${are} too high. Listen for how much low end ${they} ${one ? 'has' : 'have'}.`;
        case 'depth:front':
          return `${who} should be brought further to the front. ${one ? 'It is' : 'They are'} louder and closer than you have ${they === 'it' ? 'it' : 'them'}.`;
        default:
          return `${who} should sit further back. ${one ? 'It is' : 'They are'} quieter and further away than you have ${they === 'it' ? 'it' : 'them'}.`;
      }
    });
}
