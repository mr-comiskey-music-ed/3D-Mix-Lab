import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ChevronRight,
  ChevronLeft,
  X,
} from 'lucide-react';
import { TourStep } from '../types';

interface QuickTourModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface InteractiveTourStep extends TourStep {
  targetId: string;
  badge: string;
  preferredPosition: 'bottom' | 'top' | 'left' | 'right' | 'center';
  /** A list of keys and what they do (the shortcuts step). */
  keys?: [string, string][];
}

const TOUR_STEPS: InteractiveTourStep[] = [
  {
    targetId: 'my-songs-bar',
    badge: 'Your songs',
    title: 'Pick your song',
    subtitle: 'Song 1, 2 or 3',
    content:
      "Choose a song tab, paste the song's YouTube link (it loads right away) and type the title and artist. If YouTube is blocked at school, use an MP3 instead. The play button at the bottom plays the song while you work.",
    preferredPosition: 'bottom',
  },
  {
    targetId: 'palette-panel',
    badge: 'Instruments',
    title: 'Add what you hear',
    subtitle: 'One bubble for each sound',
    content:
      "Listen, and add each instrument you hear with its + button (or drag it onto the stage). Can't find it? Make a custom instrument at the bottom.",
    preferredPosition: 'right',
  },
  {
    targetId: 'mix-diagram-stage',
    badge: 'The room',
    title: 'Place it in the room',
    subtitle: 'X = pan · Y = frequency · Z = depth',
    content:
      'Left to right is pan. Bottom to top is frequency: low sounds sit low, high sounds sit high. Front to back is depth: louder sounds are closer. Drag a bubble to move it, or drag its edges to resize it. With the keyboard, Tab to a sound and use the arrow keys. Switch between Front, Bird\'s-Eye and 3D at the top.',
    preferredPosition: 'bottom',
  },
  {
    targetId: 'inspector-panel',
    badge: 'Sound editor',
    title: 'Fine-tune the sound',
    subtitle: 'Size and character',
    content:
      'Click a bubble on the stage and its sliders show up here. Width is how spread out the sound is. Frequency range is how much of the low-to-high range it covers. Distortion gives the bubble a spiky edge, and reverb leaves a blurry trail toward the back wall. A guide box tells you where that instrument usually sits.',
    preferredPosition: 'left',
  },
  {
    targetId: 'arrangement-timeline-drawer',
    badge: 'Timeline · optional',
    title: 'When does each part play?',
    subtitle: 'Optional, and not graded',
    content:
      'If you want, drag and resize the blocks to show when each part plays. Bubbles fade out on the stage when their part is silent. This part is optional and doesn\'t count toward your grade, so you can skip it.',
    preferredPosition: 'top',
  },
  {
    targetId: 'app-header',
    badge: 'The tabs',
    title: 'Everything else',
    subtitle: 'Diagram a Song · Challenges · Examples · Turn In',
    content:
      'Diagram a Song: diagram a song your teacher picked, then see how close you got. Challenges: fix a mix that sounds wrong. Examples: explore finished mixes. When you\'re done, go to Turn In, make your code and paste it into Google Classroom.',
    preferredPosition: 'bottom',
  },
  {
    targetId: 'mix-diagram-stage',
    badge: 'Keyboard',
    title: 'Keyboard shortcuts',
    subtitle: 'Faster with the keyboard',
    content: 'Click a bubble or Tab to it first.',
    keys: [
      ['Arrow keys', 'Move the sound (Shift: bigger steps)'],
      ['1 – 0', 'Set depth, front (1) to back (0)'],
      ['Ctrl+D', 'Duplicate'],
      ['Delete', 'Delete'],
      ['Ctrl+A', 'Select every sound'],
      ['Ctrl+Z / Ctrl+Y', 'Undo / Redo'],
      ['Space', 'Play or pause the song'],
    ],
    preferredPosition: 'right',
  },
];

