import { withTrackColor } from '../utils/trackColors';
import { Challenge, SoundBubble } from '../types';
import { depthOf } from '../stage/roomMath';
import { getFrequencyAssessment } from '../utils/frequencyAssessment';

// ---- Partial credit: every check measures how much of the problem is left, so any fix that ----
// ---- solves it counts, and a half-fixed mix gets about half the credit. No exact answers.  ----

/** 0 at `from`, 1 at `to` (either direction), clamped. */
const ramp = (v: number, from: number, to: number) => Math.max(0, Math.min(1, (v - from) / (to - from)));
/** How much a problem shrank from where it started: full credit once it's down by `goal` (0–1). */
const solvedBy = (now: number, start: number, goal: number) => (start <= 0 ? 1 : ramp((start - now) / start, 0, goal));
const yOfHz = (hz: number) => (Math.log10(hz / 20) / 3) * 100;
const Y200 = yOfHz(200);
const Y500 = yOfHz(500);

// A sound's footprint on the Front view: pan across, frequency up (both in the sliders' units).
const halfW = (b: SoundBubble) => b.width * 0.0685;
const halfH = (b: SoundBubble) => b.height * 0.0868;
const area = (b: SoundBubble) => 4 * halfW(b) * halfH(b);
/** How much two sounds cover each other on the Front view (optionally only below frequency `yMax`). */
const overlap = (a: SoundBubble, b: SoundBubble, yMax = 100) =>
  Math.max(0, Math.min(a.x + halfW(a), b.x + halfW(b)) - Math.max(a.x - halfW(a), b.x - halfW(b))) *
  Math.max(0, Math.min(a.y + halfH(a), b.y + halfH(b), yMax) - Math.max(a.y - halfH(a), b.y - halfH(b)));
/** 1 = right at the front (loud), 0 = at the back wall (quiet). */
const loud = (b: SoundBubble) => (100 - depthOf(b)) / 100;
const live = (bubbles: SoundBubble[]) => bubbles.filter((b) => !b.mute);

const is = {
  kick: (b: SoundBubble) => /kick/i.test(b.name),
  sub: (b: SoundBubble) => /808/.test(b.name),
  bass: (b: SoundBubble) => b.category === 'bass' && !/808/.test(b.name),
  low: (b: SoundBubble) => /kick|808/i.test(b.name) || b.category === 'bass',
  leadVocal: (b: SoundBubble) => /lead vocal/i.test(b.name),
};
const find = (bubbles: SoundBubble[], test: (b: SoundBubble) => boolean) => bubbles.find(test);
/** Centered: full credit within 4 of the middle, none past 25. */
const centered = (b?: SoundBubble) => (b ? 1 - ramp(Math.abs(b.x), 4, 25) : 0);

/** Shared check: the fix shouldn't push sounds where they don't belong (the yellow arrow badges). */
const naturalCheck = {
  description: 'No yellow arrow badges: every sound stays where it really makes sound.',
  guard: true,
  test: (bubbles: SoundBubble[]) => {
    const odd = bubbles.filter((b) => getFrequencyAssessment(b)).length;
    return 1 - ramp(odd, 0, 3);
  },
  hint: "A sound with a yellow arrow badge is somewhere it doesn't really make sound. Find another way to make room.",
};
// The starting ("flawed") diagram for each challenge lives in challengeDiagrams.json,
// so a diagram can be changed (with ?author → Copy diagram) without touching the checks below.
import CHALLENGE_DIAGRAMS from './challengeDiagrams.json';

const diagram = (id: string): SoundBubble[] =>
  ((CHALLENGE_DIAGRAMS as unknown as Record<string, SoundBubble[]>)[id] ?? []).map(withTrackColor);

// ---- 1. Mud: harmonic parts reaching down into the Lows, and everything piled up below 500 Hz ----
/** How far guitars, keys, synths, vocals… reach down below 200 Hz (the kick and bass's space), by loudness. */
const reachIntoLows = (bubbles: SoundBubble[]) =>
  live(bubbles)
    .filter((b) => !is.low(b))
    .reduce((t, b) => t + Math.max(0, Y200 - (b.y - halfH(b))) * loud(b), 0);
/** How much the sounds cover each other in the Lows and Low-Mids (the kick and bass may share). */
const lowPileUp = (bubbles: SoundBubble[]) => {
  const l = live(bubbles);
  let t = 0;
  for (let i = 0; i < l.length; i++)
    for (let j = i + 1; j < l.length; j++)
      if (!(is.low(l[i]) && is.low(l[j]))) t += overlap(l[i], l[j], Y500) * Math.min(loud(l[i]), loud(l[j]));
  return t;
};

