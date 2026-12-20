import { ThemeMode } from '../types';
import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ListChecks, Eye, AlertTriangle, MessageSquareText } from 'lucide-react';
import { DIAGRAM_SONGS } from '../data/diagramSongs';
import { RosterStudentRow } from '../types';
import { MIXING_CHALLENGES } from '../data/challenges';
import { challengePercent } from '../utils/progress';

interface ReviewBarProps {
  theme?: ThemeMode;
  row: RosterStudentRow;
  position: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  onBackToList: () => void;
  onExit: () => void;
}

/**
 * Floating bar shown while the teacher steps through student submissions on My 3 Songs.
 * The stage shows the student's songs (pick one in the songs strip); your own mix is untouched and comes back on "Done".
 * Left/Right arrow keys move between students.
 */
export const ReviewBar: React.FC<ReviewBarProps> = ({ row, position, total, onPrev, onNext, onBackToList, onExit, theme = 'dark' }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (position > 0) onPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (position < total - 1) onNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [position, total, onPrev, onNext]);

  const [showDetails, setShowDetails] = useState(false);
  const scores = row.submission.challengeScores || {};
  const explanations = row.submission.explanations || {};
  const songs = row.submission.songResults || {};
  const flags = row.flags || [];
  const hasDetails = Object.keys(explanations).length > 0 || Object.keys(songs).length > 0 || flags.length > 0;
  const pct = row.percentage;
  const tone =
    pct >= 90 ? 'bg-[#ffd23f]' : pct >= 70 ? 'bg-[#fff3c4]' : 'bg-[#ffe1e8]';
  const btn = 'ml-btn disabled:opacity-30 disabled:cursor-not-allowed';

  return (
    <div className="fixed top-[116px] left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-32px)]" data-no-marquee="true">
      <div className="flex items-center gap-2 pl-4 pr-2 py-2 rounded-full bg-white text-[12.5px]" style={{ border: '2.5px solid var(--ink)', boxShadow: '0 4px 0 var(--ink)', color: 'var(--ink)' }}>
        <Eye className="w-4 h-4 shrink-0" />
        <span className="ml-muted shrink-0">
          {position + 1} of {total}
        </span>
        <span className="ml-display truncate max-w-[180px]" style={{ fontSize: 14 }} title={row.studentName}>
          {row.studentName}
        </span>
        {row.hasMultipleSubmissions && (
          <span title="This student submitted more than one code" className="shrink-0" style={{ color: '#c0264f' }}>
            <AlertTriangle className="w-3.5 h-3.5" />
          </span>
        )}
        {row.submission.version === '2' && (
          <span className="hidden md:flex items-center gap-1 shrink-0" title="How much of each challenge is solved">
            {MIXING_CHALLENGES.map((c, i) => {
              const p = challengePercent(c.id, scores[c.id] || 0);
              return (
                <span key={c.id} className="px-1.5 rounded-full tabular-nums" style={{ border: '1.5px solid var(--ink)', background: p >= 90 ? 'var(--sun)' : '#fff', opacity: p > 0 ? 1 : 0.5 }}>
                  #{i + 1} {p}%
                </span>
              );
            })}
          </span>
        )}
        <span className={`font-bold px-2 py-0.5 rounded-full shrink-0 tabular-nums ${tone}`} style={{ border: '2px solid var(--ink)' }} title="Overall: how much of the challenges is solved">
          {pct}%
        </span>
        <button onClick={onPrev} disabled={position === 0} className={btn} title="Previous student (←)">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button onClick={onNext} disabled={position >= total - 1} className={btn} title="Next student (→)">
          <ChevronRight className="w-4 h-4" />
        </button>
        <button
          onClick={() => setShowDetails((v) => !v)}
          disabled={!hasDetails}
          className={btn}
          style={showDetails ? { background: 'var(--tint)' } : undefined}
          title={hasDetails ? 'Explanations and song diagrams' : 'No explanations or song diagrams in this code'}
        >
          <MessageSquareText className="w-4 h-4" /> <span className="hidden sm:inline">Details</span>
        </button>
        <button onClick={onBackToList} className={btn} title="Back to the class list">
          <ListChecks className="w-4 h-4" /> <span className="hidden sm:inline">Class list</span>
        </button>
        <button
          onClick={onExit}
          className="ml-btn shrink-0" style={{ background: 'var(--sun)' }}
          title="Stop reviewing and return to your own mix"
        >
          Done
        </button>
      </div>

      {/* Explanations and song results for this student */}
      {showDetails && hasDetails && (
        <div className="ml-card mt-2 mx-auto w-[min(640px,calc(100vw-32px))] max-h-[60vh] overflow-y-auto p-4 text-[12.5px] space-y-4" style={{ boxShadow: '0 4px 0 var(--ink)' }}>
          {flags.length > 0 && (
            <div>
              <h4 className="font-bold mb-1.5" style={{ color: '#c0264f' }}>Check for copying</h4>
              <ul className="space-y-1 list-disc pl-4">
                {flags.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
          )}
          {Object.keys(songs).length > 0 && (
            <div>
              <h4 className="ml-display mb-1.5" style={{ fontSize: 13.5 }}>Diagram a Song (final score)</h4>
              <ul className="space-y-1">
                {DIAGRAM_SONGS.filter((t) => songs[t.id]).map((t) => (
                  <li key={t.id} className="flex justify-between gap-3">
                    <span>{t.title || 'Untitled song'}</span>
                    <span className="tabular-nums">
                      {songs[t.id].firstCheck !== undefined && (
                        <span className="ml-muted mr-2">first check {songs[t.id].firstCheck}% →</span>
                      )}
                      <span className="font-bold">{songs[t.id].match}%</span>
                      {songs[t.id].sawAnswerFirst && (
                        <span className="ml-2 font-semibold" style={{ color: "#c0264f" }}>opened the answer diagram first</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {Object.keys(explanations).length > 0 && (
            <div>
              <h4 className="ml-display mb-1.5" style={{ fontSize: 13.5 }}>Explain your fix</h4>
              <ul className="space-y-2.5">
                {MIXING_CHALLENGES.filter((c) => explanations[c.id]).map((c) => (
                  <li key={c.id}>
                    <div className="flex justify-between ml-muted">
                      <span>{c.title}</span>
                      <span className="tabular-nums">{challengePercent(c.id, scores[c.id] || 0)}%</span>
                    </div>
                    <p className="mt-0.5 whitespace-pre-wrap">{explanations[c.id]}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
