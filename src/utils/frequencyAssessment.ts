import { SoundBubble } from '../types';

export interface FrequencyAssessment {
  hasWarning: boolean;
  type:
    | 'bass_too_high'
    | 'treble_too_low'
    | 'mid_too_low'
    | 'mid_too_high'
    | 'strings_horns_too_low'
    | 'strings_horns_too_high';
  title: string;
  message: string;
  /** Just why it matters (no "X usually sits…"), for where the range is already shown. */
  reason: string;
  expectedRange: string;
  recommendation: string;
}

export interface InstrumentFrequencyTarget {
  categoryLabel: string;
  min: number;
  max: number;
  formattedRange: string;
  description: string;
}

/**
 * 0%–30%: Bass instruments & low drums
 * (Kick/bass drums, 808s, electric bass, bass synth, tuba, double bass)
 */
export function isBassInstrument(name: string, category?: string): boolean {
  if (category === 'bass') return true;
  const n = name.toLowerCase().trim();
  if (n.includes('kick')) return true;
  if (n.includes('808')) return true;
  if (n.includes('bass') && !n.includes('bassoon')) return true;
  if (n.includes('tuba') || n.includes('sousaphone')) return true;
  if (n.includes('double bass') || n.includes('contrabass') || n.includes('upright bass')) return true;
  return false;
}

/**
 * 75%–100%: Hi-hats, shakers, tambourine, triangle, crash/ride
 */
export function isHighTrebleInstrument(name: string, category?: string): boolean {
  const n = name.toLowerCase().trim();
  if (n.includes('hi-hat') || n.includes('hihat') || n.includes('hats')) return true;
  if (n.includes('shaker') || n.includes('maraca') || n.includes('cabasa')) return true;
  if (n.includes('tambourine')) return true;
  if (n.includes('triangle')) return true;
  if (n.includes('crash') || n.includes('ride') || n.includes('cymbal') || n.includes('splash') || n.includes('china')) return true;
  if (n.includes('bell') || n.includes('chime')) return true;
  return false;
}

/**
 * 30%–90%: Everything in the strings/horns section of the instrument palette
 * (Violin, Cello, String Section, Brass/Horn Section, Saxophone, Trumpet, Flute, etc.)
 */
export function isStringsHornsSection(name: string, category?: string): boolean {
  // Exclude bass instruments like Tuba and Double Bass which are classified under Bass
  if (isBassInstrument(name, category)) return false;

  if (category === 'orchestral') return true;
  const n = name.toLowerCase().trim();
  if (n.includes('string') || n.includes('violin') || n.includes('cello') || n.includes('viola')) return true;
  if (n.includes('horn') || n.includes('brass') || n.includes('sax') || n.includes('trumpet') || n.includes('trombone')) return true;
  if (n.includes('flute') || n.includes('woodwind') || n.includes('orchestral') || n.includes('french horn')) return true;
  return false;
}

/**
 * 30%–80%: Snare, Tom, Vocals, Piano, Electric Piano, Organ, Guitars
 */
export function isMidHarmonicInstrument(name: string, category?: string): boolean {
  // Exclude bass instruments and high treble instruments
  if (isBassInstrument(name, category)) return false;
  if (isHighTrebleInstrument(name, category)) return false;
  if (isStringsHornsSection(name, category)) return false;

  const n = name.toLowerCase().trim();

  // Snare
  if (n.includes('snare')) return true;

  // Tom
  if (n.includes('tom')) return true;

  // Vocals
  if (category === 'vocals' || n.includes('vocal') || n.includes('vox') || n.includes('voice')) return true;

  // Piano & Electric Piano
  if (n.includes('piano') || n.includes('rhodes') || n.includes('wurlitzer')) return true;

  // Organ
  if (n.includes('organ') || n.includes('b3') || n.includes('hammond')) return true;

  // Guitars (Acoustic, Electric, Lead, Rhythm)
  if (category === 'guitars' || n.includes('guitar') || n.includes('guit')) return true;

  return false;
}

/**
 * Returns the target frequency range definition for an instrument.
 */
/**
 * The label shown with an instrument's guideline: the same names as the instrument palette,
 * except drums & percussion, whose parts live in different ranges (kick, snare, toms, cymbals).
 */