// ---- 2. Vocals: how much of the lead vocal is covered by louder parts in front of it ----
const vocalMasking = (bubbles: SoundBubble[]) => {
  const v = find(bubbles, is.leadVocal);
  if (!v) return 0;
  return live(bubbles)
    .filter((o) => o !== v)
    // A part level with the vocal, or a little behind it, still covers it.
    .reduce((t, o) => t + (overlap(o, v) / area(v)) * ramp(depthOf(v) - depthOf(o), -20, 8), 0);
};

// ---- 3. Dancing: the kick and bass centered, up front and big ----
// Centering is the easy part (30%); the rest is how far forward (and how big) it comes. Moving
// partway forward earns less than its share, so it takes a real move to the front.
const punch = (b: SoundBubble | undefined, start: SoundBubble | undefined) => {
  if (!b || !start) return 0;
  const forward = ramp(depthOf(b), depthOf(start), 12) ** 1.5;
  const bigger = ramp(area(b) / area(start), 1, 1.5);
  return 0.3 * centered(b) + 0.7 * Math.min(1, forward + 0.4 * bigger);
};

// ---- 4. Thin: how much the other parts (not the bass) fill the Lows and Low-Mids, by loudness ----
const lowFill = (bubbles: SoundBubble[]) =>
  live(bubbles)
    .filter((b) => !is.bass(b))
    .reduce((t, b) => t + Math.max(0, Math.min(b.y + halfH(b), Y500) - Math.max(b.y - halfH(b), 0)) * loud(b), 0);

// ---- 5. Balance: where the guitars and piano sit left to right, weighted by size and loudness ----
// The guitars and piano carry the mix's weight; horns count a little (moving them is another way
// to balance, but leaving them is fine). Split guitars, or guitars on one side and piano on the
// other, both balance out.
const balanceWeight = (b: SoundBubble) =>
  (/guit|piano|keys|organ/i.test(b.name) ? 1 : /horn|brass|sax|trumpet/i.test(b.name) ? 0.3 : 0) * loud(b) * b.width;
const lopsided = (bubbles: SoundBubble[]) => {
  const s = live(bubbles).filter((b) => !is.low(b) && balanceWeight(b) > 0);
  const w = s.reduce((t, b) => t + balanceWeight(b), 0) || 1;
  return Math.abs(s.reduce((t, b) => t + b.x * balanceWeight(b), 0)) / w;
};
const stereoWidth = (bubbles: SoundBubble[]) => {
  const s = live(bubbles).filter((b) => !is.low(b) && !is.leadVocal(b) && !/snare/i.test(b.name));
  return s.length ? s.reduce((t, b) => t + Math.abs(b.x), 0) / s.length : 0;
};

const START = Object.fromEntries(['challenge-1', 'challenge-2', 'challenge-3', 'challenge-4', 'challenge-5'].map((id) => [id, diagram(id)]));

