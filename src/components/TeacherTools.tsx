import React, { useState } from 'react';
import { Download, AlertCircle, Link2 } from 'lucide-react';
import { Assignment, FULL_ASSIGNMENT, assignmentLink } from '../utils/assignment';
import { DIAGRAM_SONGS } from '../data/diagramSongs';
import { MIXING_CHALLENGES } from '../data/challenges';
import { MySong } from '../types';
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
 * Teacher tools on the Turn In tab: import any Turn In code's songs into My 3 Songs (to edit
 * a Diagram a Song answer key, import its code, change it, and send the new code).
 */
export const TeacherTools: React.FC<TeacherToolsProps> = ({ mySongs, onLoadIntoMySong }) => {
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

  const slotOptions = mySongs.map((s, i) => (
    <option key={i} value={i}>
      My Song {i + 1}
      {s.bubbles.length ? ` (now: ${songLabel(s)})` : ' (empty)'}
    </option>
  ));

  return (
    <div className="ml-card grid gap-3" style={{ padding: '18px 20px' }}>
      <h3 className="ml-display flex items-center gap-2" style={{ fontSize: 17 }}>
        <Download className="w-4 h-4" />
        Bring in a code
      </h3>
      <p className="ml-muted" style={{ fontSize: 13, marginTop: -4 }}>
        Paste any Turn In code to load its songs into your own My 3 Songs. Imported songs are marked, and the mark shows on
        the class roster if they're turned in.
      </p>
      <div className="flex flex-col sm:flex-row gap-2.5">
        <textarea
          aria-label="Code to import"
          rows={2}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Paste a VML2-... code"
          className="ml-input flex-1 resize-none"
          style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11.5, padding: '8px 10px' }}
        />
        <button
          onClick={readCode}
          disabled={!code.trim()}
          className="ml-primary sm:self-start disabled:opacity-60"
          style={{ width: 'auto', padding: '8px 18px', whiteSpace: 'nowrap' }}
        >
          Read code
        </button>
      </div>
      {importError && (
        <p className="ml-guide off flex items-start gap-1.5" style={{ display: 'flex', justifyContent: 'flex-start', padding: '6px 10px', fontSize: 12.5 }}>
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {importError}
        </p>
      )}
      {imported && (
        <div className="grid gap-2" style={{ fontSize: 12.5 }}>
          <p>
            From <b>{imported.name}</b>:
          </p>
          {imported.songs.map((s, i) => (
            <div key={i} className="ml-inst flex flex-wrap items-center gap-2">
              <span className="flex-1 min-w-[140px] truncate">
                <b>Song {i + 1}:</b> {songLabel(s)} <span className="ml-muted">· {s.bubbles.length} sounds</span>
              </span>
              {s.bubbles.length > 0 || s.youtubeId ? (
                <>
                  <select
                    aria-label={`Slot for song ${i + 1}`}
                    className="ml-input"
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
                    className="ml-btn"
                    style={{ background: 'var(--sun)' }}
                  >
                    Load
                  </button>
                </>
              ) : (
                <span className="ml-muted">empty</span>
              )}
            </div>
          ))}
          {note && <p className="ml-nudge">{note}</p>}
        </div>
      )}
    </div>
  );
};

/**
 * Build an assignment link: students who open it are graded only on what's ticked here.
 * The choices ride along inside each student's Turn In code.
 */
