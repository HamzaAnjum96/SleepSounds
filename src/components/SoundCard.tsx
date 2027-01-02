import { memo, useLayoutEffect, useRef } from 'react';
import type { Sound } from '../types';
import { EDITABLE_SOUND_IDS } from './soundEditorDefs';
import { artworkFor } from '../lib/scenes';
import { sliderFill } from '../lib/sliderFill';
import {
  Activity, AudioLines, CarFront, Clock3, CloudLightning, createLucideIcon, Disc3, Fan,
  GripVertical, Keyboard, Leaf, Orbit, Pause, Pencil, Plane, Plus, ShowerHead, SlidersHorizontal, Sunrise,
  Ship, TrainFront, Trees, Volume2, WashingMachine, Waves, Wind, type LucideIcon,
} from 'lucide-react';
import { formatPercent } from '../lib/format';
import './Library.css';

// The same 24-unit line drawings travel from the library into the editor
// and mixer. Each noise colour has its own silhouette, even in monochrome.
export const SOUND_GLYPHS: Record<string, LucideIcon> = {
  rain: createLucideIcon('Rain', [
    ['path', { d: 'M4.4 15a5 5 0 0 1 1.5-9 6.5 6.5 0 0 1 12 1.5A4.4 4.4 0 0 1 20 16', key: 'cloud' }],
    ['path', { d: 'm9 13-2 4m6-2-3 6m7-8-2 4', key: 'rain' }],
  ]),
  fire: createLucideIcon('Fire', [
    ['path', { d: 'M10 2c.3 6-6 7-6 13a8 8 0 0 0 16 0c0-3-1.2-5.3-3.2-7a7 7 0 0 1-1.4 4C16 7.5 13 4 10 2Z', key: 'flame' }],
    ['path', { d: 'M9 21c-1.5-3.4 2-4.4 2.6-8 1.8 1.6 4.7 4.6 3.4 8', key: 'core' }],
  ]),
  fan: Fan,
  leaves: Leaf,
  dryer: WashingMachine,
  vinyl: Disc3,
  drive: CarFront,
  typing: Keyboard,
  boat: Ship,
  pencil: Pencil,
  birdsong: Sunrise,
  night: createLucideIcon('Night', [
    ['path', { d: 'M13 2a7 7 0 0 0 9 9 8 8 0 1 1-9-9M18 3v4m-2-2h4', key: 'moon' }],
    ['path', { d: 'M2 18q3 0 4 4m-3-8q3 2 3 8m4-4q-2 0-4 4', key: 'grass' }],
  ]),
  thunder: CloudLightning,
  forest: Trees,
  ocean: createLucideIcon('Surf', [
    ['path', { d: 'M2 16c5-.6 6.5-11 14-11 3.6 0 5.5 2.2 6 5-5-2.5-8.5 4-3 5.5', key: 'crest' }],
    ['path', { d: 'M2 20c2.9.2 5.5-1.3 7.7-4.8 1.6-2.6 2.4-4.3 4.3-5.2M10 20c4-3.3 7.4 1.5 12-1.3', key: 'foam' }],
  ]),
  wind: Wind,
  underwater: createLucideIcon('Underwater', [
    ['circle', { cx: '9', cy: '11', r: '3.5', key: 'bubble' }],
    ['circle', { cx: '16', cy: '5', r: '2', key: 'small' }],
    ['path', { d: 'M2 19q2.5-2 5 0t5 0 5 0 5 0M17 13h.01', key: 'water' }],
  ]),
  'white-noise': AudioLines,
  'pink-noise': createLucideIcon('PinkNoise', [
    ['path', { d: 'M2 12q2-12 5 0t5 0 5 0 5 0', key: 'wave' }],
  ]),
  'brown-noise': createLucideIcon('BrownNoise', [
    ['path', { d: 'M2 10q5-6 10 0t10 0M2 16q5-6 10 0t10 0', key: 'waves' }],
  ]),
  train: TrainFront,
  airplane: Plane,
  heartbeat: Activity,
  purr: Orbit,
  chimes: createLucideIcon('WindChimes', [
    ['path', { d: 'm4 7 8-5 8 5H4ZM6 10v5m3-5v9m6-9v7m3-7v4m-6-4v7', key: 'chimes' }],
    ['path', { d: 'm12 17 1.5 2.5-1.5 2.5-1.5-2.5Z', key: 'pendant' }],
  ]),
  clock: Clock3,
  stream: Waves,
  shower: ShowerHead,
  waterfall: createLucideIcon('Waterfall', [
    ['path', { d: 'M2 4h6a4 4 0 0 1 4 4v8M2 8h4a2 2 0 0 1 2 2v5M12 4h10M16 8v6', key: 'falls' }],
    ['path', { d: 'M2 20q2.5-2 5 0t5 0 5 0 5 0M5 17l-2-2m16 2 2-2', key: 'pool' }],
  ]),
  traffic: createLucideIcon('Traffic', [
    ['path', { d: 'M9 3 2 21M15 3l7 18M12 4v2m0 4v3m0 4v4', key: 'road' }],
  ]),
};

