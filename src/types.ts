export type ViewMode = 'front' | 'top' | '3d';

/** Pan positions run from -PAN_LIMIT (hard left) to +PAN_LIMIT (hard right). */
export const PAN_LIMIT = 64;
export const clampPan = (x: number) => Math.max(-PAN_LIMIT, Math.min(PAN_LIMIT, Math.round(x)));
export type ActiveTab = 'sandbox' | 'challenges' | 'examples' | 'songs' | 'grader';
export type ThemeMode = 'dark' | 'light';

export interface TimelineRegion {
  id: string;
  start: number; // in seconds
  end: number;   // in seconds
}

export interface SoundBubble {
  id: string;
  name: string;
  category:
    | 'vocals'
    | 'drums'
    | 'bass'
    | 'guitars'
    | 'keys'
    | 'synths'
    | 'keys_synth'
    | 'orchestral'
    | 'fx';
  color: string;
  // 3D coordinates (-100 to +100 for X, 0 to 100 for Y and Z)
  x: number; // Pan: -64 (Hard Left) to +64 (Hard Right), 0 = Center (see PAN_LIMIT)
  y: number; // Frequency: 0 (Sub/Bass 20-80Hz) to 100 (High Air 12-20kHz)
  z: number; // Depth: 0 (Foreground/In-face) to 100 (Deep background/Reverb tail)

  // Dimensions
  width: number;  // Stereo spread / Chorus width (15 to 120)
  height: number; // Frequency bandwidth / harmonic span (15 to 120)

  // DSP Modifiers
  volume: number;      // 0 to 100 (scales sphere visual radius)
  saturation: number;  // 0 to 100 (jagged spiky perimeter + upward HF stretch)
  reverb: number;      // 0 to 100 (translucent halo radius + pushes Z backward)

  // Educational Annotations
  notes: string;

  // DAW Timeline arrangement
  regions: TimelineRegion[];

  // Mix states (for Examples & Sandbox)
  solo?: boolean;
  mute?: boolean;
}

export interface ChallengeRequirement {
  description: string;
  /** true/false, or 0–1 for how much of the problem is solved (partial credit). */
  test: (bubbles: SoundBubble[]) => boolean | number;
  /** A safeguard ("don't break anything else"): it earns no credit itself, it only scales the score down. */
  guard?: boolean;
  hint: string;
}

export interface Challenge {
  id: string;
  title: string;
  /** Short name for the challenge bar (the full title shows when it's open). */
  shortTitle?: string;
  /** What's wrong (for teachers; not shown to students). */
  flawedDescription: string;
  /** Shown under the title: helpful, without giving the answer away. */
  taskGoal: string;
  /** An extra question in the "Explain your fix" box. */
  explainPrompt?: string;
  initialBubbles: SoundBubble[];
  requirements: ChallengeRequirement[];
}

export interface ExampleTrack {
  id: string;
  title: string;
  genre: string;
  bpm: number;
  description: string;
  audioUrl?: string;
  youtubeId?: string;
  bubbles: SoundBubble[];
}

export interface StudentSubmission {
  version: string;
  studentName: string;
  timestamp: string;
  challengeScores: Record<string, number>;
  totalStars: number;
  maxStars: number;
  sandboxSnapshot: {
    bubbles: SoundBubble[];
    songDuration: number;
  };
  signature: string;
  /** "Explain your fix" text for each challenge, by challenge id. */
  explanations?: Record<string, string>;
  /** "Diagram a Song" results, by teacher song id. */
  songResults?: Record<string, import('./utils/songMatch').SongResult>;
  /** "My 3 Songs": the student's own songs, each with its own diagram. */
  mySongs?: MySong[];
  /** The assignment the student was working from (from the teacher's link). */
  assignment?: import('./utils/assignment').Assignment;
  /** Challenges the student checked at least once, even at 0%. */
  challengesTried?: string[];
}

/** One of a student's own songs ("My 3 Songs"): which song it is, and their diagram of it. */
export interface MySong {
  youtubeId: string | null;
  title: string;
  artist: string;
  bubbles: SoundBubble[];
  /** Loaded from someone's code (Teacher tools → Import a code). Stays set after editing. */
  imported?: boolean;
  /**
   * An MP3 (or other audio file) from the student's computer, for songs YouTube won't play at
   * school. Only its name and length are kept — the file itself never leaves their computer.
   */
  audioFile?: { name: string; duration: number } | null;
}

/** A teacher-chosen "Diagram a Song" song: a YouTube video plus the answer-key diagram. */
export interface DiagramSong {
  id: string;
  youtubeId: string;
  title: string;
  artist: string;
  /** The answer key. Empty until the teacher builds it. */
  bubbles: SoundBubble[];
}

export interface RosterStudentRow {
  studentName: string;
  timestamp: string;
  totalStars: number;
  maxStars: number;
  percentage: number;
  /** Done = every assigned part attempted. */
  status: 'Done' | 'Missing parts';
  /** Parts of the assignment, each with its score. */
  parts?: import('./utils/assignment').PartResult[];
  /** Turned in under a different assignment than most of the class. */
  otherAssignment?: boolean;
  rawCode: string;
  submission: StudentSubmission;
  /** True when the same student name appears with more than one different code. */
  hasMultipleSubmissions?: boolean;
  /** Possible copying: imported songs, or songs nearly identical to another student's. */
  flags?: string[];
}

export interface TourStep {
  title: string;
  subtitle: string;
  content: string;
  targetId?: string;
  highlightCoordinates?: { x: string; y: string; w: string; h: string };
}
