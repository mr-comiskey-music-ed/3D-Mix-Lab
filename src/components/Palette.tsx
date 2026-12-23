import React, { useState, useRef } from 'react';
import { memoIgnoringCallbacks } from '../utils/memo';
import {
  DEFAULT_PALETTE_ITEMS,
  INSTRUMENT_CATEGORIES,
  getDiagramName,
  PaletteItem,
} from '../data/presets';
import { SoundBubble, ThemeMode } from '../types';
import { getInstrumentIconComponent } from '../utils/instrumentIcons';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Music,
  PlusCircle,
  FolderOpen,
  Sparkles,
} from 'lucide-react';

interface PaletteProps {
  onAddBubble: (template: Omit<SoundBubble, 'id' | 'regions'>, opts?: { spread?: boolean }) => void;
  isOpen: boolean;
  onToggleOpen: () => void;
  onLoadPresetTemplate: (presetName: string) => void;
  theme?: ThemeMode;
}

const PaletteInner: React.FC<PaletteProps> = ({
  onAddBubble,
  isOpen,
  onToggleOpen,
  onLoadPresetTemplate,
  theme = 'dark',
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<SoundBubble['category']>('keys_synth');
  const [customColor, setCustomColor] = useState('#3b82f6');
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [draggingItem, setDraggingItem] = useState<{
    item: PaletteItem;
    x: number;
    y: number;
  } | null>(null);
  const dragStartPos = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);

  if (!isOpen) {
    return (
      <button
        id="btn-open-palette"
        onClick={onToggleOpen}
        title="Open Instrument Palette"
        className="ml-btn absolute left-2 top-3 z-20"
      >
        <Music className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Instruments</span>
        <ChevronRight className="w-4 h-4" />
      </button>
    );
  }

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;

    onAddBubble({
      name: getDiagramName(customName.trim()),
      category: customCategory,
      color: customColor,
      x: 0,
      y: 60,
      z: 20,
      width: 120,
      height: 100,
      volume: 80,
      saturation: 0,
      reverb: 0,
      notes: '',
    });

    setCustomName('');
    setShowCustomModal(false);
  };

  const handleAddItem = (item: PaletteItem) => {
    onAddBubble({
      ...item,
      name: item.diagramName || getDiagramName(item.name),
      width: 120,
      height: 100,
      saturation: 0,
      reverb: 0,
      notes: '',
    }, { spread: true });
  };

  const filteredItems = selectedCategory === 'all'
    ? DEFAULT_PALETTE_ITEMS
    : DEFAULT_PALETTE_ITEMS.filter((item) => item.category === selectedCategory);

  return (
    <div
      id="palette-panel"
      className="w-60 flex flex-col shrink-0 h-full z-20 bg-white"
      style={{ borderRight: '2px solid var(--ink)', color: 'var(--ink)' }}
    >
      {/* Header */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between">
        <h3 className="ml-display" style={{ fontSize: 14 }}>Instruments</h3>
        <div className="flex items-center gap-1">
          <button
            onClick={onToggleOpen}
            className="ml-x"
            title="Hide instruments"
            aria-label="Hide instruments"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Category Filter Chips */}
      <div className="px-2.5 pb-2.5 flex flex-wrap gap-1" style={{ borderBottom: '2px solid var(--ink)' }}>
        <button
          onClick={() => setSelectedCategory('all')}
          className={`ml-tab ml-tab-sm ${selectedCategory === 'all' ? 'on' : ''}`}
        >
          All
        </button>
        {INSTRUMENT_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={`ml-tab ml-tab-sm ${selectedCategory === cat.id ? 'on' : ''}`}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0 ring-1 ring-[#0f1533]"
              style={{ backgroundColor: cat.color }}
            />
            <span>{cat.label}</span>
          </button>
        ))}
      </div>

      {/* Instrument List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {filteredItems.map((item, idx) => (
          <div
            key={idx}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              dragStartPos.current = { x: e.clientX, y: e.clientY };
              isDraggingRef.current = false;

              const handlePointerMove = (moveEvent: PointerEvent) => {
                if (!dragStartPos.current) return;
                const dx = moveEvent.clientX - dragStartPos.current.x;
                const dy = moveEvent.clientY - dragStartPos.current.y;
                if (!isDraggingRef.current && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
                  isDraggingRef.current = true;
                }
                if (isDraggingRef.current) {
                  setDraggingItem({
                    item,
                    x: moveEvent.clientX,
                    y: moveEvent.clientY,
                  });
                }
              };

              const handlePointerUp = (upEvent: PointerEvent) => {
                window.removeEventListener('pointermove', handlePointerMove);
                window.removeEventListener('pointerup', handlePointerUp);

                if (isDraggingRef.current) {
                  const stageEl = document.getElementById('mix-diagram-stage');
                  if (stageEl) {
                    const rect = stageEl.getBoundingClientRect();
                    const cx = Math.max(rect.left, Math.min(rect.right, upEvent.clientX));
                    const cy = Math.max(rect.top, Math.min(rect.bottom, upEvent.clientY));
                    const padX = 85;
                    const padY = 65;
                    const usableW = Math.max(200, rect.width - padX * 2);
                    const usableH = Math.max(200, rect.height - padY * 2);
                    const dropX = cx - rect.left;
                    const dropY = cy - rect.top;
                    const normX = Math.round(Math.max(-64, Math.min(64, ((dropX - padX) / usableW) * 128 - 64)));
                    const normY = Math.round(Math.max(0, Math.min(100, ((rect.height - padY - dropY) / usableH) * 100)));

                    onAddBubble({
                      ...item,
                      name: item.diagramName || getDiagramName(item.name),
                      x: normX,
                      y: normY,
                      width: 120,
                      height: 100,
                      saturation: 0,
                      reverb: 0,
                      notes: '',
                    });
                  } else {
                    handleAddItem(item);
                  }
                } else {
                  handleAddItem(item);
                }

                dragStartPos.current = null;
                isDraggingRef.current = false;
                setDraggingItem(null);
              };

              window.addEventListener('pointermove', handlePointerMove);
              window.addEventListener('pointerup', handlePointerUp);
            }}
            className="ml-inst group cursor-grab active:cursor-grabbing flex items-center justify-between select-none"
          >
            <div className="flex items-center gap-2.5 min-w-0 pr-2 pointer-events-none">
              <div
                className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  color: 'var(--ink)',
                  backgroundColor: `color-mix(in srgb, ${item.color} 35%, white)`,
                  border: '1.5px solid var(--ink)',
                }}
              >
                {getInstrumentIconComponent(item.category, item.name, "w-3.5 h-3.5")}
              </div>
              <div className="min-w-0">
                <h4 className="font-semibold text-[12.5px] truncate">
                  {item.name}
                </h4>
                <p className="ml-muted text-[10.5px] truncate">
                  {INSTRUMENT_CATEGORIES.find((c) => c.id === item.category)?.label || item.category.replace('_', '/')}
                </p>
              </div>
            </div>
            <button
              title={`Add ${item.name} to mix`}
              aria-label={`Add ${item.name} to mix`}
              className="ml-add"
              // Mouse and touch adds come from the row's pointer handler; Enter/Space click with detail 0.
              onClick={(e) => {
                if (e.detail === 0) handleAddItem(item);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Pinned Bottom "Custom" Instrument Option (Always Visible) */}
      <div className="p-2.5 shrink-0 bg-white" style={{ borderTop: '2px solid var(--ink)' }}>
        <button
          id="btn-palette-custom-instrument"
          onClick={() => setShowCustomModal(true)}
          className="ml-btn w-full"
          style={{ padding: '6px 12px' }}
        >
          <PlusCircle className="w-4 h-4" />
          <span>Custom instrument</span>
        </button>
      </div>

      {/* Custom Instrument Creator Modal */}
      {showCustomModal && (
        <div className="ml-scrim">
          <div className="ml-card ml-modal w-full max-w-sm">
            <h3 className="ml-display mb-3 flex items-center gap-2" style={{ fontSize: 16 }}>
              <PlusCircle className="w-4 h-4" />
              <span>Custom instrument</span>
            </h3>
            <form onSubmit={handleCreateCustom} className="space-y-3.5 text-xs">
              <div>
                <label htmlFor="custom-name" className="block mb-1 font-semibold">Name</label>
                <input
                  id="custom-name"
                  type="text"
                  autoFocus
                  required
                  placeholder="e.g. Cowbell, Banjo, Wurlitzer"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="ml-input w-full"
                />
              </div>

              <div>
                <label htmlFor="custom-group" className="block mb-1 font-semibold">Group</label>
                <select
                  id="custom-group"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value as SoundBubble['category'])}
                  className="ml-input w-full"
                >
                  {INSTRUMENT_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="custom-color" className="block mb-1 font-semibold">Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    id="custom-color"
                    value={customColor}
                    onChange={(e) => setCustomColor(e.target.value)}
                    className="w-8 h-8 rounded border-2 border-[#0f1533] bg-transparent cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCustomModal(false)}
                  className="ml-btn"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="ml-primary inline-flex items-center gap-1.5" style={{ width: "auto", padding: "6px 16px" }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {draggingItem && (
        <div
          className="ml-chip fixed z-50 pointer-events-none transform -translate-x-1/2 -translate-y-1/2"
          style={{
            background: 'var(--sun)',
            padding: '4px 12px',
            left: draggingItem.x,
            top: draggingItem.y,
          }}
        >
          <span className="ml-dot" />
          <span>Add {draggingItem.item.name}</span>
        </div>
      )}
    </div>
  );
};

// Redraw only when this panel's data changes (not on every play-clock tick).
export const Palette = memoIgnoringCallbacks(PaletteInner);
