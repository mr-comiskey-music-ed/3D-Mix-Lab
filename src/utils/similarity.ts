import { MySong, RosterStudentRow } from '../types';

/**
 * Spotting copied work in a class's codes.
 *
 * Two diagrams count as "nearly identical" when they have the same instruments (by name) and
 * every placement — pan, height, volume — is almost exactly the same. Students who diagram the
 * same song honestly get close, but not this close across every instrument.
 */
const MIN_INSTRUMENTS = 3;
/** Average difference (in percentage points across pan, height and volume) below which it's a copy. */
const SAME_WITHIN = 3;

export function nearlyIdentical(a: MySong, b: MySong): boolean {
  if (a.bubbles.length < MIN_INSTRUMENTS || b.bubbles.length < MIN_INSTRUMENTS) return false;
  if (Math.abs(a.bubbles.length - b.bubbles.length) > 1) return false;
  const pool = [...b.bubbles];
  let total = 0;
  let paired = 0;
  for (const x of a.bubbles) {
    const name = x.name.trim().toLowerCase();
    let best = -1;
    let bestDiff = Infinity;
    pool.forEach((y, i) => {
      if (y.name.trim().toLowerCase() !== name) return;
      const diff = (Math.abs(x.x - y.x) * (100 / 128) + Math.abs(x.y - y.y) + Math.abs(x.volume - y.volume)) / 3;
      if (diff < bestDiff) {
        bestDiff = diff;
        best = i;
      }
    });
    if (best < 0) continue;
    pool.splice(best, 1);
    total += bestDiff;
    paired++;
  }
  const most = Math.max(a.bubbles.length, b.bubbles.length);
  return paired >= most - 1 && paired >= MIN_INSTRUMENTS && total / paired < SAME_WITHIN;
}

const label = (s: MySong, i: number) => `Song ${i + 1}${s.title.trim() ? ` (${s.title.trim()})` : ''}`;

/** Adds `flags` to each row: imported songs, and songs nearly identical to another student's. */
export function flagCopies(rows: RosterStudentRow[]): void {
  const key = (r: RosterStudentRow) => r.studentName.trim().toLowerCase();
  rows.forEach((r) => {
    const flags: string[] = [];
    const mine = r.submission.mySongs || [];
    mine.forEach((s, i) => {
      if (s.imported) flags.push(`${label(s, i)} was imported from a code`);
    });
    rows.forEach((other) => {
      if (other === r || key(other) === key(r)) return;
      mine.forEach((s, i) =>
        (other.submission.mySongs || []).forEach((t, j) => {
          if (nearlyIdentical(s, t)) flags.push(`${label(s, i)} is nearly identical to ${other.studentName}'s Song ${j + 1}`);
        })
      );
    });
    r.flags = flags;
  });
}
