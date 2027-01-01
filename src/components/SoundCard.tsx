import { memo } from 'react';
import type { Sound } from '../types';
import { EDITABLE_SOUND_IDS } from './soundEditorDefs';
import { sliderFill } from '../lib/sliderFill';
import {
  Activity, AudioLines, Clock3, CloudLightning, createLucideIcon, Fan,
  GripVertical, Orbit, Pause, Plane, Plus, ShowerHead, SlidersHorizontal, Sunrise,
  TrainFront, Trees, Waves, Wind, type LucideIcon,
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
};

// Decorative traces, independent of the audio engine. Each trace is a small
// family of curves drawn through the same envelope. A tick has a sharp attack,
// fans have a steady carrier, and surf rolls in much longer, overlapping swells.
const cycle = (turns: number) => Math.sin(2 * Math.PI * turns);
const pulse = (offset: number, width: number) => Math.exp(-((offset / width) ** 2));

const contours: Record<string, (x: number, strand: number) => number> = {
  rain: (x, s) => cycle(9 * x + 0.2 * s) *
    (0.12 + 0.7 * pulse(x - 0.26, 0.046) + 0.9 * pulse(x - 0.53, 0.06) + 0.62 * pulse(x - 0.72, 0.04)),
  fire: (x, s) => 0.23 * cycle(5 * x + s * 0.25) + 0.17 * cycle(11 * x + s * 0.14)
    + 0.66 * pulse(x - 0.24, 0.02) + 0.88 * pulse(x - 0.44, 0.025) + 0.69 * pulse(x - 0.79, 0.015),
  fan: (x, s) => 0.7 * cycle(3.5 * x + 0.24 * s),
  thunder: (x, s) => cycle(x * (9 - 4.5 * x) + 0.21 * s) *
    (0.08 + pulse(x - 0.39, x < 0.39 ? 0.05 : 0.27)),
  forest: (x, s) => 0.54 * cycle(x * 3 + s * 0.14) + 0.22 * cycle(9 * x - 0.2 * s) + 0.11 * cycle(17 * x + s * 0.2),
  ocean: (x, s) => 0.68 * cycle(2.12 * x + s * 0.22) + 0.23 * cycle(4.24 * x + s * 0.17),
  wind: (x, s) => 0.75 * cycle(1.62 * x + 0.19 * s) * cycle(x + 0.08 * s),
  underwater: (x, s) => 0.8 * cycle(x * 1.35 + 0.32 * s) * pulse(x - 0.5, 0.38),
  'white-noise': (x, s) => 0.45 * cycle(22 * x + s * 0.09) + 0.31 * cycle(32.5 * x + s * 0.2) + 0.16 * cycle(6 * x),
  'pink-noise': (x, s) => 0.55 * cycle(8.5 * x + s * 0.16) + 0.3 * cycle(12 * x - s * 0.13),
  'brown-noise': (x, s) => 0.58 * cycle(2.8 * x + s * 0.15) + 0.33 * cycle(5.2 * x + s * 0.2),
  train: (x, s) => cycle(9 * x + s * 0.17) * (0.11 + 0.76 * cycle(1.5 * x) ** 4),
  airplane: (x, s) => 0.76 * cycle(2 * x + 6 * x * x + s * 0.2),
  chimes: (x, s) => 0.9 * cycle(x * 12 + s * 0.13) * cycle(2 * x + s * 0.08),
  clock: (x, s) => 0.9 * cycle(9 * x + s * 0.09) * pulse(x % 0.33 - 0.16, 0.04),
  stream: (x, s) => 0.5 * cycle(5 * x - s * 0.13) + 0.34 * cycle(2 * x + s * 0.23),
  shower: (x, s) => 0.62 * cycle(15 * x + 0.13 * s) * (1 + 0.4 * cycle(4 * x + 0.3 * s)),
  birdsong: (x, s) => cycle(15 * x * x + 0.24 * s) * pulse(x - 0.5, 0.22),
  night: (x, s) => 0.7 * cycle(14 * x + 0.2 * s) * cycle(3 * x),
  heartbeat: (x, s) => cycle(8 * x + 0.07 * s) * (pulse(x - 0.39, 0.06) + 0.66 * pulse(x - 0.58, 0.05)),
  purr: (x, s) => 0.5 * cycle(6 * x + 0.18 * s) + 0.32 * cycle(9 * x + 0.24 * s),
};

