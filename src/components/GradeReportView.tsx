import React, { useEffect, useRef, useState } from 'react';
import { loadJSON, saveJSON } from '../utils/storage';
import { MySong, StudentSubmission, RosterStudentRow, ThemeMode } from '../types';
import { isSongDone, isSongStarted } from './MySongsBar';
import { needsSongName } from '../utils/mySongs';
import { TeacherTools, AssignmentBuilder } from './TeacherTools';
import { Assignment, gradeAgainst, listeningPrompts, assignmentSummary, FULL_ASSIGNMENT } from '../utils/assignment';
import {
  encodeStudentSubmission,
  decodeStudentSubmission,
  parseBatchRoster,
  generateRosterCSV,
  RosterParseResult,
  MAX_STARS,
} from '../utils/serialization';
import { SongResult } from '../utils/songMatch';
import { checksPassed, overallPercent, letterFor, TOTAL_CHECKS } from '../utils/progress';
import {
  GraduationCap,
  Lock,
  Copy,
  Check,
  Award,
  Star,
  Users,
  Search,
  Download,
  Upload,
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  Wrench,
  PenLine,
  Minus,
} from 'lucide-react';

interface GradeReportViewProps {
  challengeScores: Record<string, number>;
  /** The student's own 3 songs (all go into the code). */
  mySongs: MySong[];
  /** Teacher tools: load a song into one of your My 3 Songs slots (and optionally open it). */
  onLoadIntoMySong: (slot: number, song: MySong, open: boolean) => void;
  /** The class list lives in App so it survives switching tabs while reviewing students. */
  roster: RosterParseResult | null;
  onRosterChange: (roster: RosterParseResult | null) => void;
  rosterInput: string;
  onRosterInputChange: (text: string) => void;
  /** Open these students' mixes in the Sandbox one at a time, starting at `index`. */
  onReviewStudents: (rows: RosterStudentRow[], index: number) => void;
  theme?: ThemeMode;
  /** Student's "Explain your fix" answers and "Diagram a Song" results, included in the code. */
  explanations: Record<string, string>;
  songResults: Record<string, SongResult>;
  /** The assignment from the teacher's link (null = none opened: everything counts). */
  assignment?: Assignment | null;
  challengesTried?: string[];
}

/** Average final match across the songs a student diagrammed (null if none). */
export const songAverage = (results?: Record<string, SongResult>) => {
  const list = Object.values(results || {});
  return list.length ? Math.round(list.reduce((s, r) => s + r.match, 0) / list.length) : null;
};

const NAME_KEY = 'turnInName:v1';
const CODE_MADE_KEY = 'turnInCodeMade:v1';

