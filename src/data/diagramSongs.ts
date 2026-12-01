import { DiagramSong } from '../types';
import songs from './diagramSongs.json';

/**
 * Teacher-chosen songs for "Diagram a Song". Edit these in the app with ?teacher (or locally):
 * Diagram a Song → Teacher tools. They are saved to diagramSongs.json.
 */
export const DIAGRAM_SONGS: DiagramSong[] = songs as DiagramSong[];
