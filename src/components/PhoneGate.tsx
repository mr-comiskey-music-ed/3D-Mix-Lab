import React, { useEffect, useState } from 'react';
import { Copy, Check, Send } from 'lucide-react';

/** Narrower than this, the stage is too small to place sounds. */
const QUERY = '(max-width: 699px)';
const SKIP_KEY = 'phone-gate-skipped';

const isSmall = () => typeof window !== 'undefined' && window.matchMedia(QUERY).matches;

/**
 * Whether to show the phone screen. App renders the gate *instead of* the app while it is up:
 * a phone browser widens its page to fit the app's wide layout, which pushed the gate off-screen.
 */
export const usePhoneGate = () => {
  const [small, setSmall] = useState(isSmall);
  const [skipped, setSkipped] = useState(() => {
    try {
      return sessionStorage.getItem(SKIP_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const on = () => setSmall(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const skip = () => {
    try {
      sessionStorage.setItem(SKIP_KEY, '1');
    } catch {
      /* fine: it just asks again next time */
    }
    setSkipped(true);
  };

  return { small, gated: small && !skipped, skip };
};

interface PhoneGateProps {
  /** Open Turn In on its own, sized for the phone. */
  onTurnIn: () => void;
  onSkip: () => void;
}

/** On a phone-sized screen, explain that the app is made for Chromebooks (students can still turn in or try it). */
export const PhoneGate: React.FC<PhoneGateProps> = ({ onTurnIn, onSkip }) => {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      /* Copy isn't allowed here: the link is still in the address bar. */
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="phone-gate-title"
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 overflow-y-auto"
      style={{ background: 'var(--brand)', width: '100dvw', height: '100dvh' }}
    >
      <div className="ml-card w-full max-w-[380px] p-6 flex flex-col gap-4 text-center items-center">
        <img src="/favicon.svg" alt="" width={64} height={64} />
        <h1 id="phone-gate-title" className="ml-display" style={{ fontSize: 22 }}>
          Open this on your Chromebook
        </h1>
        <p className="ml-muted" style={{ fontSize: 14.5, lineHeight: 1.5 }}>
          3D Mix Lab needs a bigger screen. On a phone the room is too small to place and move sounds. Your work saves
          in the browser where you do it, so use the same Chromebook each time.
        </p>
        <button type="button" className="ml-primary w-full flex items-center justify-center gap-2" onClick={copy}>
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Link copied' : 'Copy link'}
        </button>
        <button type="button" className="ml-secondary w-full flex items-center justify-center gap-2" onClick={onTurnIn}>
          <Send className="w-4 h-4" />
          Turn in my work
        </button>
        <p className="ml-muted" style={{ fontSize: 12.5, lineHeight: 1.45 }}>
          Turning in from this phone only sends work you did on this phone's browser.
        </p>
        <button type="button" className="ml-link self-center inline-flex items-center min-h-11 px-3" onClick={onSkip}>
          Try the full app anyway
        </button>
      </div>
    </div>
  );
};