const PALETTE_LABELS: Record<string, string> = {
  vocals: 'Vocals',
  bass: 'Bass',
  guitars: 'Guitars',
  keys: 'Keys/Synth',
  synths: 'Keys/Synth',
  keys_synth: 'Keys/Synth',
  orchestral: 'Strings/Horns',
  fx: 'FX',
};
function guidelineLabel(name: string, category: string | undefined, drumLabel: string): string {
  if (category && category !== 'drums' && PALETTE_LABELS[category]) return PALETTE_LABELS[category];
  const n = name.toLowerCase();
  if (n.includes('snare')) return 'Snare';
  if (n.includes('tom')) return 'Toms';
  return drumLabel;
}

/**
 * Each guideline is a span of the room's frequency bands (the same names as on the walls).
 * Band edges as 0–100 heights: Sub | 60 Hz | Lows | 250 Hz | Low-Mids | 500 Hz | Mids | 2 kHz |
 * Hi-Mids | 6 kHz | Highs.
 */
const yOfHz = (hz: number) => Math.round((Math.log10(hz / 20) / 3) * 1000) / 10;
const EDGE = { lows: yOfHz(60), lowMids: yOfHz(250), hiMids: yOfHz(2000), highs: yOfHz(6000) };

interface Zone {
  label: string;
  /** How the range reads in a sentence ("in the Low-Mids to Hi-Mids"). */
  span?: string;
  min: number;
  max: number;
  bands: string;
  tooHigh: string;
  tooLow: string;
}
const spanOf = (z: Zone) => z.span ?? `in the ${z.bands.replace(' – ', ' to ')}`;
const ZONES: Record<string, Omit<Zone, 'label'>> = {
  bass: {
    min: 0,
    max: EDGE.lowMids,
    bands: 'Sub – Lows',
    tooHigh: 'Up here it loses its weight and crowds the low-mids.',
    tooLow: '',
  },
  high: {
    min: EDGE.hiMids,
    max: 100,
    bands: 'Hi-Mids – Highs',
    tooHigh: '',
    tooLow: 'Down here it crowds the vocals and other mid-range parts.',
  },
  orchestral: {
    min: EDGE.lows,
    max: EDGE.highs,
    bands: 'Lows – Hi-Mids',
    tooHigh: 'Up in the Highs it thins out and clashes with the cymbals.',
    tooLow: 'Down in the Sub it muddies the kick and bass.',
  },
  guitar: {
    // Guitars, piano and keys carry real body down to ~200 Hz, so they aren't flagged until below that.
    min: yOfHz(200),
    max: EDGE.highs,
    bands: '200 Hz – Hi-Mids',
    span: 'between about 200 Hz and the Hi-Mids',
    tooHigh: 'Up in the Highs it clashes with the cymbals.',
    tooLow: 'Down here it gets boomy and masks the kick and bass.',
  },
  mid: {
    min: EDGE.lowMids,
    max: EDGE.highs,
    bands: 'Low-Mids – Hi-Mids',
    tooHigh: 'Up in the Highs it clashes with the cymbals.',
    tooLow: 'Down here it gets boomy and masks the kick and bass.',
  },
};

function rawZone(name: string, category?: string): Zone | null {
  if (isBassInstrument(name, category)) return { label: guidelineLabel(name, category, 'Bass / Low Drums'), ...ZONES.bass };
  // Every synth except Synth Bass (caught just above) uses the same guide as piano and keys,
  // even Synth Bells, Synth Strings and Synth Brass.
  const lower = name.toLowerCase();
  const synthy =
    category === 'keys_synth' || category === 'keys' || category === 'synths' ||
    ['synth', 'pad', 'arp', 'pluck', 'keys', 'keyboard'].some((w) => lower.includes(w));
  if (synthy && !lower.includes('glock') && !lower.includes('celesta'))
    // Same range as guitars (down to 200 Hz). Synth Bells ring on up into the Highs.
    return lower.includes('bell')
      ? { label: 'Keys/Synth', ...ZONES.guitar, max: 100, bands: '200 Hz – Highs', span: 'between about 200 Hz and the Highs' }
      : { label: 'Keys/Synth', ...ZONES.guitar };
  if (isHighTrebleInstrument(name, category)) return { label: guidelineLabel(name, category, 'Cymbals & High Percussion'), ...ZONES.high };
  if (isStringsHornsSection(name, category)) return { label: guidelineLabel(name, category, 'Strings/Horns'), ...ZONES.orchestral };
  const n = name.toLowerCase();
  if (isMidHarmonicInstrument(name, category) && (category === 'guitars' || n.includes('guitar') || n.includes('guit')))
    return { label: guidelineLabel(name, category, 'Guitars'), ...ZONES.guitar };
  if (isMidHarmonicInstrument(name, category) && /piano|rhodes|wurlitzer|organ|b3|hammond|keys/.test(n))
    return { label: 'Keys/Synth', ...ZONES.guitar };
  if (isMidHarmonicInstrument(name, category)) return { label: guidelineLabel(name, category, 'Mids'), ...ZONES.mid };
  if (n.includes('glock') || n.includes('celesta')) return { label: 'Keys/Synth', ...ZONES.high };
  return null;
}

