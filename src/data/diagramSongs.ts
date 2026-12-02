import { withTrackColor } from '../utils/trackColors';
import { DiagramSong } from '../types';
import songs from './diagramSongs.json';

/**
 * Teacher-chosen songs for "Diagram a Song", with their answer keys. To change one: import its
 * code in Turn In → Teacher tools, edit it in My 3 Songs, make a new code, and run
 * scripts/code-to-answer-key.mjs with it.
 */
export const DIAGRAM_SONGS: DiagramSong[] = (songs as DiagramSong[]).map((s) => ({ ...s, bubbles: s.bubbles.map(withTrackColor) }));