// [v0.0.11 perf] Callbacks are id-parameterized so the parent can pass stable
// (ref-backed) handlers, and the component is wrapped in memo() below. Together
// these stop an unrelated re-render — a sleep-timer tick, or a volume drag on a
// *different* card — from re-rendering the entire grid; only the card whose own
// props actually change repaints.
interface SoundCardProps {
  sound: Sound;
  enabled: boolean;
  playing: boolean;
  loading?: boolean;
  volume: number;
  cardIndex?: number;
  cardCount?: number;
  editorOpen?: boolean;
  onToggleEditor?: (id: string) => void;
  onToggle: (id: string) => void;
  onVolumeChange: (id: string, value: number) => void;
  /** [0.1.0] Keyboard reorder: move this card within the visible grid.
   *  Arrow keys step, Home/End jump. The pointer path (hold to drag) lives in
   *  useGridReorder and needs only the data-sound-id attribute below. */
  onMove?: (id: string, dir: -1 | 1 | 'start' | 'end') => void;
}

function SoundCard({
  sound,
  enabled,
  playing,
  loading = false,
  volume,
  cardIndex = 0,
  cardCount = 1,
  editorOpen = false,
  onToggleEditor,
  onToggle,
  onVolumeChange,
  onMove,
}: SoundCardProps) {
  const Glyph = SOUND_GLYPHS[sound.id] ?? AudioLines;
  const canEdit = EDITABLE_SOUND_IDS.includes(sound.id);
  const grip = useRef<HTMLDivElement>(null);

  // React keeps focus on the moved node, even when Home or End takes it
  // several screens away. Reveal the whole card after the grid reflows.
  useLayoutEffect(() => {
    if (grip.current?.matches(':focus-visible')) {
      grip.current.parentElement?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }, [cardIndex]);

  return (
    <div
      className={`sound-card${enabled ? ' active' : ''}${playing ? ' playing' : ''}${canEdit ? ' has-editor' : ''}`}
      data-cat={sound.category}
      data-sound-id={sound.id}
    >
      {/* An adjustable position lets screen readers forward arrow keys
          and expose increment/decrement actions on touch devices. */}
      {onMove && cardCount > 1 && (
        <div
          ref={grip}
          role="spinbutton"
          tabIndex={0}
          className="card-grip"
          aria-label={`Reorder ${sound.name}`}
          aria-valuemin={1}
          aria-valuemax={cardCount}
          aria-valuenow={cardIndex + 1}
          aria-valuetext={`Position ${cardIndex + 1} of ${cardCount}`}
          aria-describedby={`reorder-hint-${sound.id}`}
          onKeyDown={(e) => {
            // Left/right are physical keys but the grid's order is logical, so
            // under RTL the arrow that moves a card back is the right one.
            // Up/down and Home/End never flip.
            const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
            const back = rtl ? 'ArrowRight' : 'ArrowLeft';
            const fwd = rtl ? 'ArrowLeft' : 'ArrowRight';
            const dir =
              e.key === back || e.key === 'ArrowDown' ? -1 :
              e.key === fwd || e.key === 'ArrowUp' ? 1 :
              e.key === 'Home' ? 'start' as const :
              e.key === 'End' ? 'end' as const : null;
            if (dir === null) return;
            e.preventDefault();
            e.stopPropagation();
            onMove(sound.id, dir);
          }}
        >
          <GripVertical size={20} aria-hidden="true" />
          <span id={`reorder-hint-${sound.id}`} hidden>Use arrow keys to move, Home or End to jump.</span>
        </div>
      )}
      <button
        type="button"
        className="sound-card-toggle"
        onClick={() => onToggle(sound.id)}
        aria-pressed={enabled}
        aria-busy={loading}
      >
        <img className="card-landscape" src={artworkFor(undefined, sound.id).thumbnail} alt=""
          loading="lazy" decoding="async" draggable={false} />
        <Glyph className="card-icon" size={30} strokeWidth={1.45} aria-hidden="true" />
        <span className="card-title">
          <span className="card-name">{sound.id === 'waterfall' ? <>Water<wbr />fall</> : sound.name}</span>
          <span className="card-indicator" aria-hidden="true">
            {loading ? (
              <span className="card-loader" />
            ) : playing ? (
              <Volume2 size={17} strokeWidth={1.8} />
            ) : enabled ? (
              <Pause size={15} fill="currentColor" strokeWidth={1.5} />
            ) : (
              <Plus size={17} strokeWidth={1.6} />
            )}
          </span>
        </span>
      </button>

      <div className="card-vol" aria-hidden={!enabled}>
        <input
          type="range"
          disabled={!enabled}
          className="drift-slider"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          style={sliderFill(volume)}
          aria-label={`${sound.name} volume`}
          aria-valuetext={formatPercent(volume)}
          onChange={(e) => onVolumeChange(sound.id, Number(e.target.value))}
        />
        <span aria-hidden="true">{formatPercent(volume)}</span>
      </div>

      {canEdit && (
        <button
          type="button"
          className={`card-editor-icon${editorOpen ? ' active' : ''}`}
          aria-label={`Edit ${sound.name}`}
          // [v0.0.24 a11y] This toggles the inline editor open/closed, so expose
          // the disclosure state — matching the editor's own "fine-tune" toggle,
          // which already carries aria-expanded.
          aria-expanded={editorOpen}
          aria-controls={editorOpen ? `sound-editor-${sound.id}` : undefined}
          title={`Edit ${sound.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleEditor?.(sound.id);
          }}
        >
          <SlidersHorizontal size={16} strokeWidth={1.65} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

// memo: props are all primitives plus the stable `sound` object and stable
// handlers, so the default shallow compare is exactly right here.
export default memo(SoundCard);