/**
 * Why a sound can't really sit outside its range. Mostly it's physics: the instrument doesn't make
 * sound at those frequencies (a tambourine has nothing down in the Lows; a kick has nothing up in the
 * Highs), so there's nothing there to mix. Keys, synths and guitars are the exception: they can play low, but
 * a part down there muddies the kick and bass.
 */
function explain(z: Zone, name: string, category?: string): Zone {
  const n = name.toLowerCase();
  const say = (tooHigh: string, tooLow: string): Zone => ({ ...z, tooHigh, tooLow });
  if (n.includes('glock') || n.includes('celesta'))
    return say('', "It doesn't make sound this low. It's all bright, high notes.");
  if (z.label === 'Keys/Synth' || n.includes('piano') || n.includes('organ') || n.includes('rhodes'))
    return say(
      'The notes it plays sit lower, even though some of its harmonics ring up here.',
      'It can play this low, but here it muddies the kick and bass.'
    );
  switch (z.bands) {
    case 'Sub – Lows':
      return n.includes('kick') || n.includes('808') || category === 'drums'
        ? say("A kick doesn't make sound up here, just a little beater click.", '')
        : say("Its notes don't reach this high, just a little string noise.", '');
    case 'Hi-Mids – Highs':
      return say('', "It doesn't make sound this low. It's all sizzle up high.");
    case 'Lows – Hi-Mids':
      return say(
        'The notes it plays sit lower, even though some of its harmonics ring up here.',
        "It doesn't make sound this low. (Tuba and double bass count as bass.)"
      );
    case '200 Hz – Hi-Mids':
      return say(
        'The notes it plays sit lower, even though some of its harmonics ring up here.',
        'Its lowest notes can reach this low, but here they muddy the kick and bass.'
      );
  }
  if (category === 'vocals' || n.includes('vocal') || n.includes('vox') || n.includes('voice'))
    return say(
      'The notes it sings sit lower, even though some of its harmonics ring up here.',
      "A voice doesn't make sound this low."
    );
  if (n.includes('snare') || n.includes('tom'))
    return say(
      "Up here is just stick crack and rattle, not its body.",
      "Its body sits higher. It doesn't make sound this low."
    );
  return say("It doesn't really make sound up in the Highs.", "It doesn't really make sound this low.");
}

function zoneFor(name: string, category?: string): Zone | null {
  const z = rawZone(name, category);
  return z ? explain(z, name, category) : null;
}

export function getInstrumentTargetRange(bubble: { name: string; category?: string }): InstrumentFrequencyTarget | null {
  const z = zoneFor(bubble.name, bubble.category);
  if (!z) return null;
  return { categoryLabel: z.label, min: z.min, max: z.max, formattedRange: z.bands, description: spanOf(z) };
}

/**
 * A gentle nudge when an instrument sits outside the bands it usually lives in.
 */
export function getFrequencyAssessment(bubble: { name: string; category?: string; y: number }): FrequencyAssessment | null {
  const { name, category, y } = bubble;
  const z = zoneFor(name, category);
  if (!z) return null;
  const high = y > z.max;
  const low = y < z.min;
  if (!high && !low) return null;
  const type: FrequencyAssessment['type'] = isBassInstrument(name, category)
    ? 'bass_too_high'
    : isHighTrebleInstrument(name, category)
      ? 'treble_too_low'
      : isStringsHornsSection(name, category)
        ? high
          ? 'strings_horns_too_high'
          : 'strings_horns_too_low'
        : high
          ? 'mid_too_high'
          : 'mid_too_low';
  return {
    hasWarning: true,
    type,
    title: high ? 'Higher than usual' : 'Lower than usual',
    message: `${name} usually sits ${spanOf(z)}. ${high ? z.tooHigh : z.tooLow}`.trim(),
    reason: (high ? z.tooHigh : z.tooLow) || `It usually sits ${spanOf(z)}.`,
    expectedRange: z.bands,
    recommendation: `Try moving it ${high ? 'down' : 'up'} so it sits ${spanOf(z)}.`,
  };
}
