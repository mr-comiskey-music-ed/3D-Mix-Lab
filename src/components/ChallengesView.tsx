import React, { useState, useEffect } from 'react';
import { Challenge, SoundBubble, ViewMode, ThemeMode } from '../types';
import { MIXING_CHALLENGES } from '../data/challenges';
import { loadJSON, saveJSON } from '../utils/storage';
import { challengePercent } from '../utils/progress';
import { finalScore, KEEP_WORKING_LINE } from '../utils/songMatch';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const WORK_KEY = 'challengeWork:v1';
/** Each challenge has two rounds: one Check Mix (feedback), then Submit (locks the score). */
const CHECKS_KEY = 'challengeChecks:v1';
interface Detail {
  description: string;
  score: number;
  hint: string;
  guard: boolean;
}
/** The main problems' average (0–1), and the safeguards' pull on it: 1 when they're fine, never below 0.5. */
const breakdown = (details: Detail[]) => {
  const main = details.filter((d) => !d.guard);
  const guards = details.filter((d) => d.guard);
  const worstGuard = Math.min(1, ...guards.map((d) => d.score));
  return {
    main: main.length ? main.reduce((t, d) => t + d.score, 0) / main.length : 1,
    guardFactor: 0.5 + 0.5 * worstGuard,
  };
};
interface ChallengeCheck {
  /** Percent solved at Check Mix, and what it said. */
  first: number;
  details: Detail[];
  /** Set once submitted: the score that counts, the mix's own percent then, and its breakdown. */
  final?: number;
  finalRaw?: number;
  finalDetails?: Detail[];
}
import { Stage3D } from './Stage3D';
import { Inspector } from './Inspector';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Eye,
  Sliders,
  Sparkles,
  HelpCircle,
  Trophy,
  ArrowRight,
  Save,
  Copy,
  Download,
  RotateCcw,
  Check
} from 'lucide-react';

interface ChallengesViewProps {
  viewMode: ViewMode;
  theme: ThemeMode;
  currentTime: number;
  challengeScores: Record<string, number>;
  /** Records the score in checks' worth (Check Mix sets it, Submit replaces it with the final score). */
  onUpdateScore: (challengeId: string, checksPassed: number) => void;
  /** Called when a challenge is submitted (its score is locked in). */
  onSubmitted?: (challengeId: string) => void;
  /** "Explain your fix" answers by challenge id (saved in the browser and sent in the code). */
  explanations: Record<string, string>;
  onExplanationChange: (challengeId: string, text: string) => void;
  /** Challenge ids an assignment link asked for (null = no link): it opens on the first, the rest are faded. */
  assigned?: string[] | null;
  /** The explanation is part of the grade (20%), so Final submission warns when it's empty. */
  explainRequired?: boolean;
}

