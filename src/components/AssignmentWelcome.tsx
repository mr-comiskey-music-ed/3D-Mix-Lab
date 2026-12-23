import React, { useEffect, useRef } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { ActiveTab } from '../types';
import { Assignment } from '../utils/assignment';
import { DIAGRAM_SONGS } from '../data/diagramSongs';
import { MIXING_CHALLENGES } from '../data/challenges';

interface AssignmentWelcomeProps {
  assignment: Assignment;
  /** Go to the first assigned tab. */
  onStart: (tab: ActiveTab) => void;
  onClose: () => void;
}

/** "A", "A and B", "A, B and C". */
const joinNames = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** Shown once when a student opens an assignment link: what's assigned, in order, and where to start. */
export const AssignmentWelcome: React.FC<AssignmentWelcomeProps> = ({ assignment: a, onStart, onClose }) => {
  const startRef = useRef<HTMLButtonElement>(null);
  useEffect(() => startRef.current?.focus(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const songNames = a.diagramSongs.map((id) => DIAGRAM_SONGS.find((s) => s.id === id)?.title || 'a song');
  const challengeNames = a.challenges.map((id) => MIXING_CHALLENGES.find((c) => c.id === id)?.shortTitle || id);
  const steps: { tab: ActiveTab; label: string; detail: string }[] = [];
  if (a.mySongs)
    steps.push({
      tab: 'sandbox',
      label: 'My 3 Songs',
      detail:
        a.mySongs === 1
          ? `Diagram one song you pick, with at least ${a.minSounds} sounds.`
          : `Diagram ${a.mySongs} songs you pick, with at least ${a.minSounds} sounds in each.`,
    });
  if (songNames.length) steps.push({ tab: 'songs', label: 'Diagram a Song', detail: joinNames(songNames) });
  if (challengeNames.length)
    steps.push({
      tab: 'challenges',
      label: 'Challenges',
      detail: (() => {
        const list = joinNames(challengeNames);
        if (!a.explain) return list;
        // Challenge names often end in "!": don't add a period after one.
        return `${list}${/[.!?]$/.test(list) ? '' : '.'} Explain one fix in ${challengeNames.length === 1 ? 'it' : 'each'}.`;
      })(),
    });

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="welcome-title" className="ml-scrim" onClick={onClose}>
      <div className="ml-card ml-modal w-full max-w-md" style={{ color: 'var(--ink)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="ml-muted" style={{ fontSize: 12.5 }}>Your assignment</p>
            <h2 id="welcome-title" className="ml-display" style={{ fontSize: 19 }}>{a.title}</h2>
          </div>
          <button onClick={onClose} className="ml-x" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <ol className="grid gap-2 mt-3">
          {steps.map((s, i) => (
            <li key={s.tab} className="flex gap-2.5 items-start" style={{ fontSize: 13 }}>
              <span
                className="w-6 h-6 shrink-0 rounded-full grid place-items-center font-bold"
                style={{ background: i === 0 ? 'var(--sun)' : '#fff', border: '2px solid var(--ink)', fontSize: 12 }}
              >
                {i + 1}
              </span>
              <span>
                <b>{s.label}</b>
                <span className="block ml-muted">{s.detail}</span>
              </span>
            </li>
          ))}
          <li className="flex gap-2.5 items-start" style={{ fontSize: 13 }}>
            <span
              className="w-6 h-6 shrink-0 rounded-full grid place-items-center font-bold"
              style={{ background: '#fff', border: '2px solid var(--ink)', fontSize: 12 }}
            >
              {steps.length + 1}
            </span>
            <span>
              <b>Turn In</b>
              <span className="block ml-muted">Get your code and paste it into Google Classroom.</span>
            </span>
          </li>
        </ol>

        <p className="ml-muted mt-3" style={{ fontSize: 12.5 }}>
          The numbered tabs at the top follow this order, and <b>Next</b> takes you to the next step.
        </p>

        <div className="mt-4 flex justify-end">
          <button
            ref={startRef}
            type="button"
            className="ml-primary inline-flex items-center gap-2"
            onClick={() => onStart(steps[0]?.tab ?? 'grader')}
          >
            Start with {steps[0]?.label ?? 'Turn In'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