export const MIXING_CHALLENGES: Challenge[] = [
  {
    id: 'challenge-1',
    title: 'Challenge #1: Mud!',
    shortTitle: 'Mud!',
    flawedDescription: 'Too many instruments are piled up in the Lows and Low-Mids.',
    taskGoal:
      'The bottom of this mix sounds thick and blurry: too many instruments are piled on top of each other down low. Give them room so each one can be heard.',
    initialBubbles: START['challenge-1'],
    requirements: [
      {
        description: 'Keep the Lows for the kick and bass: other parts stop reaching down there.',
        test: (bubbles) => solvedBy(reachIntoLows(bubbles), reachIntoLows(START['challenge-1']), 0.8),
        hint: 'Some parts still reach down into the Lows with the kick and bass. Move them up, or make them shorter.',
      },
      {
        description: 'Thin out the pile-up: less overlap in the Lows and Low-Mids.',
        test: (bubbles) => solvedBy(lowPileUp(bubbles), lowPileUp(START['challenge-1']), 0.85),
        hint: 'Sounds still sit right on top of each other down low. Spread them out: left and right, up, or smaller.',
      },
      {
        description: 'Keep the foundation: the kick and 808 stay centered and low.',
        guard: true,
        test: (bubbles) => {
          const low = live(bubbles).filter((b) => is.kick(b) || is.sub(b));
          if (!low.length) return 0;
          return Math.min(...low.map((b) => centered(b) * (1 - ramp(b.y, 30, 45))));
        },
        hint: 'The kick and 808 work best in the center and down low.',
      },
      naturalCheck,
    ],
  },
  {
    id: 'challenge-2',
    title: "Challenge #2: I Can't Hear the Vocals!",
    shortTitle: 'No Vocals!',
    flawedDescription: 'Too many things are right in front of the vocals.',
    taskGoal: 'The lead vocal is buried. Other parts are sitting right where the voice needs to be. Make room so it comes through.',
    initialBubbles: START['challenge-2'],
    requirements: [
      {
        description: 'Bring the vocal forward.',
        test: (bubbles) => {
          const v = find(bubbles, is.leadVocal);
          const v0 = find(START['challenge-2'], is.leadVocal);
          if (!v || !v0) return 0;
          return Math.min(1, ramp(depthOf(v), depthOf(v0), 12) + 0.3 * ramp(area(v) / area(v0), 1, 1.5));
        },
        hint: 'The vocal is still behind the parts around it. Bring it toward the front (louder), or make it bigger.',
      },
      {
        description: 'Clear the way: fewer parts covering the vocal from in front.',
        test: (bubbles) => solvedBy(vocalMasking(bubbles), vocalMasking(START['challenge-2']), 0.75),
        hint: "Parts in front of the vocal still cover it. Pan them out of its way, or move them up or down.",
      },
      naturalCheck,
    ],
  },
  {
    id: 'challenge-3',
    title: "Challenge #3: Why Aren't They Dancing?",
    shortTitle: 'No Dancing!',
    flawedDescription: 'The kick and bass should be dead center, much further forward, and much louder/bigger.',
    taskGoal: "This groove has no punch. The parts people dance to aren't where they need to be. Give the beat its power back.",
    explainPrompt: 'What other instruments might you add to make a beat more danceable?',
    initialBubbles: START['challenge-3'],
    requirements: [
      {
        description: 'The kick drives the beat: centered, up front, and big.',
        test: (bubbles) => punch(find(bubbles, is.kick), find(START['challenge-3'], is.kick)),
        hint: 'The kick still feels weak. Think about where it sits left to right, and how loud and big it is.',
      },
      {
        description: 'The bass locks in with it: centered, up front, and big.',
        test: (bubbles) => punch(find(bubbles, is.bass), find(START['challenge-3'], is.bass)),
        hint: 'The bass still feels weak. Think about where it sits left to right, and how loud and big it is.',
      },
      naturalCheck,
    ],
  },
  {
    id: 'challenge-4',
    title: 'Challenge #4: It Sounds Thin',
    shortTitle: 'It Sounds Thin!',
    flawedDescription: "There's not enough in the Lows and Low-Mids.",
    taskGoal: "This mix sounds thin and weak. There isn't enough going on down low to fill out the bottom.",
    explainPrompt: 'What other instruments might you add to fill out this track?',
    initialBubbles: START['challenge-4'],
    requirements: [
      {
        description: 'Give the mix a foundation: the bass down low, centered, and up front.',
        test: (bubbles) => {
          const b = find(bubbles, is.bass);
          if (!b) return 0;
          const b0 = find(START['challenge-4'], is.bass)!;
          return ((1 - ramp(b.y, 25, b0.y)) + centered(b) + ramp(depthOf(b), depthOf(b0), 20)) / 3;
        },
        hint: "The bass isn't holding up the bottom yet. Think about how low it is, where it sits left to right, and how loud.",
      },
      {
        description: 'Fill out the Lows and Low-Mids with the other parts.',
        test: (bubbles) => ramp(lowFill(bubbles) / lowFill(START['challenge-4']), 1, 1.8),
        hint: 'The bottom still sounds empty. Which other parts could sit lower, or come forward?',
      },
      naturalCheck,
    ],
  },
  {
    id: 'challenge-5',
    title: "Challenge #5: It Sounds Bad and I Don't Know Why!",
    shortTitle: 'Yuck!',
    flawedDescription: 'The panning is making things way off balance.',
    taskGoal: "Something about this mix feels off and lopsided. Listen to where everything sits and fix what's out of place.",
    explainPrompt: 'What feature of a mixer or DAW would fix most of the problems here?',
    initialBubbles: START['challenge-5'],
    requirements: [
      {
        description: 'The lead vocal and bass sit in the center.',
        test: (bubbles) => (centered(find(bubbles, is.leadVocal)) + centered(find(bubbles, is.bass))) / 2,
        hint: 'Something that usually sits in the middle of a mix is still off to one side.',
      },
      {
        description: 'Balance left and right: one side no longer outweighs the other.',
        test: (bubbles) => solvedBy(lopsided(bubbles), lopsided(START['challenge-5']), 0.7),
        hint: 'One side of the mix is still much heavier. Move some parts across so both sides carry the same weight.',
      },
      {
        description: 'Keep it wide: not everything piled into the middle.',
        guard: true,
        test: (bubbles) => ramp(stereoWidth(bubbles), 6, 15),
        hint: "Don't fix it by putting everything in the center. Keep parts spread out to both sides.",
      },
      naturalCheck,
    ],
  },
];