export const QuickTourModal: React.FC<QuickTourModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [currentStep, setCurrentStep] = useState(0);
  // Every time the tour opens, it starts from the first step.
  useEffect(() => {
    if (isOpen) setCurrentStep(0);
  }, [isOpen]);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const step = TOUR_STEPS[currentStep];
  const isLast = currentStep === TOUR_STEPS.length - 1;

  // Measure target DOM element rectangle
  const updateTargetRect = useCallback(() => {
    if (!isOpen) return;
    const targetEl = document.getElementById(step.targetId);
    if (targetEl) {
      const rect = targetEl.getBoundingClientRect();
      setTargetRect(rect);
    } else {
      setTargetRect(null);
    }
  }, [isOpen, step.targetId]);

  useEffect(() => {
    updateTargetRect();
    window.addEventListener('resize', updateTargetRect);
    window.addEventListener('scroll', updateTargetRect, true);

    const timer = setTimeout(updateTargetRect, 60);

    return () => {
      window.removeEventListener('resize', updateTargetRect);
      window.removeEventListener('scroll', updateTargetRect, true);
      clearTimeout(timer);
    };
  }, [currentStep, updateTargetRect]);

  // Keyboard navigation for tour (Left/Right/Escape)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setCurrentStep((prev) => Math.min(TOUR_STEPS.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentStep((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Calculate card positioning smartly relative to target rectangle
  const getCardStyle = (): React.CSSProperties => {
    const defaultStyle: React.CSSProperties = {
      position: 'fixed',
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)',
    };

    if (!targetRect) return defaultStyle;

    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const cardW = Math.min(480, winW - 32);
    const cardH = 290;
    const margin = 16;

    if (step.preferredPosition === 'bottom') {
      // Below target, or inside lower target area
      if (targetRect.bottom + cardH + margin < winH) {
        return {
          position: 'fixed',
          left: Math.max(margin, Math.min(winW - cardW - margin, targetRect.left + (targetRect.width - cardW) / 2)),
          top: targetRect.bottom + margin,
        };
      }
      return {
        position: 'fixed',
        left: Math.max(margin, Math.min(winW - cardW - margin, targetRect.left + (targetRect.width - cardW) / 2)),
        bottom: margin + 12,
      };
    } else if (step.preferredPosition === 'top') {
      if (targetRect.top - cardH - margin > 0) {
        return {
          position: 'fixed',
          left: Math.max(margin, Math.min(winW - cardW - margin, targetRect.left + (targetRect.width - cardW) / 2)),
          top: Math.max(margin, targetRect.top - cardH - margin),
        };
      }
      return {
        position: 'fixed',
        left: Math.max(margin, Math.min(winW - cardW - margin, targetRect.left + (targetRect.width - cardW) / 2)),
        top: margin + 12,
      };
    } else if (step.preferredPosition === 'right') {
      if (targetRect.right + cardW + margin < winW) {
        return {
          position: 'fixed',
          left: targetRect.right + margin,
          top: Math.max(margin, Math.min(winH - cardH - margin, targetRect.top + 30)),
        };
      }
      return {
        position: 'fixed',
        right: margin,
        top: Math.max(margin, Math.min(winH - cardH - margin, targetRect.top + 30)),
      };
    } else if (step.preferredPosition === 'left') {
      if (targetRect.left - cardW - margin > 0) {
        return {
          position: 'fixed',
          left: Math.max(margin, targetRect.left - cardW - margin),
          top: Math.max(margin, Math.min(winH - cardH - margin, targetRect.top + 30)),
        };
      }
      return {
        position: 'fixed',
        left: margin,
        top: Math.max(margin, Math.min(winH - cardH - margin, targetRect.top + 30)),
      };
    }

    return defaultStyle;
  };

  const pad = 6;
  const tX = targetRect ? Math.max(0, targetRect.left - pad) : 0;
  const tY = targetRect ? Math.max(0, targetRect.top - pad) : 0;
  const tW = targetRect ? targetRect.width + pad * 2 : 0;
  const tH = targetRect ? targetRect.height + pad * 2 : 0;

  return (
    <div className="fixed inset-0 z-[100] pointer-events-auto select-none overflow-hidden animate-fadeIn">
      {/* 1. Backdrop SVG Mask with Soft Blur & Darkened Backdrop */}
      <svg className="fixed inset-0 w-full h-full pointer-events-none z-[100]">
        <defs>
          <mask id="tour-spotlight-mask">
            {/* White = opaque backdrop cover */}
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {/* Black hole = transparent cutout illuminating the target element */}
            {targetRect && (
              <rect
                x={tX}
                y={tY}
                width={tW}
                height={tH}
                rx="14"
                fill="black"
              />
            )}
          </mask>
        </defs>

        {/* Darkening & Backdrop Blur Applied to Everything OUTSIDE the Spotlight */}
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(3, 7, 18, 0.82)"
          mask="url(#tour-spotlight-mask)"
          className="backdrop-blur-[2.5px] transition-all duration-300 motion-reduce:transition-none pointer-events-auto"
          onClick={onClose}
        />
      </svg>

      {/* 2. Spotlight Cutout Animated Glow Border */}
      {targetRect && (
        <div
          className="fixed pointer-events-none z-40 rounded-xl transition-all duration-300 motion-reduce:transition-none"
          style={{
            left: `${tX}px`,
            top: `${tY}px`,
            width: `${tW}px`,
            height: `${tH}px`,
            boxShadow: '0 0 0 3px #ffd23f, 0 0 0 5.5px #0f1533',
          }}
        >
          {/* Target Element Floating Tag */}
          <div className="ml-chip absolute -top-4 left-4" style={{ background: 'var(--sun)', padding: '1px 10px', fontSize: 11 }}>
            <span>{step.badge}</span>
          </div>
        </div>
      )}

      {/* 3. Interactive Floating Tour Card */}
      <div
        ref={cardRef}
        style={getCardStyle()}
        className="ml-card ml-modal z-[101] w-[440px] max-w-[calc(100vw-32px)] flex flex-col overflow-hidden transition-all duration-300 motion-reduce:transition-none"
        // ml-modal adds padding; the sections below bring their own.
        data-tour-card
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-step-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <span className="ml-muted font-bold uppercase tracking-wider" style={{ fontSize: 11 }}>
            Tour · Step {currentStep + 1} of {TOUR_STEPS.length}
          </span>
          <button onClick={onClose} title="Close the tour (Esc)" aria-label="Close the tour" className="ml-x">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Card Body */}
        <div className="space-y-3 pt-2">
          <div>
            <h4 id="tour-step-title" className="ml-display" style={{ fontSize: 17 }}>{step.title}</h4>
            <p className="ml-muted mt-0.5" style={{ fontSize: 12.5 }}>{step.subtitle}</p>
          </div>

          <p style={{ fontSize: 13.5, lineHeight: 1.5 }}>
            {step.content}
          </p>
          {step.keys && (
            <dl className="grid gap-x-3 gap-y-1" style={{ gridTemplateColumns: 'auto 1fr', fontSize: 12.5 }}>
              {step.keys.map(([k, what]) => (
                <React.Fragment key={k}>
                  <dt>
                    <kbd className="ml-chip" style={{ padding: '0 7px', fontSize: 11.5, fontFamily: 'inherit', fontWeight: 700 }}>{k}</kbd>
                  </dt>
                  <dd>{what}</dd>
                </React.Fragment>
              ))}
            </dl>
          )}

          {/* Step Progress Dots */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-1.5">
              {TOUR_STEPS.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setCurrentStep(i)}
                  title={`Go to step ${i + 1}`}
                  aria-label={`Step ${i + 1}`}
                  aria-current={i === currentStep ? 'step' : undefined}
                  className="h-2.5 rounded-full transition-all motion-reduce:transition-none"
                  style={{ width: i === currentStep ? 22 : 10, background: i === currentStep ? 'var(--sun)' : '#fff', border: '1.5px solid var(--ink)' }}
                />
              ))}
            </div>
            <span className="ml-muted" style={{ fontSize: 11.5 }}>
              ← → to move
            </span>
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="pt-3 mt-3 flex items-center justify-between" style={{ borderTop: '2px solid var(--ink)' }}>
          <button
            onClick={() => setCurrentStep((prev) => Math.max(0, prev - 1))}
            disabled={currentStep === 0}
            className="ml-btn"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Previous</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="ml-link text-[12.5px]"
            >
              Skip tour
            </button>

            {isLast ? (
              <button
                onClick={onClose}
                className="ml-primary"
                style={{ width: 'auto', padding: '6px 16px' }}
              >
                Start mixing
              </button>
            ) : (
              <button
                onClick={() =>
                  setCurrentStep((prev) => Math.min(TOUR_STEPS.length - 1, prev + 1))
                }
                className="ml-primary"
                style={{ width: 'auto', padding: '6px 16px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
