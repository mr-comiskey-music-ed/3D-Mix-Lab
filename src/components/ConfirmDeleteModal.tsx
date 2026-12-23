import React, { useEffect } from 'react';
import { Trash2, AlertTriangle, X } from 'lucide-react';
import { ThemeMode } from '../types';

export type ConfirmDeleteState =
  | {
      type: 'instrument';
      bubbleId: string;
      bubbleName: string;
    }
  | {
      type: 'multiple-instruments';
      bubbleIds: string[];
      bubbleNames: string[];
    }
  | {
      type: 'timeline-region';
      bubbleId: string;
      bubbleName: string;
      regionId: string;
      timeRange?: string;
    }
  | {
      type: 'timeline-regions';
      regions: { bubbleId: string; regionId: string }[];
      bubbleNames: string[];
    };

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  state: ConfirmDeleteState | null;
  onConfirm: () => void;
  onCancel: () => void;
  theme?: ThemeMode;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  isOpen,
  state,
  onConfirm,
  onCancel,
  theme = 'dark',
}) => {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        onConfirm();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onCancel, onConfirm]);

  if (!isOpen || !state) return null;

  const isLight = theme === 'light';

  // Plain words, and a reminder that Undo brings it back.
  let title = 'Delete this sound?';
  let message = '';
  let subMessage = 'You can undo this (Ctrl+Z).';

  if (state.type === 'instrument') {
    title = `Delete ${state.bubbleName}?`;
    message = 'It comes off the stage, along with its Timeline blocks.';
  } else if (state.type === 'multiple-instruments') {
    title = `Delete ${state.bubbleIds.length} sounds?`;
    message = state.bubbleNames.length > 0 ? state.bubbleNames.join(', ') : 'Every selected sound comes off the stage.';
  } else if (state.type === 'timeline-region') {
    title = 'Delete this Timeline block?';
    message = `The block for ${state.bubbleName}${state.timeRange ? ` (${state.timeRange})` : ''} is removed. The sound stays in your mix.`;
  } else if (state.type === 'timeline-regions') {
    title = `Delete ${state.regions.length} Timeline blocks?`;
    message = `From ${state.bubbleNames.join(', ')}. The sounds stay in your mix.`;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="ml-scrim"
      onClick={onCancel}
    >
      <div className="ml-card ml-modal w-full max-w-md" style={{ color: 'var(--ink)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="ml-display" style={{ fontSize: 17 }}>{title}</h3>
          <button onClick={onCancel} className="ml-x" aria-label="Cancel">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="mt-2 font-semibold" style={{ fontSize: 14 }}>{message}</p>
        <p className="ml-muted mt-1" style={{ fontSize: 12.5 }}>{subMessage}</p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button type="button" onClick={onCancel} className="ml-btn">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} className="ml-btn" style={{ background: 'var(--danger)', color: '#fff' }}>
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>
      </div>
    </div>
  );
};
