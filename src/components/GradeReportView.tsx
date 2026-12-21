import React, { useState } from 'react';
import { MySong, StudentSubmission, RosterStudentRow, ThemeMode } from '../types';
import { isSongDone, isSongStarted } from './MySongsBar';
import { needsSongName } from '../utils/mySongs';
import { TeacherTools } from './TeacherTools';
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
}

/** Average final match across the songs a student diagrammed (null if none). */
export const songAverage = (results?: Record<string, SongResult>) => {
  const list = Object.values(results || {});
  return list.length ? Math.round(list.reduce((s, r) => s + r.match, 0) / list.length) : null;
};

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
}) => {
  const [studentName, setStudentName] = useState('');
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

  const handleGenerateSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) return;

    const code = await encodeStudentSubmission(studentName.trim(), challengeScores, mySongs, {
      explanations,
      songResults,
    });
    setGeneratedCode(code);
    setHasCopied(false);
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
      <div className="max-w-2xl mx-auto grid gap-3 pt-2">
        <div className="ml-card" style={{ padding: '20px 22px' }}>
          <h2 className="ml-display" style={{ fontSize: 20 }}>Turn in your work</h2>
          <p className="ml-muted mt-1" style={{ fontSize: 13 }}>
            Makes one code with your 3 song diagrams, your Diagram a Song results and your challenges. Paste it into Google Classroom.
          </p>

          <form onSubmit={handleGenerateSubmission} className="grid gap-3 mt-4">
            <label className="grid gap-1">
              <span className="font-bold" style={{ fontSize: 13 }}>Your full name</span>
              <input
                type="text"
                required
                placeholder="e.g. Alex Chen"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="ml-input w-full"
                style={{ padding: '8px 11px' }}
              />
            </label>

            <div className="ml-nudge grid gap-1.5" style={{ fontSize: 13 }}>
              {mySongs.map((s, i) => (
                <div key={i} className="flex justify-between gap-3">
                  <span className="truncate">
                    <b>Song {i + 1}:</b> {s.title.trim() ? `${s.title.trim()}${s.artist.trim() ? ` — ${s.artist.trim()}` : ''}` : <span className="ml-muted">no title yet</span>}
                  </span>
                  <span className="shrink-0 font-semibold" style={{ color: isSongDone(s) ? 'var(--cobalt)' : undefined }}>
                    {isSongDone(s) ? '✓ ' : ''}
                    {s.bubbles.length} {s.bubbles.length === 1 ? 'sound' : 'sounds'}
                    {s.youtubeId ? '' : s.audioFile ? ' · MP3' : isSongStarted(s) ? ' · no song' : ''}
                  </span>
                </div>
              ))}
              {mySongs.some(needsSongName) && (
                <p className="flex items-center gap-1.5 font-semibold" style={{ fontSize: 12 }}>
                  <span className="ml-dot" />
                  Add the song title and artist for{' '}
                  {mySongs
                    .map((s, i) => (needsSongName(s) ? `Song ${i + 1}` : ''))
                    .filter(Boolean)
                    .join(' and ')}{' '}
                  so your teacher knows which song it is.
                </p>
              )}
              {mySongs.some((s) => isSongStarted(s) && !isSongDone(s)) && (
                <p className="ml-muted" style={{ fontSize: 12 }}>
                  A song counts as done once it has a YouTube link or MP3, a title, an artist and at least one sound. You can still turn in what you have.
                </p>
              )}
              <div className="flex justify-between pt-1.5" style={{ borderTop: '1.5px solid var(--ink)' }}>
                <span>Challenges</span>
                <b>{gradePercentage}% solved</b>
              </div>
              <div className="flex justify-between">
                <span>Explanations written</span>
                <b>{Object.values(explanations).filter((t) => String(t || '').trim()).length}</b>
              </div>
              <div className="flex justify-between">
                <span>Songs diagrammed</span>
                <b>
                  {Object.keys(songResults).length}
                  {songAverage(songResults) !== null ? ` (avg ${songAverage(songResults)}% match)` : ''}
                </b>
              </div>
            </div>

            <button type="submit" className="ml-primary">
              Make my code
            </button>
          </form>

          {generatedCode && (
            <div className="grid gap-2 mt-4 pt-4" style={{ borderTop: '2px solid var(--ink)' }}>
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
              <p className="ml-muted" style={{ fontSize: 12 }}>Paste this code into your Google Classroom assignment.</p>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto space-y-6 mt-4">
        {/* Teacher tools (teacher mode only): class codes, answer keys, importing codes */}
        {(
          <div className="flex justify-center">
            <button
              onClick={() => setTeacherOpen((v) => !v)}
              className={`ml-pill ${teacherOpen ? 'on' : ''}`}
            >
              <Wrench className="w-4 h-4" />
              {teacherOpen ? 'Hide teacher tools' : 'Teacher tools'}
            </button>
          </div>
        )}
        {teacherOpen && (
          <div className="max-w-5xl mx-auto grid gap-3 w-full">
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
                  disabled={isWorking}
                  className="ml-primary sm:self-start disabled:opacity-60"
                  style={{ width: 'auto', padding: '8px 18px', whiteSpace: 'nowrap' }}
                >
                  {isWorking ? 'Reading codes…' : 'Read codes'}
                </button>
              </div>

              {/* What happened to everything that was pasted */}
              {roster && (
                <div className="grid gap-1" style={{ fontSize: 12.5 }}>
                  <p>
                    Read <b>{roster.rows.length}</b> submission{roster.rows.length === 1 ? '' : 's'}
                    {roster.duplicatesRemoved > 0 && (
                      <span className="ml-muted">
                        {' '}· skipped {roster.duplicatesRemoved} exact duplicate{roster.duplicatesRemoved === 1 ? '' : 's'}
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
                        <th className="px-3 py-2" title="My 3 Songs: songs with a link or MP3, a title, an artist and at least one sound">My songs</th>
                        <th className="px-3 py-2" title="How much of the challenges is solved">Challenges</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2" title="Average final score on Diagram a Song">Diagram a Song</th>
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
                          <tr key={idx} className="hover:bg-[#f2f4fb]" style={{ borderTop: idx ? '1px solid #e1e3ec' : undefined }}>
                            <td className="px-3 py-2">
                              <b>{row.studentName}</b>
                              {row.hasMultipleSubmissions && (
                                <span className="ml-2 text-[11px] font-semibold" style={{ color: '#c0264f' }} title="This student submitted more than one code">
                                  more than one code
                                </span>
                              )}
                              {(row.flags || []).length > 0 && (
                                <span className="block text-[11px] font-semibold" style={{ color: '#c0264f' }} title={row.flags!.join('\n')}>
                                  ⚠ {row.flags!.length === 1 ? row.flags![0] : `${row.flags![0]} (+${row.flags!.length - 1} more)`}
                                </span>
                              )}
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
                                {done} / {songs.length || 3}
                              </span>
                            </td>
                            <td className="px-3 py-2 tabular-nums font-bold">{row.percentage}%</td>
                            <td className="px-3 py-2">
                              <span
                                className="px-2 rounded-full text-[11px] font-bold"
                                style={{
                                  border: '1.5px solid var(--ink)',
                                  background: row.status === 'Perfect' ? 'var(--sun)' : row.status === 'Passed' ? 'var(--tint)' : '#fff',
                                }}
                              >
                                {row.status}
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

            <TeacherTools mySongs={mySongs} onLoadIntoMySong={onLoadIntoMySong} />
          </div>
        )}
      </div>
    </div>
  );
};