export const AssignmentBuilder: React.FC = () => {
  const [a, setA] = useState<Assignment>({ ...FULL_ASSIGNMENT, title: '', diagramSongs: [], challenges: [], mySongs: 3 });
  const [copied, setCopied] = useState(false);
  const set = (patch: Partial<Assignment>) => {
    setA((prev) => ({ ...prev, ...patch }));
    setCopied(false);
  };
  const toggle = (key: 'diagramSongs' | 'challenges', id: string) =>
    set({ [key]: a[key].includes(id) ? a[key].filter((x) => x !== id) : [...a[key], id] } as Partial<Assignment>);
  const ready = a.title.trim() && (a.mySongs > 0 || a.diagramSongs.length > 0 || a.challenges.length > 0);
  const link = ready ? assignmentLink({ ...a, title: a.title.trim() }) : '';
  const check = (on: boolean) => ({
    width: 18,
    height: 18,
    borderRadius: 6,
    border: '2px solid var(--ink)',
    background: on ? 'var(--sun)' : '#fff',
    display: 'grid',
    placeItems: 'center',
    fontSize: 11,
    fontWeight: 900,
    flex: 'none' as const,
  });
  const Box = ({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) => (
    <button type="button" onClick={onClick} className="flex items-center gap-2 text-left" style={{ fontSize: 13 }} aria-pressed={on}>
      <span style={check(on)}>{on ? '✓' : ''}</span>
      <span>{label}</span>
    </button>
  );

  return (
    <div className="ml-card grid gap-3" style={{ padding: '18px 20px' }}>
      <h3 className="ml-display flex items-center gap-2" style={{ fontSize: 17 }}>
        <Link2 className="w-4 h-4" />
        Make an assignment link
      </h3>
      <p className="ml-muted" style={{ fontSize: 13, marginTop: -4 }}>
        Students who open the link are graded only on what you tick here. Anything they start counts for at least 50%;
        parts they never start count 0. Post the link in Google Classroom.
      </p>

      <label className="grid gap-1">
        <span className="font-bold" style={{ fontSize: 13 }}>Assignment name</span>
        <input
          className="ml-input"
          style={{ padding: '7px 10px' }}
          value={a.title}
          maxLength={80}
          placeholder="e.g. Unit 2: Mixing in 3D"
          onChange={(e) => set({ title: e.target.value })}
        />
      </label>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="grid gap-2 content-start">
          <b style={{ fontSize: 13 }}>My 3 Songs</b>
          <label className="flex items-center gap-2" style={{ fontSize: 13 }}>
            Songs to diagram
            <select className="ml-input" value={a.mySongs} onChange={(e) => set({ mySongs: Number(e.target.value) })}>
              {[0, 1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? 'None' : n}
                </option>
              ))}
            </select>
          </label>
          {a.mySongs > 0 && (
            <label className="flex items-center gap-2" style={{ fontSize: 13 }}>
              Sounds for full credit
              <input
                type="number"
                min={1}
                max={20}
                className="ml-input w-16"
                value={a.minSounds}
                onChange={(e) => set({ minSounds: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })}
              />
            </label>
          )}
        </div>

        <div className="grid gap-2 content-start">
          <b style={{ fontSize: 13 }}>Diagram a Song</b>
          {DIAGRAM_SONGS.map((s) => (
            <Box key={s.id} on={a.diagramSongs.includes(s.id)} label={`${s.title}${s.artist ? ` — ${s.artist}` : ''}`} onClick={() => toggle('diagramSongs', s.id)} />
          ))}
        </div>

        <div className="grid gap-2 content-start">
          <b style={{ fontSize: 13 }}>Challenges</b>
          {MIXING_CHALLENGES.map((c, i) => (
            <Box key={c.id} on={a.challenges.includes(c.id)} label={`#${i + 1} ${c.title.split(': ')[1] || c.title}`} onClick={() => toggle('challenges', c.id)} />
          ))}
          {a.challenges.length > 0 && (
            <div className="pt-1">
              <Box on={a.explain} label='"Explain your fix" counts (20% of each challenge)' onClick={() => set({ explain: !a.explain })} />
            </div>
          )}
        </div>
      </div>

      {ready ? (
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch">
          <input readOnly className="ml-input flex-1" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11.5, padding: '7px 10px' }} value={link} onFocus={(e) => e.target.select()} />
          <button
            className="ml-primary"
            style={{ width: 'auto', padding: '7px 18px', whiteSpace: 'nowrap' }}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied(true);
              } catch {
                /* the box is selectable as a fallback */
              }
            }}
          >
            {copied ? 'Copied!' : 'Copy link'}
          </button>
        </div>
      ) : (
        <p className="ml-muted" style={{ fontSize: 12.5 }}>Name the assignment and pick at least one part to get a link.</p>
      )}
    </div>
  );
};
