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

  let title = 'Delete Instrument';
  let message = '';
  let subMessage = '';

  if (state.type === 'instrument') {
    title = 'Delete Instrument';
    message = `Are you sure you want to delete "${state.bubbleName}"?`;
    subMessage = 'This will remove the instrument, its 3D stage presence, and all associated arrangement regions.';
  } else if (state.type === 'multiple-instruments') {
    title = `Delete ${state.bubbleIds.length} Instruments`;
    message = `Are you sure you want to delete ${state.bubbleIds.length} selected instruments?`;
    subMessage = state.bubbleNames.length > 0
      ? `Tracks to delete: ${state.bubbleNames.join(', ')}`
      : 'This will remove all selected instruments and their arrangement regions.';
  } else if (state.type === 'timeline-region') {
    title = 'Delete Arrangement Region';
    message = `Are you sure you want to delete this arrangement block for "${state.bubbleName}"${
      state.timeRange ? ` (${state.timeRange})` : ''
    }?`;
    subMessage = 'Only this timeline region block will be removed. The instrument itself will remain active in your mix.';
  } else if (state.type === 'timeline-regions') {
    title = `Delete ${state.regions.length} Arrangement Blocks`;
    message = `Are you sure you want to delete the ${state.regions.length} selected arrangement blocks?`;
    subMessage = `From: ${state.bubbleNames.join(', ')}. Only these blocks will be removed. The instruments stay in your mix.`;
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
          <button type="button" onClick={onConfirm} className="ml-btn" style={{ background: '#ff5c8a', color: '#fff' }}>
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>
      </div>
    </div>
  );
};