export const GradeReportView: React.FC<GradeReportViewProps> = ({
  theme = 'dark',
  challengeScores,
  mySongs,
  onLoadIntoMySong,
  roster,
  onRosterChange,
  rosterInput: batchInput,
  onRosterInputChange: setBatchInput,
  onReviewStudents,
  explanations,
  songResults,
  assignment = null,
  challengesTried = [],
}) => {
  // The name is kept (and the code rebuilt) when the student leaves Turn In and comes back.
  const [studentName, setStudentName] = useState<string>(() => loadJSON(NAME_KEY, ''));
  useEffect(() => saveJSON(NAME_KEY, studentName), [studentName]);
  const [nameMissing, setNameMissing] = useState(false);
  // Nothing started yet: the first "Get my code" warns, a second press makes the code anyway.
  const [warnedEmpty, setWarnedEmpty] = useState(false);
  const progress = gradeAgainst(assignment || FULL_ASSIGNMENT, { mySongs, songResults, challengeScores, challengesTried, explanations });
  const nothingStarted = !progress.parts.some((p) => p.attempted);
  const partsStarted = progress.parts.filter((p) => p.attempted).length;
  const partsDone = progress.parts.filter((p) => p.raw >= 90).length;
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [hasCopied, setHasCopied] = useState(false);
  const [teacherOpen, setTeacherOpen] = useState(false);

  const rosterRows: RosterStudentRow[] = roster?.rows ?? [];
  const [isWorking, setIsWorking] = useState(false);

  const passedChecks = checksPassed(challengeScores);
  const gradePercentage = overallPercent(challengeScores);

  let letterGrade = 'F';
  if (gradePercentage >= 90) letterGrade = 'A';
  else if (gradePercentage >= 80) letterGrade = 'B';
  else if (gradePercentage >= 70) letterGrade = 'C';
  else if (gradePercentage >= 60) letterGrade = 'D';

  const makeCode = async () => {
    const code = await encodeStudentSubmission(studentName.trim(), challengeScores, mySongs, {
      explanations,
      songResults,
      assignment,
      challengesTried,
    });
    setGeneratedCode(code);
    setHasCopied(false);
  };
  // Coming back to Turn In after making a code: show an up-to-date one right away.
  const rebuilt = useRef(false);
  useEffect(() => {
    if (rebuilt.current) return;
    rebuilt.current = true;
    if (studentName.trim() && loadJSON(CODE_MADE_KEY, false)) void makeCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerateSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) {
      setNameMissing(true);
      document.getElementById('turnin-name')?.focus();
      return;
    }
    if (nothingStarted && !warnedEmpty) {
      setWarnedEmpty(true);
      return;
    }

    await makeCode();
    saveJSON(CODE_MADE_KEY, true);
    // Bring the code (and the last step) into view.
    requestAnimationFrame(() => document.getElementById('turnin-code')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' }));
  };

  const handleCopyCode = () => {
    if (!generatedCode) return;
    navigator.clipboard.writeText(generatedCode);
    setHasCopied(true);
    setTimeout(() => setHasCopied(false), 2500);
  };

  const handleProcessBatchRoster = async () => {
    if (!batchInput.trim()) return;
    setIsWorking(true);
    try {
      onRosterChange(await parseBatchRoster(batchInput));
    } finally {
      setIsWorking(false);
    }
  };

  const handleExportCSV = () => {
    if (rosterRows.length === 0) return;
    const csv = generateRosterCSV(rosterRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `3d_mix_lab_grades_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div id="grade-report-view" className="w-full h-full px-3 pb-3 overflow-y-auto">
      <div className="max-w-2xl mx-auto grid grid-cols-[minmax(0,1fr)] gap-3 pt-2">
        <div className="ml-card" style={{ padding: '20px 22px' }}>
          <h2 className="ml-display" style={{ fontSize: 20 }}>Turn in your work</h2>
          <p className="ml-muted mt-1" style={{ fontSize: 13 }}>
            Makes one code with your work for this assignment. Paste it into Google Classroom.
          </p>

          {/* The assignment: what counts, and how far along each part is */}
          {(() => {
            const a = assignment || FULL_ASSIGNMENT;
            const g = gradeAgainst(a, { mySongs, songResults, challengeScores, challengesTried, explanations });
            const counted = new Set(
              g.parts.filter((p) => p.kind === 'song' && p.attempted).map((p) => Number((p.label.match(/My Song (\d)/) || [])[1]) - 1)
            );
            const prompts = mySongs
              .map((s, i) => ({ i, list: a.mySongs ? listeningPrompts(s, a.minSounds) : [] }))
              .filter((x) => x.list.length && counted.has(x.i));
            return (
              <div className="grid grid-cols-[minmax(0,1fr)] gap-2 mt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <h3 className="ml-display" style={{ fontSize: 15 }}>{assignment ? assignment.title : 'No assignment link opened'}</h3>
                  <span className="ml-muted" style={{ fontSize: 12 }}>{assignment ? assignmentSummary(assignment) : 'everything counts'}</span>
                </div>
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
                  {g.parts.map((p, i) => {
                    const done = p.raw >= 90;
                    return (
                      <li key={i} className="ml-inst flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5" style={{ fontSize: 12.5 }}>
                        <span className="flex items-center gap-2 min-w-[11rem] flex-1">
                          {/* A status mark, not a control: a check when done, a pencil while in progress, a dash when not started. */}
                          <span
                            aria-hidden="true"
                            className="w-5 h-5 rounded-md shrink-0 grid place-items-center"
                            style={{
                              border: '1.5px solid var(--ink)',
                              background: done ? 'var(--sun)' : p.attempted ? 'var(--tint)' : 'var(--hair)',
                              color: 'var(--ink)',
                            }}
                          >
                            {done ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : p.attempted ? <PenLine className="w-3 h-3" strokeWidth={2.5} /> : <Minus className="w-3 h-3" strokeWidth={2.5} />}
                          </span>
                          <span className="font-semibold min-w-0 break-words">{p.label}</span>
                        </span>
                        <span className="shrink-0 ml-muted">
                          {!p.attempted ? 'Not started' : done ? 'Done' : `${p.raw}%`}
                          {p.note ? ` · ${p.note}` : ''}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {prompts.length > 0 && (
                  <div className="ml-nudge grid gap-1" style={{ fontSize: 12.5 }}>
                    <b>Listen again</b>
                    {prompts.map(({ i, list }) => (
                      <div key={i}>
                        <span className="font-semibold">Song {i + 1}:</span>{' '}
                        {list.map((t, j) => (
                          <span key={j} className="block pl-3">→ {t}</span>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
                <p className="ml-muted" style={{ fontSize: 11.5 }}>
                  Anything you start counts for at least half credit, so try every part. The Timeline is optional and isn't graded.
                </p>
              </div>
            );
          })()}

          <form onSubmit={handleGenerateSubmission} noValidate className="grid gap-3 mt-4">
            <label className="grid gap-1">
              <span className="font-bold" style={{ fontSize: 13 }}>Your Name</span>
              <input
                id="turnin-name"
                type="text"
                placeholder="First name and last initial"
                value={studentName}
                onChange={(e) => {
                  setStudentName(e.target.value);
                  if (e.target.value.trim()) setNameMissing(false);
                }}
                aria-invalid={nameMissing || undefined}
                aria-describedby={nameMissing ? 'turnin-name-error' : undefined}
                className="ml-input w-full"
                style={{ padding: '8px 11px', ...(nameMissing ? { borderColor: 'var(--danger)' } : {}) }}
              />
              {nameMissing && (
                <span id="turnin-name-error" role="alert" className="flex items-center gap-1.5 font-semibold" style={{ fontSize: 12.5, color: 'var(--danger)' }}>
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Add your first name and last initial so your teacher knows this work is yours.
                </span>
              )}
            </label>

            {mySongs.some(needsSongName) && (
              <p className="flex items-center gap-1.5 font-semibold" style={{ fontSize: 12.5 }}>
                <span className="ml-dot" />
                Add the song title and artist for{' '}
                {mySongs
                  .map((s, i) => (needsSongName(s) ? `Song ${i + 1}` : ''))
                  .filter(Boolean)
                  .join(' and ')}{' '}
                so your teacher knows which song it is.
              </p>
            )}

            {nothingStarted && warnedEmpty && (
              <p role="alert" className="flex items-start gap-1.5 font-semibold" style={{ fontSize: 12.5, color: 'var(--danger)' }}>
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                You haven't started any part yet, so this code would score 0. Start a part first, or press Get my code again to
                make it anyway.
              </p>
            )}
            <button type="submit" className="ml-primary">
              {generatedCode ? 'Update my code' : 'Get my code'}
            </button>
          </form>

          {generatedCode && (
            <div id="turnin-code" className="grid gap-2 mt-4 pt-4" style={{ borderTop: '2px solid var(--ink)' }}>
              <div className="flex items-center justify-between">
                <b style={{ fontSize: 14 }}>Your code is ready</b>
                <button onClick={handleCopyCode} className="ml-btn">
                  {hasCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{hasCopied ? 'Copied!' : 'Copy code'}</span>
                </button>
              </div>
              <textarea
                readOnly
                onClick={(e) => (e.target as HTMLTextAreaElement).select()}
                value={generatedCode}
                rows={3}
                className="ml-input w-full resize-none select-all"
                style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11 }}
              />
              <div className="ml-nudge grid gap-1" style={{ fontSize: 13 }}>
                <b>Last step: paste this code into your Google Classroom assignment and turn it in.</b>
                <span>
                  Your code has {partsStarted} of {progress.parts.length} parts started
                  {partsDone ? `, ${partsDone} of them done` : ''}.{' '}
                  {partsStarted < progress.parts.length
                    ? 'You can keep working and press Update my code any time before it is due.'
                    : 'Nice work: every part is in.'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto space-y-6 mt-4">
        {/* Teacher tools (teacher mode only): class codes, answer keys, importing codes */}
        {(
          <div className="flex justify-center">
            <button
              onClick={() => {
                const opening = !teacherOpen;
                setTeacherOpen(opening);
                // The tools open below the fold on a 768px screen: bring them into view.
                if (opening)
                  requestAnimationFrame(() =>
                    document.getElementById('teacher-tools')?.scrollIntoView({
                      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
                      block: 'start',
                    })
                  );
              }}
              aria-expanded={teacherOpen}
              className={`ml-pill ${teacherOpen ? 'on' : ''}`}
            >
              <Wrench className="w-4 h-4" />
              {teacherOpen ? 'Hide teacher tools' : 'Teacher tools'}
            </button>
          </div>
        )}
        {teacherOpen && (
          <div id="teacher-tools" className="max-w-5xl mx-auto grid gap-3 w-full scroll-mt-3">

            {/* Class roster: paste every student's code */}
            <div className="ml-card grid gap-3" style={{ padding: '18px 20px' }}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="ml-display flex items-center gap-2" style={{ fontSize: 17 }}>
                  <Users className="w-4 h-4" />
                  Class roster
                </h3>
                {rosterRows.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onReviewStudents(rosterRows, 0)}
                      className="ml-btn"
                      title="Open each student's songs, one student at a time (← → to move between students)"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Review one by one</span>
                    </button>
                    <button onClick={handleExportCSV} className="ml-btn">
                      <Download className="w-3.5 h-3.5" />
                      <span>Export gradebook (CSV)</span>
                    </button>
                  </div>
                )}
              </div>
              <p className="ml-muted" style={{ fontSize: 13, marginTop: -4 }}>
                Paste all your students' codes at once: one per line, or copied straight from the Google Classroom submissions list.
              </p>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <textarea
                  placeholder="Paste student codes here (VML2-...)"
                  value={batchInput}
                  onChange={(e) => setBatchInput(e.target.value)}
                  rows={3}
                  className="ml-input flex-1 resize-none"
                  style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11.5, padding: '8px 10px' }}
                />
                <button
                  onClick={handleProcessBatchRoster}
                  disabled={isWorking || !batchInput.trim()}
                  className="ml-primary sm:self-start disabled:opacity-60"
                  style={{ width: 'auto', padding: '8px 18px', whiteSpace: 'nowrap' }}
                >
                  {isWorking ? 'Reading codes…' : 'Read codes'}
                </button>
              </div>

              {/* What happened to everything that was pasted */}
              {roster && roster.rows.length === 0 && roster.unreadable.length === 0 && (
                <p className="ml-guide off flex items-start gap-1.5" style={{ display: 'flex', justifyContent: 'flex-start', padding: '6px 10px', fontSize: 12.5 }}>
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>No student codes in what you pasted. Codes start with VML2- (older ones with VML-).</span>
                </p>
              )}
              {roster && (roster.rows.length > 0 || roster.unreadable.length > 0) && (
                <div className="grid gap-1" style={{ fontSize: 12.5 }}>
                  <p>
                    Read <b>{roster.rows.length}</b> submission{roster.rows.length === 1 ? '' : 's'}
                    {roster.duplicatesRemoved > 0 && (
                      <span className="ml-muted">
                        {' '}· {roster.duplicatesRemoved} code{roster.duplicatesRemoved === 1 ? ' was' : 's were'} pasted more than once (listed once, flagged ⚑)
                      </span>
                    )}
                    .
                  </p>
                  {roster.unreadable.length > 0 && (
                    <p className="ml-guide off flex items-start gap-1.5" style={{ display: 'flex', justifyContent: 'flex-start', padding: '6px 10px', fontSize: 12.5 }}>
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        Couldn't read {roster.unreadable.length} code{roster.unreadable.length === 1 ? '' : 's'} (cut off or edited):{' '}
                        <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11 }}>{roster.unreadable.join(', ')}</span>. Ask
                        {roster.unreadable.length === 1 ? ' that student' : ' those students'} to copy their code again.
                      </span>
                    </p>
                  )}
                </div>
              )}

              {rosterRows.length > 0 && (
                <div className="overflow-x-auto rounded-[14px]" style={{ border: '2px solid var(--ink)' }}>
                  <table className="w-full text-left border-collapse" style={{ fontSize: 12.5 }}>
                    <thead style={{ background: 'var(--tint)', borderBottom: '2px solid var(--ink)' }}>
                      <tr className="text-[11px] uppercase tracking-wider">
                        <th className="px-3 py-2">Student</th>
                        <th className="px-3 py-2" title="Graded only on what the student's assignment link asked for. Anything started counts at least 50%.">Grade</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2" title="Done: a link or MP3, a title, an artist and at least one sound. Started: some of that.">My songs</th>
                        <th className="px-3 py-2" title="Average final match on Diagram a Song, before the grade's 50% floor for started work">Diagram a Song</th>
                        <th className="px-3 py-2">Turned in</th>
                        <th className="px-3 py-2 text-right"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {rosterRows.map((row, idx) => {
                        const songs = row.submission.mySongs || [];
                        const done = songs.filter(isSongDone).length;
                        const avg = songAverage(row.submission.songResults);
                        return (
                          <tr key={idx} className="hover:bg-[#f1f7f4]" style={{ borderTop: idx ? '1px solid #e1e3ec' : undefined }}>
                            <td className="px-3 py-2">
                              <b>{row.studentName}</b>
                              {row.otherAssignment && (
                                <span className="block text-[11px] font-semibold" style={{ color: '#c0264f' }} title="This code was made under a different assignment than most of the class. Check the student opened the right link.">
                                  ⚠ different assignment: {(row.submission.assignment || FULL_ASSIGNMENT).title}
                                </span>
                              )}
                              {(row.flags || []).length > 0 && (
                                <span className="block text-[11px] font-semibold" style={{ color: '#c0264f' }} title={row.flags!.join('\n')}>
                                  ⚑ {row.flags!.length === 1 ? row.flags![0] : `${row.flags![0]} (+${row.flags!.length - 1} more)`}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 tabular-nums font-bold" title={(row.parts || []).map((p) => `${p.label}: ${p.attempted ? `${p.score}%` : 'not started'}`).join('\n')}>
                              {row.percentage}%
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className="px-2 rounded-full text-[11px] font-bold whitespace-nowrap"
                                title={(row.parts || []).filter((p) => !p.attempted).map((p) => p.label).join('\n') || 'Every assigned part was started'}
                                style={{ border: '1.5px solid var(--ink)', background: row.status === 'Done' ? 'var(--sun)' : '#fff' }}
                              >
                                {row.status === 'Done' ? 'Done' : `${(row.parts || []).filter((p) => !p.attempted).length} not started`}
                              </span>
                            </td>
                            <td className="px-3 py-2 tabular-nums">
                              <span
                                title={songs
                                  .map(
                                    (s, i) =>
                                      `Song ${i + 1}: ${s.title || '(no title)'}${s.artist ? ` — ${s.artist}` : ''}${
                                        s.audioFile && !s.youtubeId ? ` (MP3: ${s.audioFile.name})` : ''
                                      }`
                                  )
                                  .join('\n')}
                                className={done === songs.length && done > 0 ? 'font-bold' : done ? '' : 'ml-muted'}
                              >
                                {done} done
                                {songs.filter(isSongStarted).length > done && (
                                  <span className="ml-muted"> · {songs.filter(isSongStarted).length - done} started</span>
                                )}
                              </span>
                            </td>
                            <td className="px-3 py-2 tabular-nums">
                              {avg !== null ? (
                                <span title={`${Object.keys(row.submission.songResults || {}).length} song(s) diagrammed`}>{avg}%</span>
                              ) : (
                                <span className="ml-muted">–</span>
                              )}
                            </td>
                            <td className="px-3 py-2 ml-muted text-[11.5px] tabular-nums">
                              {new Date(row.timestamp).toLocaleDateString()}{' '}
                              {new Date(row.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button onClick={() => onReviewStudents(rosterRows, idx)} className="ml-btn" style={{ padding: '1px 11px' }}>
                                Review
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <AssignmentBuilder />
            <TeacherTools mySongs={mySongs} onLoadIntoMySong={onLoadIntoMySong} />
          </div>
        )}
      </div>
    </div>
  );
};