// Keep the drawing static while the layer's volume and transport change.
const SoundTrace = memo(function SoundTrace({ id }: { id: string }) {
  const contour = contours[id] ?? contours.wind;
  return (
    <svg className="card-trace" viewBox="0 0 160 40" preserveAspectRatio="none"
      fill="none" stroke="currentColor" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {[-1, -0.6, 0.6, 1, 0].map(s => {
        let d = 'M';
        for (let i = 0; i <= 160; i++) {
          const x = i / 160;
          const a = contour(x, s) * (1 - 0.18 * Math.abs(s));
          const y = 20 - 17 * a * Math.sin(Math.PI * x) + 2.25 * s;
          d += `${i} ${y.toFixed(1)} `;
        }
        return <path key={s} d={d} vectorEffect="non-scaling-stroke"
          strokeWidth={s === 0 ? 1.3 : 0.85} opacity={s === 0 ? 0.96 : 0.42} />;
      })}
    </svg>
  );
});

// [v0.0.11 perf] Callbacks are id-parameterized so the parent can pass stable
// (ref-backed) handlers, and the component is wrapped in memo() below. Together
// these stop an unrelated re-render — a sleep-timer tick, or a volume drag on a
// *different* card — from re-rendering all ~19 cards; only the card whose own
// props actually change repaints.
interface SoundCardProps {
  sound: Sound;
  enabled: boolean;
  playing: boolean;
  loading?: boolean;
  volume: number;
  cardIndex?: number;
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
  editorOpen = false,
  onToggleEditor,
  onToggle,
  onVolumeChange,
  onMove,
}: SoundCardProps) {
  const Glyph = SOUND_GLYPHS[sound.id] ?? AudioLines;
  const canEdit = EDITABLE_SOUND_IDS.includes(sound.id);

  return (
    <div
      className={`sound-card${enabled ? ' active' : ''}${playing ? ' playing' : ''}${canEdit ? ' has-editor' : ''}`}
      data-cat={sound.category}
      data-sound-id={sound.id}
    >
      {/* Keyboard/SR path for reordering: hidden until keyboard-focused, so it
          never competes with touch. Arrows step the card through the grid,
          Home/End jump to the edges; moves are announced by the live region. */}
      {onMove && (
        <button
          type="button"
          className="card-grip"
          aria-label={`Reorder ${sound.name}. Use arrow keys to move, Home or End to jump.`}
          onKeyDown={(e) => {
            // Left/right are physical keys but the grid's order is logical, so
            // under RTL the arrow that moves a card back is the right one.
            // Up/down and Home/End never flip.
            const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
            const back = rtl ? 'ArrowRight' : 'ArrowLeft';
            const fwd = rtl ? 'ArrowLeft' : 'ArrowRight';
            const dir =
              e.key === back || e.key === 'ArrowUp' ? -1 :
              e.key === fwd || e.key === 'ArrowDown' ? 1 :
              e.key === 'Home' ? 'start' as const :
              e.key === 'End' ? 'end' as const : null;
            if (dir === null) return;
            e.preventDefault();
            e.stopPropagation();
            onMove(sound.id, dir);
          }}
        >
          <GripVertical size={20} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        className="sound-card-toggle"
        onClick={() => onToggle(sound.id)}
        aria-pressed={enabled}
        aria-busy={loading}
      >
        <SoundTrace id={sound.id} />
        <Glyph className="card-icon" size={30} strokeWidth={1.45} aria-hidden="true" />
        <span className="card-title">
          <span className="card-name">{sound.name}</span>
          <span className="card-indicator" aria-hidden="true">
            {loading ? (
              <span className="card-loader" />
            ) : playing ? (
              <span className="eq-bars"><span /><span /><span /><span /></span>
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
