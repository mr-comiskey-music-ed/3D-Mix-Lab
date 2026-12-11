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
    <div id="grade-report-view" className={`w-full h-full p-6 overflow-y-auto bg-slate-950 text-slate-100 ${theme === 'light' ? 'theme-invert' : ''}`}>
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between pb-6 border-b border-slate-800">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <GraduationCap className="w-6 h-6 text-indigo-400" />
              <span>Student Grade Report & Roster Inspection</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Make your code to paste into Google Classroom.
            </p>
          </div>

          <div className="flex items-center gap-4 bg-slate-900 p-3 rounded-2xl border border-slate-800">
            <div className="text-right">
              <span className="text-[11px] font-mono text-slate-400 block uppercase">Mixing Mastery</span>
              <span className="text-sm font-bold text-amber-300">
                {gradePercentage}% · {passedChecks} of {TOTAL_CHECKS} checks
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 flex items-center justify-center font-extrabold text-base">
              {letterGrade}
            </div>
          </div>
        </div>

        {/* Two Column Section: Student Submission Generator & Teacher Single Inspector */}
        <div className="max-w-2xl mx-auto">
          {/* Student: make a code */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-indigo-400 mb-3">
                <Lock className="w-4 h-4" />
                <h3 className="font-bold text-sm text-white">Student Submission Generator</h3>
              </div>
              <p className="text-xs text-slate-400 mb-4">
                Puts all 3 of your song diagrams (with their YouTube links), plus your Diagram a Song and challenge results, into one code you can paste into Google Classroom.
              </p>

              <form onSubmit={handleGenerateSubmission} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Student Full Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Alex Chen"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80 text-xs space-y-1.5 font-mono">
                  {mySongs.map((s, i) => (
                    <div key={i} className="flex justify-between gap-3 text-slate-400">
                      <span className="truncate">
                        Song {i + 1}: {s.title.trim() ? `${s.title.trim()}${s.artist.trim() ? ` — ${s.artist.trim()}` : ''}` : '(no title)'}
                      </span>
                      <span className={`font-bold shrink-0 ${isSongDone(s) ? 'text-emerald-400' : isSongStarted(s) ? 'text-amber-300' : 'text-slate-600'}`}>
                        {s.bubbles.length} instruments
                        {s.youtubeId ? '' : s.audioFile ? ' · MP3' : isSongStarted(s) ? ' · no song' : ''}
                      </span>
                    </div>
                  ))}
                  {mySongs.some(needsSongName) && (
                    <p className="text-[11px] text-amber-300 font-sans font-semibold pt-1">
                      ⚠ Add the song title and artist for{' '}
                      {mySongs
                        .map((s, i) => (needsSongName(s) ? `Song ${i + 1}` : ''))
                        .filter(Boolean)
                        .join(' and ')}{' '}
                      (in the bar above the stage) so your teacher knows which song it is.
                    </p>
                  )}
                  {mySongs.some((s) => isSongStarted(s) && !isSongDone(s)) && (
                    <p className="text-[10px] text-amber-300/90 font-sans pt-1">
                      Each song needs a YouTube link or MP3, a title, an artist and at least one instrument to count as done. You can still turn in what you have.
                    </p>
                  )}
                  <div className="flex justify-between text-slate-400 pt-1.5 border-t border-slate-800/80">
                    <span>Challenges Score:</span>
                    <span className="text-amber-300 font-bold">{gradePercentage}% ({passedChecks} of {TOTAL_CHECKS} checks)</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Explanations written:</span>
                    <span className="text-sky-300 font-bold">{Object.values(explanations).filter((t) => String(t || '').trim()).length}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Songs diagrammed:</span>
                    <span className="text-sky-300 font-bold">
                      {Object.keys(songResults).length}
                      {songAverage(songResults) !== null ? ` (avg ${songAverage(songResults)}% match)` : ''}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 transition"
                >
                  <Lock className="w-4 h-4" />
                  <span>Lock & Generate Submission Code</span>
                </button>
              </form>

              {/* Generated Code Output Box */}
              {generatedCode && (
                <div className="mt-4 pt-4 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                      <Award className="w-3.5 h-3.5" />
                      <span>Submission Code Generated!</span>
                    </span>
                    <button
                      onClick={handleCopyCode}
                      className="text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 transition"
                    >
                      {hasCopied ? <Check className="w-3 h-3 text-white" /> : <Copy className="w-3 h-3" />}
                      <span>{hasCopied ? 'Copied!' : 'Copy Code'}</span>
                    </button>
                  </div>
                  <textarea
                    readOnly
                    onClick={(e) => (e.target as HTMLTextAreaElement).select()}
                    value={generatedCode}
                    rows={3}
                    className="w-full bg-slate-950 border border-emerald-500/40 rounded-xl p-2.5 font-mono text-[11px] text-emerald-300 select-all focus:outline-none resize-none"
                  />
                  <p className="text-[10px] text-slate-500">
                    Paste this code into your Google Classroom assignment or email it to your instructor.
                  </p>
                </div>
              )}
            </div>
          </div>

        </div>

        {/* Teacher tools (teacher mode only): class codes, answer keys, importing codes */}
        {(
          <div className="flex justify-center">
            <button
              onClick={() => setTeacherOpen((v) => !v)}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition ${
                teacherOpen ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-slate-900 border-amber-500/50 text-amber-300 hover:bg-slate-800'
              }`}
            >
              <Wrench className="w-4 h-4" />
              {teacherOpen ? 'Hide teacher tools' : 'Teacher tools'}
            </button>
          </div>
        )}
        {teacherOpen && <TeacherTools mySongs={mySongs} onLoadIntoMySong={onLoadIntoMySong} />}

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
      </div>
    </div>
  );
};
