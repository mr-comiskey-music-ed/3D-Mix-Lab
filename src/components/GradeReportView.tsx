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
        {/* Teacher-only area: still the older styling (inverted to light), restyle later. */}
        {teacherOpen && <div className="theme-invert ml-card overflow-hidden p-4 space-y-6" style={{ background: '#fff' }}>
        <TeacherTools mySongs={mySongs} onLoadIntoMySong={onLoadIntoMySong} />

        {/* Batch Roster Grader Section */}
        {teacherOpen && (
        <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-indigo-400">
              <Users className="w-4 h-4" />
              <h3 className="font-bold text-sm text-white">Batch Roster Grader (Whole Class)</h3>
            </div>
            {rosterRows.length > 0 && (
              <div className="flex items-center gap-2">
              <button
                onClick={() => onReviewStudents(rosterRows, 0)}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow transition"
                title="Open each student's songs, one student at a time (← → to move between students)"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Review one by one</span>
              </button>
              <button
                onClick={handleExportCSV}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Gradebook CSV</span>
              </button>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-400">
            Paste multiple student codes at once (one per line, or pasted from a Google Classroom assignment submission list).
          </p>

          <div className="flex flex-col sm:flex-row gap-3">
            <textarea
              placeholder="Paste student submission codes here (e.g. VML-eyJzdHVkZW50...)..."
              value={batchInput}
              onChange={(e) => setBatchInput(e.target.value)}
              rows={3}
              className="flex-1 bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono text-white focus:outline-none focus:border-indigo-500 resize-none"
            />
            <button
              onClick={handleProcessBatchRoster}
              disabled={isWorking}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 shadow-lg shadow-indigo-600/30 transition"
            >
              <span>{isWorking ? 'Reading codes…' : 'Process Roster'}</span>
            </button>
          </div>

          {/* What happened to everything that was pasted */}
          {roster && (
            <div className="text-xs space-y-1">
              <p className="text-slate-300">
                Read <span className="font-bold text-white">{roster.rows.length}</span> submission
                {roster.rows.length === 1 ? '' : 's'}
                {roster.duplicatesRemoved > 0 && (
                  <span className="text-slate-400"> · skipped {roster.duplicatesRemoved} exact duplicate{roster.duplicatesRemoved === 1 ? '' : 's'}</span>
                )}
                .
              </p>
              {roster.unreadable.length > 0 && (
                <p className="text-amber-300 flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Couldn't read {roster.unreadable.length} code{roster.unreadable.length === 1 ? '' : 's'} (cut off or edited):{' '}
                    <span className="font-mono text-amber-200/80">{roster.unreadable.join(', ')}</span>. Ask
                    {roster.unreadable.length === 1 ? ' that student' : ' those students'} to copy their code again.
                  </span>
                </p>
              )}
            </div>
          )}

          {/* Roster Table */}
          {rosterRows.length > 0 && (
            <div className="mt-4 border border-slate-800 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-950 text-slate-400 font-mono uppercase text-[10px] border-b border-slate-800">
                  <tr>
                    <th className="p-3">Student Name</th>
                    <th className="p-3" title="My 3 Songs: songs with a YouTube link, title and at least one instrument">My Songs</th>
                    <th className="p-3">Checks Passed</th>
                    <th className="p-3">Grade %</th>
                    <th className="p-3">Status</th>
                    <th className="p-3" title="Average final score on Diagram a Song">Songs</th>
                    <th className="p-3">Submitted At</th>
                    <th className="p-3 text-right">Mix Diagram</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-slate-900/40">
                  {rosterRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-800/50 transition">
                      <td className="p-3 font-semibold text-white">
                        {row.studentName}
                        {row.hasMultipleSubmissions && (
                          <span className="ml-2 text-[10px] font-normal text-amber-300" title="This student submitted more than one code">
                            more than one code
                          </span>
                        )}
                        {(row.flags || []).length > 0 && (
                          <span className="block text-[10px] font-normal text-rose-300" title={row.flags!.join('\n')}>
                            ⚠ {row.flags!.length === 1 ? row.flags![0] : `${row.flags![0]} (+${row.flags!.length - 1} more)`}
                          </span>
                        )}
                      </td>
                      <td className="p-3 font-mono text-slate-300">
                        {(() => {
                          const songs = row.submission.mySongs || [];
                          const done = songs.filter(isSongDone).length;
                          return (
                            <span
                              title={songs
                                .map(
                                  (s, i) =>
                                    `Song ${i + 1}: ${s.title || '(no title)'}${s.artist ? ` — ${s.artist}` : ''}${
                                      s.audioFile && !s.youtubeId ? ` (MP3: ${s.audioFile.name})` : ''
                                    }`
                                )
                                .join('\n')}
                              className={done === songs.length && done > 0 ? 'text-emerald-300 font-bold' : done ? 'text-amber-300' : 'text-slate-600'}
                            >
                              {done} / {songs.length || 3}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="p-3 text-amber-300 font-mono font-bold">
                        {row.totalStars} / {row.maxStars}
                      </td>
                      <td className="p-3 font-mono text-slate-300">{row.percentage}%</td>
                      <td className="p-3">
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                            row.status === 'Perfect'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : row.status === 'Passed'
                              ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                              : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-slate-300">
                        {songAverage(row.submission.songResults) !== null ? (
                          <span title={`${Object.keys(row.submission.songResults || {}).length} song(s) diagrammed`}>
                            {songAverage(row.submission.songResults)}%
                          </span>
                        ) : (
                          <span className="text-slate-600">–</span>
                        )}
                      </td>
                      <td className="p-3 text-slate-400 text-[11px] font-mono">
                        {new Date(row.timestamp).toLocaleDateString()} {new Date(row.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => onReviewStudents(rosterRows, idx)}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white font-medium text-xs transition"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        )}
        </div>}
      </div>
    </div>
  );
};