export const ChallengesView: React.FC<ChallengesViewProps> = ({
  viewMode,
  theme,
  currentTime,
  challengeScores,
  onUpdateScore,
  onSubmitted,
  explanations,
  onExplanationChange,
  assigned = null,
  explainRequired = true,
}) => {
  const [activeChallengeIdx, setActiveChallengeIdx] = useState(() => {
    const first = assigned?.length ? MIXING_CHALLENGES.findIndex((c) => assigned.includes(c.id)) : -1;
    return first >= 0 ? first : 0;
  });
  const currentChallenge = MIXING_CHALLENGES[activeChallengeIdx];

  // Work in progress for every challenge, kept in this browser so switching challenges,
  // switching tabs or reloading the page never throws away a student's changes.
  const [workById, setWorkById] = useState<Record<string, SoundBubble[]>>(() => loadJSON(WORK_KEY, {}));
  const challengeBubbles: SoundBubble[] = workById[currentChallenge.id] ?? currentChallenge.initialBubbles;
  const setChallengeBubbles = (next: SoundBubble[] | ((prev: SoundBubble[]) => SoundBubble[])) => {
    setWorkById((prev) => {
      const current = prev[currentChallenge.id] ?? currentChallenge.initialBubbles;
      const value = typeof next === 'function' ? next(current) : next;
      return { ...prev, [currentChallenge.id]: value };
    });
  };
  useEffect(() => {
    const t = setTimeout(() => saveJSON(WORK_KEY, workById), 400);
    return () => clearTimeout(t);
  }, [workById]);

  const [selectedBubbleId, setSelectedBubbleId] = useState<string | null>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState(true);
  const [isABComparing, setIsABComparing] = useState(false); // false = student mix; true = flawed initial mix
  const [checks, setChecks] = useState<Record<string, ChallengeCheck>>(() => loadJSON(CHECKS_KEY, {}));
  useEffect(() => saveJSON(CHECKS_KEY, checks), [checks]);
  const check = checks[currentChallenge.id];
  const locked = check?.final !== undefined;
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const isAuthor = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('author');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // After a final submission: the next challenge (assigned ones only, with a link) that isn't submitted yet.
  const nextChallengeIdx = (() => {
    const n = MIXING_CHALLENGES.length;
    for (let k = 1; k < n; k++) {
      const i = (activeChallengeIdx + k) % n;
      const c = MIXING_CHALLENGES[i];
      if (assigned?.length && !assigned.includes(c.id)) continue;
      if (checks[c.id]?.final === undefined) return i;
    }
    return -1;
  })();

  // The one check can't be spent on the (nearly) untouched starting mix: at least two sounds must change.
  const MIN_CHANGED = 2;
  const changedCount = (() => {
    const start = new Map(currentChallenge.initialBubbles.map((b) => [b.id, JSON.stringify(b)]));
    const now = new Set(challengeBubbles.map((b) => b.id));
    let n = challengeBubbles.filter((b) => start.get(b.id) !== JSON.stringify(b)).length;
    for (const id of start.keys()) if (!now.has(id)) n++; // deleted sounds count too
    return n;
  })();
  const changedFromStart = changedCount >= MIN_CHANGED;

  // Switch challenge
  const handleSelectChallenge = (idx: number) => {
    setActiveChallengeIdx(idx);
    setSelectedBubbleId(null);
    setIsABComparing(false);
    setConfirmSubmit(false);
    setHasUnsavedChanges(false);
  };

  const handleResetChallenge = () => {
    if (locked) return;
    setChallengeBubbles(clone(currentChallenge.initialBubbles));
    setSelectedBubbleId(null);
    setIsABComparing(false);
    setHasUnsavedChanges(false);
  };

  // Teacher authoring: all challenge starting diagrams, with the current one replaced by
  // what's on screen. Written to src/data/challengeDiagrams.json (diagrams only — the
  // pass/fail checks in challenges.ts are never rewritten).
  const buildDiagramsJson = () => {
    const diagrams: Record<string, SoundBubble[]> = {};
    MIXING_CHALLENGES.forEach((ch) => {
      diagrams[ch.id] = ch.id === currentChallenge.id ? challengeBubbles : ch.initialBubbles;
    });
    return diagrams;
  };
  const generateDiagramsFileContent = () => JSON.stringify(buildDiagramsJson(), null, 2) + '\n';

  const handleSaveToChallengesFile = async () => {
    setSaveStatus('saving');
    setStatusMessage('Saving challenge diagram to src/data/challengeDiagrams.json...');

    try {
      const response = await fetch('/api/save-challenge-diagrams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ diagrams: buildDiagramsJson() }),
      });

      if (!response.ok) {
        throw new Error(`Server responded with ${response.status}`);
      }

      setSaveStatus('saved');
      setHasUnsavedChanges(false);
      setStatusMessage('Saved to src/data/challengeDiagrams.json. Commit that file to publish the new diagram.');
      setTimeout(() => {
        setSaveStatus('idle');
        setStatusMessage(null);
      }, 4000);
    } catch (err: any) {
      setSaveStatus('error');
      setStatusMessage(`Couldn't save automatically (${err.message}). Use download or copy instead, and replace src/data/challengeDiagrams.json with it.`);
    }
  };

  const handleCopyCode = async () => {
    try {
      // Just this challenge's diagram, ready to paste into a chat or into challengeDiagrams.json.
      const strip = challengeBubbles.map(({ solo, mute, ...b }) => b);
      await navigator.clipboard.writeText(JSON.stringify({ [currentChallenge.id]: strip }, null, 1) + '\n');
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
      setStatusMessage(`Copied the ${currentChallenge.id} diagram. Paste it wherever you need it.`);
      setTimeout(() => setStatusMessage(null), 3000);
    } catch {
      alert('Clipboard access denied. Please download the file instead.');
    }
  };

  const handleDownloadFile = () => {
    const content = generateDiagramsFileContent();
    const blob = new Blob([content], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'challengeDiagrams.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setStatusMessage('Downloaded challengeDiagrams.json.');
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleRevertChanges = () => {
    setChallengeBubbles(clone(currentChallenge.initialBubbles));
    setHasUnsavedChanges(false);
    setStatusMessage('Reverted to original challenge baseline');
    setTimeout(() => setStatusMessage(null), 3000);
  };

  /** How solved the mix on screen is (0–100), and why. */
  const evaluate = () => {
    const details: Detail[] = currentChallenge.requirements.map((req) => {
      const r = req.test(challengeBubbles);
      const score = typeof r === 'number' ? Math.max(0, Math.min(1, r)) : r ? 1 : 0;
      return { description: req.description, score, hint: req.hint, guard: !!req.guard };
    });
    // Partial credit: the main problems count for how much of each is solved; safeguards
    // ("don't break anything else") pull that down, by at most half, so a mix whose problems
    // read "Solved" never shows 0%.
    const { main, guardFactor } = breakdown(details);
    return { pct: Math.round(main * guardFactor * 100), details };
  };
  /** Scores are stored as checks' worth of the total. */
  const record = (pct: number) =>
    onUpdateScore(currentChallenge.id, Math.round((pct / 100) * currentChallenge.requirements.length * 100) / 100);

  // Round 1: feedback on what's still wrong. It counts as the score until the student submits.
  const handleCheckMix = () => {
    const { pct, details } = evaluate();
    setChecks((prev) => ({ ...prev, [currentChallenge.id]: { first: pct, details } }));
    setSelectedBubbleId(null);
    setIsABComparing(false);
    record(pct);
  };

  // Round 2: locks the score. Changes after the check count at the same share as Diagram a Song.
  const handleSubmit = () => {
    if (!check) return;
    const { pct, details } = evaluate();
    const final = Math.max(0, Math.min(100, finalScore(pct, check.first)));
    setChecks((prev) => ({ ...prev, [currentChallenge.id]: { ...check, final, finalRaw: pct, finalDetails: details } }));
    setSelectedBubbleId(null);
    setIsABComparing(false);
    setConfirmSubmit(false);
    record(final);
    onSubmitted?.(currentChallenge.id);
  };

  const status = (d: Detail) =>
    d.guard ? (d.score >= 0.9 ? 'OK' : 'Costing points') : d.score >= 0.9 ? 'Solved' : d.score > 0.15 ? 'Getting there' : 'Not yet';
  // A safeguard that is costing points goes first, so the student sees why the score is lower.
  const ordered = (list: Detail[]) => [...list.filter((d) => d.guard && d.score < 0.9), ...list.filter((d) => !(d.guard && d.score < 0.9))];
  /** One plain sentence on the score: how much of the problem is fixed, and what (if anything) cost points. */
  const summary = (list: Detail[], pct: number, when: string) => {
    const { main } = breakdown(list);
    const costing = list.filter((d) => d.guard && d.score < 0.9);
    if (!costing.length) return <>Your mix was <b>{pct}% solved</b> {when}.</>;
    return (
      <>
        You fixed <b>{Math.round(main * 100)}%</b> of the problem, but the {costing.length === 1 ? 'rule' : 'rules'} marked{' '}
        <b>Costing points</b> brought your mix down to <b>{pct}%</b> {when}.
      </>
    );
  };
  const feedbackList = (list: Detail[], withHints: boolean) =>
    ordered(list).map((d, i) => (
      <div key={i} className="grid gap-1">
        <div className="flex justify-between gap-2" style={{ fontSize: 12 }}>
          <span style={{ fontWeight: 600 }}>{d.description}</span>
          <span style={{ fontWeight: 700, color: d.score >= 0.9 ? 'var(--brand)' : d.guard ? 'var(--danger)' : 'var(--ink)', flex: 'none' }}>{status(d)}</span>
        </div>
        <div style={{ height: 8, borderRadius: 99, background: '#fff', border: '1.5px solid var(--ink)', overflow: 'hidden' }}>
          <div style={{ width: `${Math.round(d.score * 100)}%`, height: '100%', background: d.score >= 0.9 ? 'var(--brand)' : d.guard ? 'var(--danger)' : 'var(--sun)' }} />
        </div>
        {withHints && d.score < 0.9 && <p className="ml-muted" style={{ fontSize: 11.5 }}>→ {d.hint}</p>}
      </div>
    ));

  // The sidebar when no sound is selected: the feedback, in the sidebar's one scroll area.
  const feedbackPanel = !check ? undefined : (
    <div className="grid gap-2.5 content-start">
      <p style={{ fontSize: 12 }}>
        {locked ? (
          <>
            {summary(check.finalDetails || check.details, check.finalRaw ?? check.final ?? check.first, 'at your final submission')} Here is how it did.
          </>
        ) : (
          <>
            {summary(check.details, check.first, 'when you checked it')} More than one fix can work. Use these tips, then make your final submission.
          </>
        )}
      </p>
      {feedbackList(locked ? check.finalDetails || check.details : check.details, false)}
      {!locked && <p className="ml-muted" style={{ fontSize: 11.5 }}>Your tips stay above the room while you work. Click a bubble to edit it; click empty space to see this again.</p>}
    </div>
  );

  const checkPanel = (
    <div className="grid gap-2" aria-live="polite">
      {!check && (
        <>
          <button
            id="btn-check-mix"
            onClick={handleCheckMix}
            disabled={!changedFromStart}
            className="ml-primary disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Check my mix
          </button>
          <p className="ml-muted text-center" style={{ fontSize: 11.5 }}>
            {changedFromStart
              ? "You get one check with tips. Then you fix what's left and make your final submission."
              : `Change at least ${MIN_CHANGED - changedCount} more ${MIN_CHANGED - changedCount === 1 ? 'sound' : 'sounds'}, then check. You only get one check.`}
          </p>
        </>
      )}
      {check && !locked && (
        <>
          {selectedBubbleId && (
            <button onClick={() => setSelectedBubbleId(null)} className="ml-link text-left" style={{ fontSize: 12 }}>
              See your feedback ({check.first}% solved at your check)
            </button>
          )}
          <p style={{ fontSize: 12.5 }}>{KEEP_WORKING_LINE}</p>
          {!confirmSubmit ? (
            <button id="btn-submit-fix" onClick={() => setConfirmSubmit(true)} className="ml-primary">
              Final submission
            </button>
          ) : (
            <div className="ml-nudge grid gap-2">
              {explainRequired && !(explanations[currentChallenge.id] || '').trim() && (
                <p className="flex items-start gap-1.5 font-semibold" style={{ fontSize: 12.5, color: 'var(--danger)' }}>
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    You haven't explained a fix yet. It's part of your score.{' '}
                    <button type="button" className="underline" onClick={() => document.getElementById('explain-fix')?.focus()}>
                      Write it now
                    </button>
                  </span>
                </p>
              )}
              <p style={{ fontSize: 12.5 }}>This is your final submission. It locks in your score. Ready?</p>
              <div className="flex gap-2">
                <button onClick={handleSubmit} className="ml-btn flex-1" style={{ background: 'var(--sun)' }}>Yes, submit</button>
                <button onClick={() => setConfirmSubmit(false)} className="ml-btn flex-1">Not yet</button>
              </div>
            </div>
          )}
        </>
      )}
      {locked && (
        <div className="ml-nudge flex items-center justify-between" style={{ padding: '8px 12px' }}>
          <span style={{ fontSize: 12.5 }}>
            <b>Final score</b>
            {check.first !== check.final && (
              <span className="block ml-muted" style={{ fontSize: 11 }}>At your check: {check.first}%</span>
            )}
          </span>
          <b className="ml-display" style={{ fontSize: 26 }}>{check.final}%</b>
        </div>
      )}
      {/* Turn In counts the explanation too (fix 80%, explanation 20%), so say why its number can differ. */}
      {locked && explainRequired && (
        (explanations[currentChallenge.id] || '').trim() ? (
          <p className="flex items-center gap-1.5" style={{ fontSize: 12.5 }}>
            <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand)' }} />
            Explanation written (20% of this challenge).
          </p>
        ) : (
          <p className="flex items-start gap-1.5 font-semibold" style={{ fontSize: 12.5, color: 'var(--danger)' }}>
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Explanation not written yet. It's 20% of this challenge, so Turn In shows a lower score until you add it.{' '}
              <button type="button" className="underline" onClick={() => document.getElementById('explain-fix')?.focus()}>
                Write it now
              </button>
            </span>
          </p>
        )
      )}
      {locked && nextChallengeIdx >= 0 && (
        <button
          type="button"
          onClick={() => handleSelectChallenge(nextChallengeIdx)}
          className="ml-primary inline-flex items-center justify-center gap-2"
          title={`Go to ${MIXING_CHALLENGES[nextChallengeIdx].shortTitle}`}
        >
          Next challenge
          <ArrowRight className="w-4 h-4" />
        </button>
      )}
      {locked && nextChallengeIdx < 0 && (
        <p className="ml-muted text-center" style={{ fontSize: 12 }}>
          {assigned?.length ? 'All your assigned challenges are submitted.' : 'Every challenge is submitted.'} Head to Turn In when you're ready.
        </p>
      )}
    </div>
  );

  const selectedBubble = challengeBubbles.find((b) => b.id === selectedBubbleId) || null;

  const handleUpdateBubble = (updated: SoundBubble) => {
    if (locked) return;
    setChallengeBubbles((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    setHasUnsavedChanges(true);
  };

  const displayedBubbles = isABComparing ? currentChallenge.initialBubbles : challengeBubbles;

  return (
    <div id="challenges-view" className="w-full h-full flex gap-2.5 px-3 pb-2.5 overflow-hidden">
      <div className="flex-1 min-w-0 flex flex-col gap-2.5 overflow-hidden">
        {/* Challenge picker + tools */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar" role="group" aria-label="Challenges">
            {MIXING_CHALLENGES.map((ch, idx) => {
              const pct = challengePercent(ch.id, challengeScores[ch.id] || 0);
              const tried = !!checks[ch.id];
              const isSelected = activeChallengeIdx === idx;
              return (
                <button
                  key={ch.id}
                  onClick={() => handleSelectChallenge(idx)}
                  className={`ml-pill ${isSelected ? 'on' : ''} ${assigned && !assigned.includes(ch.id) ? 'ml-unassigned' : ''}`}
                  aria-pressed={isSelected}
                  title={assigned && !assigned.includes(ch.id) ? `${ch.title} (not part of this assignment)` : ch.title}
                >
                  <span>#{idx + 1}</span>
                  <span className="truncate max-w-[130px]">{ch.shortTitle || ch.title.split(': ')[1]}</span>
                  {tried && <em>{checks[ch.id].final !== undefined ? <Check className="w-3 h-3 inline" aria-label="submitted" /> : null}{pct}%</em>}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setIsABComparing(!isABComparing)}
              title="Switch between your mix and the original problem mix"
              className={`ml-pill ${isABComparing ? 'on' : ''}`}
              aria-pressed={isABComparing}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{isABComparing ? 'Showing the original' : 'Compare to original'}</span>
            </button>
            {/* Teacher authoring: open the app with ?author in the address to show this. */}
            {isAuthor && (
              <button onClick={handleCopyCode} title="Copy this challenge's diagram (teacher authoring)" className="ml-pill">
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedCode ? 'Copied!' : 'Copy diagram'}</span>
              </button>
            )}
            <button
              onClick={handleResetChallenge}
              disabled={locked}
              title={locked ? 'Submitted: this challenge is locked' : 'Start this challenge over'}
              aria-label="Start this challenge over"
              className="ml-pill disabled:opacity-40"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {statusMessage && (
          <div className="ml-nudge flex items-center justify-between shrink-0">
            <span>{statusMessage}</span>
            <button onClick={() => setStatusMessage(null)} className="ml-link text-[12px]">
              Dismiss
            </button>
          </div>
        )}

        <div className="ml-card flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* The problem */}
          <div className="px-4 pt-3 pb-2.5 shrink-0" style={{ borderBottom: '2px solid var(--ink)' }}>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="ml-display" style={{ fontSize: 16 }}>{currentChallenge.title.replace(/^Challenge #\d+:\s*/, '')}</h2>
              {locked && (
                <span className="ml-chip" style={{ padding: '0 8px', fontSize: 11, background: 'var(--sun)' }}>Submitted: {check.final}%</span>
              )}
            </div>
            <p className="mt-1" style={{ fontSize: 13 }}>{currentChallenge.taskGoal}</p>
            {/* Tips from the check stay pinned here, so they're still visible while a sound is being edited. */}
            {check && !locked && (() => {
              const tips = ordered(check.details).filter((d) => d.score < 0.9);
              return (
                <div className="ml-nudge mt-2 grid gap-0.5" style={{ fontSize: 12.5, padding: '6px 10px' }}>
                  <b>{tips.length ? 'Tips from your check' : 'Your check found nothing left to fix. Make your final submission when ready.'}</b>
                  {tips.map((d, i) => (
                    <span key={i} className="flex gap-1.5">
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: d.guard ? 'var(--danger)' : 'var(--brand)' }} aria-hidden="true" />
                      <span>{d.hint}</span>
                    </span>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* Stage */}
          <div className="flex-1 min-h-0 w-full relative">
            <Stage3D
              protectLowEnd={false}
              bubbles={displayedBubbles}
              selectedId={selectedBubbleId}
              onSelectBubble={locked ? () => {} : setSelectedBubbleId}
              onUpdateBubble={handleUpdateBubble}
              onDuplicateBubble={() => {}}
              onDeleteBubble={() => {}}
              viewMode={viewMode}
              theme={theme}
              currentTime={currentTime}
              readOnly={isABComparing || locked}
            />
            {isABComparing && (
              <div className="absolute top-3 left-3 ml-pill on pointer-events-none">The original problem mix</div>
            )}
          </div>

          {/* Explain your fix: reasoning, not just a score. Included in the submission code. */}
          <div className="shrink-0 px-4 py-2.5" style={{ borderTop: '2px solid var(--ink)' }}>
            {/* Challenges with their own question ask just that; the rest ask about one fix. */}
            <label htmlFor="explain-fix" className="flex items-baseline gap-3 mb-1" style={{ fontSize: 12.5 }}>
              <span className="font-bold">{currentChallenge.explainPrompt || 'Explain one of your fixes.'}</span>
            </label>
            <textarea
              id="explain-fix"
              value={explanations[currentChallenge.id] || ''}
              onChange={(e) => onExplanationChange(currentChallenge.id, e.target.value.slice(0, 600))}
              rows={2}
              maxLength={600}
              placeholder={currentChallenge.explainPrompt ? 'Your answer' : 'What you changed, and why it helps the mix.'}
              className="ml-input w-full resize-none"
              style={{ fontSize: 12.5 }}
            />
          </div>
        </div>
      </div>

        {/* Right Inspector */}
        <Inspector
          selectedBubble={selectedBubble}
          onUpdateBubble={handleUpdateBubble}
          onDuplicateBubble={() => {}}
          onDeleteBubble={() => {}}
          isOpen={isInspectorOpen}
          onToggleOpen={() => setIsInspectorOpen(!isInspectorOpen)}
          theme={theme}
          footer={checkPanel}
          idle={feedbackPanel}
          idleTitle={locked ? 'Submitted' : 'Your feedback'}
        />
    </div>
  );
};
