import React, { useState } from 'react';
import { Download, Pencil, AlertCircle } from 'lucide-react';
import { DiagramSong, MySong } from '../types';
import { DIAGRAM_SONGS } from '../data/diagramSongs';
import { loadJSON, isAuthoringMode } from '../utils/storage';
import { decodeStudentSubmission } from '../utils/serialization';

interface TeacherToolsProps {
  /** Your own three songs (My 3 Songs), so you can see what a load would replace. */
  mySongs: MySong[];
  /** Put a song (YouTube link, title, artist, diagram) into one of your My 3 Songs slots; `open` goes there. */
  onLoadIntoMySong: (slot: number, song: MySong, open: boolean) => void;
}

const copySong = (s: MySong): MySong => ({
  ...s,
  bubbles: s.bubbles.map((b) => ({ ...b, regions: (b.regions || []).map((r) => ({ ...r })) })),
});

const songLabel = (s: { title: string; artist: string }) =>
  s.title.trim() ? `${s.title.trim()}${s.artist.trim() ? ` — ${s.artist.trim()}` : ''}` : '(no title)';

/**
 * Teacher tools on the Turn In tab (teacher mode only):
 *  - open a Diagram a Song answer key in My 3 Songs to edit it
 *  - import any Turn In code's songs into My 3 Songs
 */
export const TeacherTools: React.FC<TeacherToolsProps> = ({ mySongs, onLoadIntoMySong }) => {
  // Diagram a Song: unsaved teacher edits (Diagram a Song → Teacher tools) win over the published list.
  const [keys] = useState<DiagramSong[]>(() => loadJSON<DiagramSong[] | null>('diagramSongsDraft:v1', null) ?? DIAGRAM_SONGS);
  const [keyIdx, setKeyIdx] = useState(0);
  const [keySlot, setKeySlot] = useState(0);

  const [code, setCode] = useState('');
  const [imported, setImported] = useState<{ name: string; songs: MySong[]; slots: number[] } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = (slot: number, song: MySong, open: boolean) => {
    const current = mySongs[slot];
    if (current && current.bubbles.length > 0) {
      const ok = window.confirm(
        `Replace My Song ${slot + 1} (${songLabel(current)}, ${current.bubbles.length} instruments) with ${songLabel(song)}?`
      );
      if (!ok) return false;
    }
    onLoadIntoMySong(slot, copySong(song), open);
    return true;
  };

  const readCode = async () => {
    setImportError(null);
    setImported(null);
    const res = await decodeStudentSubmission(code);
    if (!res.success || !res.submission) {
      setImportError(res.error || "Couldn't read that code.");
      return;
    }
    const sub = res.submission;
    // Codes from before My 3 Songs hold one Sandbox mix: treat it as Song 1.
    const songs: MySong[] = sub.mySongs?.length
      ? sub.mySongs
      : [{ youtubeId: null, title: '', artist: '', bubbles: sub.sandboxSnapshot?.bubbles || [] }];
    setImported({ name: sub.studentName, songs, slots: songs.map((_, i) => Math.min(i, 2)) });
  };

  const panel = 'bg-slate-900/70 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3';
  const select = 'bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500';
  const slotOptions = mySongs.map((s, i) => (
    <option key={i} value={i}>
      My Song {i + 1}
      {s.bubbles.length ? ` (now: ${songLabel(s)})` : ' (empty)'}
    </option>
  ));

  return (
    <div className={`grid grid-cols-1 gap-6 ${isAuthoringMode ? 'lg:grid-cols-2' : ''}`}>
      {/* Edit an answer key (teacher mode only: it shows the answers) */}
      {isAuthoringMode && (
      <div className={panel}>
        <div className="flex items-center gap-2 text-amber-400">
          <Pencil className="w-4 h-4" />
          <h3 className="font-bold text-sm text-white">Edit a Diagram a Song answer key</h3>
        </div>
        <p className="text-xs text-slate-400">
          Opens the song's current answer key in one of your My 3 Songs slots, with its YouTube video, so you can change it
          with all the usual tools.
        </p>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select aria-label="Diagram a Song song" className={select} value={keyIdx} onChange={(e) => setKeyIdx(Number(e.target.value))}>
            {keys.map((k, i) => (
              <option key={k.id} value={i}>
                {songLabel(k)} ({k.bubbles.length ? `${k.bubbles.length} instruments` : 'no answer key yet'})
              </option>
            ))}
          </select>
          <span className="text-slate-500">into</span>
          <select aria-label="My 3 Songs slot" className={select} value={keySlot} onChange={(e) => setKeySlot(Number(e.target.value))}>
            {slotOptions}
          </select>
        </div>
        <button
          disabled={!keys[keyIdx]}
          onClick={() => {
            const k = keys[keyIdx];
            load(keySlot, { youtubeId: k.youtubeId || null, title: k.title, artist: k.artist, bubbles: k.bubbles }, true);
          }}
          className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs disabled:opacity-50"
        >
          Open in My Song {keySlot + 1}
        </button>
        <p className="text-[11px] text-slate-500">
          When you're done: make a code here in Turn In and send it to be published, or use Diagram a Song → Teacher tools
          → "Song {keySlot + 1}" to set it as the answer key.
        </p>
      </div>
      )}

      {/* Import a code */}
      <div className={panel}>
        <div className="flex items-center gap-2 text-sky-400">
          <Download className="w-4 h-4" />
          <h3 className="font-bold text-sm text-white">Import a code</h3>
        </div>
        <p className="text-xs text-slate-400">
          Paste any Turn In code to load its songs into your My 3 Songs. Imported songs are marked, and the mark shows on
          the class list if they're turned in.
        </p>
        <textarea
          aria-label="Code to import"
          rows={2}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Paste a VML2-... code"
          className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-mono text-white focus:outline-none focus:border-indigo-500 resize-none"
        />
        <button
          onClick={readCode}
          disabled={!code.trim()}
          className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-xs disabled:opacity-50"
        >
          Read code
        </button>
        {importError && (
          <p className="text-xs text-rose-400 flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {importError}
          </p>
        )}
        {imported && (
          <div className="space-y-2 text-xs">
            <p className="text-slate-400">
              From <span className="text-white font-semibold">{imported.name}</span>:
            </p>
            {imported.songs.map((s, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 bg-slate-950 border border-slate-800 rounded-lg p-2">
                <span className="flex-1 min-w-[140px] truncate text-slate-200">
                  Song {i + 1}: {songLabel(s)} <span className="text-slate-500">· {s.bubbles.length} instruments</span>
                </span>
                {s.bubbles.length > 0 || s.youtubeId ? (
                  <>
                    <select
                      aria-label={`Slot for song ${i + 1}`}
                      className={select}
                      value={imported.slots[i]}
                      onChange={(e) =>
                        setImported({ ...imported, slots: imported.slots.map((v, j) => (j === i ? Number(e.target.value) : v)) })
                      }
                    >
                      {slotOptions}
                    </select>
                    <button
                      onClick={() => {
                        // Marked as imported: it shows on the class list if it's turned in.
                        if (load(imported.slots[i], { ...s, imported: true }, false)) {
                          setNote(`Loaded into My Song ${imported.slots[i] + 1}. Open My 3 Songs to edit it.`);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
                    >
                      Load
                    </button>
                  </>
                ) : (
                  <span className="text-slate-600">empty</span>
                )}
              </div>
            ))}
            {note && <p className="text-emerald-400">{note}</p>}
          </div>
        )}
      </div>
    </div>
  );
};
