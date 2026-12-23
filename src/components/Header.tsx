import React, { useEffect, useState } from 'react';
import { memoIgnoringCallbacks } from '../utils/memo';
import { Undo2, Redo2, HelpCircle, CloudCheck, CloudAlert } from 'lucide-react';
import { getSaveStatus, onSaveStatus } from '../utils/storage';
import { ViewMode, ActiveTab, ThemeMode } from '../types';

/** "Saved": everything is kept in this browser as you work. Says so loudly if saving stops working. */
const SaveBadge: React.FC = () => {
  const [status, setStatus] = useState(getSaveStatus);
  useEffect(() => onSaveStatus(setStatus), []);
  if (status === 'failed') {
    return (
      <span
        role="status"
        className="ml-chip shrink-0"
        style={{ background: 'var(--sun)', paddingRight: 10 }}
        title="This browser isn't letting the app save. Make your code on Turn In before you close the tab."
      >
        <CloudAlert className="w-4 h-4" />
        Not saving
      </span>
    );
  }
  return (
    <span
      role="status"
      className="flex items-center gap-1 shrink-0 text-[12.5px] font-semibold"
      style={{ color: '#e2f4ea' }}
      title="Your work saves automatically in this browser on this Chromebook."
    >
      <CloudCheck className="w-4 h-4" aria-hidden="true" />
      <span className="hidden min-[1200px]:inline">Saved</span>
      <span className="sr-only min-[1200px]:hidden">Saved</span>
    </span>
  );
};

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  theme?: ThemeMode;
  setTheme?: (theme: ThemeMode) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenTour: () => void;
  /** Overall challenge progress, 0–100 (checks passed out of all checks). */
  /** Challenges with a final submission, out of all of them (shown on the tab without an assignment link). */
  challengesDone: { done: number; total: number };
  /** Extra pills shown before the view switcher (e.g. which song). */
  children?: React.ReactNode;
  /**
   * With an assignment link: each assigned tab's step number and progress (done / total). Tabs not in the
   * assignment are faded (still clickable); Turn In is always the last step.
   */
  steps?: Partial<Record<ActiveTab, { n: number; done: number; total: number }>> | null;
}

const TABS: { id: ActiveTab; label: string }[] = [
  { id: 'sandbox', label: 'My 3 Songs' },
  { id: 'songs', label: 'Diagram a Song' },
  { id: 'challenges', label: 'Challenges' },
  { id: 'examples', label: 'Examples' },
  { id: 'grader', label: 'Turn In' },
];

const VIEWS: { id: ViewMode; label: string }[] = [
  { id: 'front', label: 'Front' },
  { id: 'top', label: "Bird's-Eye" },
  { id: '3d', label: '3D' },
];

const HeaderInner: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  viewMode,
  setViewMode,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenTour,
  challengesDone,
  children,
  steps = null,
}) => {
  const showViews = activeTab !== 'grader';
  return (
    <header id="app-header" className="h-[58px] px-4 flex items-center gap-3 min-[1500px]:gap-4 shrink-0 text-white z-30 select-none">
      <div className="flex items-center gap-2.5 shrink-0">
        <img src="/favicon.svg" alt="" width={36} height={36} className="block" draggable={false} />
        <div className="ml-display whitespace-nowrap" style={{ fontSize: 21 }}>
          3D MIX <span style={{ color: 'var(--sun)' }}>LAB</span>
        </div>
      </div>

      <nav id="nav-tabs" className="ml-nav flex items-center gap-0.5" aria-label="Sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            onClick={() => setActiveTab(t.id)}
            className={`${activeTab === t.id ? 'on' : ''} ${steps && !steps[t.id] ? 'ml-unassigned' : ''}`}
            aria-current={activeTab === t.id ? 'page' : undefined}
            title={steps && !steps[t.id] ? 'Not part of this assignment' : undefined}
          >
            {steps?.[t.id] && (
              <span
                className="mr-1.5 inline-grid place-items-center w-[17px] h-[17px] rounded-full text-[10px] font-black align-middle"
                style={{ border: '1.5px solid currentColor', background: steps[t.id]!.total && steps[t.id]!.done >= steps[t.id]!.total ? 'var(--sun)' : 'transparent', color: steps[t.id]!.total && steps[t.id]!.done >= steps[t.id]!.total ? 'var(--ink)' : undefined }}
              >
                {steps[t.id]!.total && steps[t.id]!.done >= steps[t.id]!.total ? '✓' : steps[t.id]!.n}
              </span>
            )}
            {t.label}
            {steps?.[t.id] && steps[t.id]!.total > 1 && !(steps[t.id]!.done >= steps[t.id]!.total) && (
              <span className="ml-1 text-[10.5px] font-bold opacity-80">
                {steps[t.id]!.done}/{steps[t.id]!.total}
              </span>
            )}
            {!steps && t.id === 'challenges' && challengesDone.done > 0 && (
              <span
                className="ml-1.5 text-[10.5px] font-bold px-1.5 rounded-full tabular-nums"
                style={activeTab === t.id ? { background: 'var(--ink)', color: '#fff' } : { background: 'var(--sun)', color: 'var(--ink)' }}
                title={`${challengesDone.done} of ${challengesDone.total} challenges submitted`}
              >
                {challengesDone.done}/{challengesDone.total}
              </span>
            )}
          </button>
        ))}
      </nav>

      <div className="flex-1" />
      {children}

      {showViews && (
        <div id="view-mode-switcher" className="flex items-center gap-1" role="group" aria-label="View">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              id={`view-${v.id}`}
              onClick={() => setViewMode(v.id)}
              className={`ml-pill ${viewMode === v.id ? 'on' : ''}`}
              aria-pressed={viewMode === v.id}
            >
              {v.label}
            </button>
          ))}
        </div>
      )}

      <SaveBadge />

      <div id="undo-redo-controls" className="flex items-center gap-1">
        <button id="btn-undo" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo" className="ml-pill disabled:opacity-40" style={{ padding: '4px 7px' }}>
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button id="btn-redo" onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo" className="ml-pill disabled:opacity-40" style={{ padding: '4px 7px' }}>
          <Redo2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <button id="btn-quick-tour" onClick={onOpenTour} title="Quick tour and keyboard shortcuts" aria-label="Help" className="ml-pill">
        <HelpCircle className="w-3.5 h-3.5" />
        <span className="hidden min-[1440px]:inline">Help</span>
      </button>
    </header>
  );
};

export const Header = memoIgnoringCallbacks(HeaderInner);
