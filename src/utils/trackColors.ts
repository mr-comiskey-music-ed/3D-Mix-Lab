import { SoundBubble } from '../types';

/**
 * Track colors by instrument type, so a diagram reads at a glance:
 *   vocals = pinks · drums & percussion = reds, oranges, yellows · bass = purples
 *   guitars = greens · keys & synths = cyans/teals · strings & horns = light blues · FX = grays
 * Shades within a family tell similar parts apart (kick vs. snare, lead vs. backing vocal).
 */
export const CATEGORY_COLORS: Record<SoundBubble['category'], string> = {
  vocals: '#ec4899',
  drums: '#f97316',
  bass: '#8b5cf6',
  guitars: '#22c55e',
  keys: '#06b6d4',
  synths: '#06b6d4',
  keys_synth: '#06b6d4',
  orchestral: '#60a5fa',
  fx: '#94a3b8',
};

export function trackColor(category: SoundBubble['category'], name: string): string {
  const n = name.toLowerCase();
  const has = (re: RegExp) => re.test(n);
  switch (category) {
    case 'vocals':
      return has(/back|bgv|harmon|choir|double|ad.?lib|stack|group|gang/) ? '#d946ef' : '#ec4899';
    case 'drums':
      if (has(/kick|808|bass drum/)) return '#ef4444';
      if (has(/snare|clap|rim|click|snap/)) return '#f97316';
      if (has(/tom/)) return '#c2410c';
      if (has(/hat|cymbal|crash|ride|splash/)) return '#facc15';
      if (has(/conga|bongo|timbale|djembe|cajon|tabla/)) return '#fb923c';
      if (has(/shaker|tamb|triangle|cowbell|bell|guiro|clave|block/)) return '#f59e0b';
      return '#fdba74';
    case 'bass':
      if (has(/808|sub/)) return '#7c3aed';
      if (has(/synth/)) return '#a855f7';
      if (has(/upright|double|acoustic/)) return '#6d28d9';
      if (has(/tuba/)) return '#5b21b6';
      return '#8b5cf6';
    case 'guitars':
      if (has(/acoustic|nylon|a guit|a\. guit/)) return has(/lead|solo/) ? '#86efac' : '#16a34a';
      if (has(/lead|solo/)) return '#4ade80';
      if (has(/steel|slide|banjo|mandolin|ukulele|uke/)) return '#65a30d';
      return '#22c55e';
    case 'keys':
    case 'synths':
    case 'keys_synth':
      if (has(/organ/)) return '#0891b2';
      if (has(/electric piano|rhodes|wurli|\bep\b|e\. ?piano/)) return '#22d3ee';
      if (has(/piano|keys/)) return '#06b6d4';
      if (has(/pad|string|atmos/)) return '#2dd4bf';
      if (has(/lead|brass|siren/)) return '#14b8a6';
      if (has(/pluck|bell|arp|glock|vibe|marimba|celest/)) return '#67e8f9';
      return '#5eead4';
    case 'orchestral':
      if (has(/string|violin|viola|cello|harp/)) return '#93c5fd';
      if (has(/sax|flute|clarinet|oboe|bassoon|wood/)) return '#3b82f6';
      return '#60a5fa';
    case 'fx':
      return has(/vocal|vox|voice/) ? '#cbd5e1' : '#94a3b8';
    default:
      return '#94a3b8';
  }
}

/** Give a track its type's color. */
export const withTrackColor = <T extends Pick<SoundBubble, 'category' | 'name' | 'color'>>(b: T): T => ({
  ...b,
  color: trackColor(b.category, b.name),
});

/**
 * Every color the app (and its answer keys, challenges and examples) used to hand out by
 * default. A saved track still wearing one of these gets the new color for its type; a color
 * a student picked themselves is left alone.
 */
const OLD_DEFAULTS = new Set(
  (
    '#0284c7 #047857 #059669 #065f46 #06b6d4 #0ea5e9 #10b981 #16b4e9 #1d4ed8 #2563eb #34d399 #38bdf8 ' +
    '#3b82f6 #3f35d0 #5b21b6 #60a5fa #6366f1 #6d28d9 #6ee7b7 #79abfb #7c3aed #7dd3fc #818cf8 #84cc16 ' +
    '#8b5cf6 #93c5fd #a5b4fc #a7f3d0 #a855f7 #af4518 #b45309 #bbe916 #ca8a04 #d68751 #d97706 #e11d48 ' +
    '#ea580c #eab308 #ec4899 #ef4444 #f43f5e #f472b6 #f59e0b #f73be7 #f97316 #fbbf24 #fcd34d #fd883a #fef08a'
  ).split(' ')
);

export function refreshTrackColor<T extends Pick<SoundBubble, 'category' | 'name' | 'color'>>(b: T): T {
  return typeof b.color === 'string' && OLD_DEFAULTS.has(b.color.toLowerCase()) ? withTrackColor(b) : b;
}
