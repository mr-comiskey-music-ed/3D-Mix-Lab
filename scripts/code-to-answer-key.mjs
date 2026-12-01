#!/usr/bin/env node
/**
 * Turn a Mix Lab code (from the Turn In tab) into a "Diagram a Song" answer key.
 *
 *   node scripts/code-to-answer-key.mjs <code> <song number 1-3> [diagram-song id]
 *
 * Takes that song from the code (its YouTube link, title, artist and diagram) and writes it
 * into src/data/diagramSongs.json: it replaces the Diagram a Song with the given id, or the
 * one with the same YouTube video, or is added as a new song.
 */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const [code, songArg = '1', targetId] = process.argv.slice(2);
if (!code || !code.startsWith('VML2-')) {
  console.error('Usage: node scripts/code-to-answer-key.mjs <VML2-code> <song 1-3> [song id]');
  process.exit(1);
}

const body = code.trim().slice(5);
const dot = body.lastIndexOf('.');
const b64 = body.slice(0, dot).replace(/-/g, '+').replace(/_/g, '/');
const p = JSON.parse(zlib.inflateSync(Buffer.from(b64, 'base64')).toString('utf8'));

const CATEGORIES = ['vocals', 'drums', 'bass', 'guitars', 'keys', 'synths', 'keys_synth', 'orchestral', 'fx'];
const n = Number(songArg) - 1;
const packed = Array.isArray(p.m) ? p.m[n] : n === 0 ? ['', '', '', p.d || 210, p.b || []] : null;
if (!packed || !packed[4]?.length) {
  console.error(`Song ${songArg} in this code has no instruments.`);
  process.exit(1);
}
const [youtubeId, title, artist, d, rows] = packed;

const bubbles = rows.map((row, i) => {
  const [name, cat, color, x, y, volume, width, height, saturation, reverb, compression, ex = {}] = row;
  const id = `key-${i + 1}-${String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return {
    id,
    name,
    category: CATEGORIES[cat] ?? 'fx',
    color: `#${color}`,
    x, y, z: ex.z ?? 100 - volume,
    width, height, volume, saturation, reverb, compression,
    notes: ex.o ?? '',
    regions: ex.r
      ? ex.r.map(([start, end], j) => ({ id: `${id}-r${j}`, start, end }))
      : [{ id: `${id}-r0`, start: 0, end: d }],
  };
});

const file = path.resolve(process.cwd(), 'src/data/diagramSongs.json');
const songs = JSON.parse(fs.readFileSync(file, 'utf8'));
let idx = targetId ? songs.findIndex((s) => s.id === targetId) : -1;
if (idx < 0 && youtubeId) idx = songs.findIndex((s) => s.youtubeId === youtubeId);
const prev = idx >= 0 ? songs[idx] : null;
const song = {
  id: prev?.id ?? targetId ?? `song-${songs.length + 1}`,
  youtubeId: youtubeId || prev?.youtubeId || '',
  title: title || prev?.title || '',
  artist: artist || prev?.artist || '',
  bubbles,
};
if (idx >= 0) songs[idx] = song;
else songs.push(song);
fs.writeFileSync(file, JSON.stringify(songs, null, 2) + '\n');
console.log(`${idx >= 0 ? 'Updated' : 'Added'} "${song.title || song.id}" (${song.youtubeId}) with ${bubbles.length} instruments.`);
