import { memo, useCallback, useEffect, useId, useRef, useState } from 'react';
import type { Sound, SoundState } from '../types';
import { AudioLines, Bookmark, Layers, MoonStar, Plus, Square, Timer, Volume2, X } from 'lucide-react';
import { SOUND_GLYPHS } from './SoundCard';
import { features } from '../config/features';
import { sliderFill } from '../lib/sliderFill';
import { haptic } from '../lib/haptics';
import { formatCountdown } from '../lib/time';
import { formatPercent } from '../lib/format';
import TimerSky from './TimerSky';
import './SleepTimer.css';

// [v0.0.35 perf] One layer's row, memoized so dragging a single layer's slider
// (or master, or the timer ticking) only repaints the row whose own volume /
// mute / solo actually changed — not every active layer. Props are the sound
// (stable), primitives, and constant-identity handlers threaded from App, so the
// default shallow compare is exactly right.
const LayerRow = memo(function LayerRow({
  sound, volume, muted, soloed, onSoundVolume, onRemoveSound, onToggleMute, onToggleSolo,
}: {
  sound: Sound;
  volume: number;
  muted: boolean;
  soloed: boolean;
  onSoundVolume: (id: string, v: number) => void;
  onRemoveSound: (id: string) => void;
  onToggleMute: (id: string) => void;
  onToggleSolo: (id: string) => void;
}) {
  const Icon = SOUND_GLYPHS[sound.id] ?? AudioLines;
  return (
    <div className="layer-row" data-cat={sound.category}>
      <span className="layer-icon" aria-hidden="true"><Icon size={21} /></span>
      <div className="layer-main">
        <div className="layer-head">
          <span className="layer-name">{sound.name}</span>
          <span className="layer-pct">{formatPercent(volume)}</span>
        </div>
        <input
          type="range"
          className="drift-slider"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          style={sliderFill(volume)}
          aria-label={`${sound.name} volume`}
          aria-valuetext={formatPercent(volume)}
          onChange={(e) => onSoundVolume(sound.id, Number(e.target.value))}
        />
      </div>
      {features.layerMuteSolo && (
        <div className="layer-toggles">
          <button
            type="button"
            className={`layer-toggle${muted ? ' on' : ''}`}
            aria-pressed={muted}
            onClick={() => onToggleMute(sound.id)}
            aria-label={`${muted ? 'Unmute' : 'Mute'} ${sound.name}`}
          >M</button>
          <button
            type="button"
            className={`layer-toggle${soloed ? ' on' : ''}`}
            aria-pressed={soloed}
            onClick={() => onToggleSolo(sound.id)}
            aria-label={`${soloed ? 'Unsolo' : 'Solo'} ${sound.name}`}
          >S</button>
        </div>
      )}
      <button
        type="button"
        className="layer-remove"
        onClick={() => onRemoveSound(sound.id)}
        aria-label={`Remove ${sound.name}`}
      ><X size={17} aria-hidden="true" /></button>
    </div>
  );
});

/**
 * The mix's control body: every active layer on its own slider, master volume,
 * the sleep timer, and the doorways to drift mode and saving. Shared by the
 * mobile and desktop player. The host owns the header and dismissal, and this
 * component owns the controls and local save-name state.
 */

// `spoken` is the screen-reader label — the terse visible chip ("15m") reads as
// letters otherwise, and its sibling +30m / +1h / off buttons already carry full
// spoken labels, so the presets should match. [v0.0.23 a11y]
export const TIMER_PRESETS = [
  { label: '15m', secs: 15 * 60,  spoken: '15 minutes' },
  { label: '30m', secs: 30 * 60,  spoken: '30 minutes' },
  { label: '1h',  secs: 60 * 60,  spoken: '1 hour' },
  { label: '2h',  secs: 120 * 60, spoken: '2 hours' },
  { label: '4h',  secs: 240 * 60, spoken: '4 hours' },
  { label: '8h',  secs: 480 * 60, spoken: '8 hours' },
];

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
function endsAround(secondsLeft: number, start = Date.now()) {
  return clock.format(start + secondsLeft * 1000);
}

// Before a timer is set the app has no ticking countdown to update the
// projected end times. Refresh those at the minute boundary only.
function usePreviewTime(enabled: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!enabled) return;
    let tick: number;
    const sync = () => {
      window.clearTimeout(tick);
      if (document.hidden) return;
      setNow(Date.now());
      tick = window.setTimeout(sync, 60_000 - Date.now() % 60_000);
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearTimeout(tick);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [enabled]);
  return now;
}

interface MixControlsProps {
  activeSounds: Sound[];
  soundState: Record<string, SoundState>;
  isPlaying: boolean;
  onSoundVolume: (id: string, v: number) => void;
  onRemoveSound: (id: string) => void;
  masterVolume: number;
  onMasterVolume: (v: number) => void;
  secondsLeft: number | null;
  timerTotal: number | null;
  onTimerSelect: (secs: number) => void;
  onTimerExtend: (secs: number) => void;
  onTimerClear: () => void;
  onClearMix: () => void;
  onDrift: () => void;
  onSave: (name: string) => void;
  onAddSound: () => void;
  /** Open straight into the save-name field. */
  startSaving?: boolean;
  mutedIds: string[];
  soloIds: string[];
  onToggleMute: (id: string) => void;
  onToggleSolo: (id: string) => void;
  sleepSafe: boolean;
  onSleepSafe: (on: boolean) => void;
}

type TimerControlsProps = Pick<MixControlsProps,
  'secondsLeft' | 'timerTotal' | 'isPlaying' | 'onTimerSelect' | 'onTimerExtend' | 'onTimerClear'
> & { standalone?: boolean; hasPlayer?: boolean };

export function TimerControls({
  secondsLeft, timerTotal, isPlaying, onTimerSelect, onTimerExtend, onTimerClear,
  standalone = false, hasPlayer = true,
}: TimerControlsProps) {
  const [minutes, setMinutes] = useState<string | null>(null);
  const customRef = useRef<HTMLButtonElement>(null);
  const noteId = useId();
  const editing = minutes !== null;
  const Heading = standalone ? 'h2' : 'h3';
  const duration = Number(minutes);
  const valid = editing && /^\d{1,3}$/.test(minutes) && duration >= 1 && duration <= 480;
  const invalid = editing && minutes !== '' && !valid;
  const custom = timerTotal !== null && timerTotal <= 480 * 60 && !TIMER_PRESETS.some(t => t.secs === timerTotal);
  const note = timerTotal === 60 ? 'Fades out gently over one minute.' : 'Fades out gently over the last 90 seconds.';
  const previewTime = usePreviewTime(standalone && isPlaying);
  const hint = invalid ? 'Enter a whole number from 1 to 480.'
    : valid && standalone && isPlaying ? `Playback would end at ${endsAround(duration * 60, previewTime)}.`
    : 'Choose from 1 to 480 minutes.';
  const status = secondsLeft !== null && (
    <div className="sheet-value warm" role="timer">
      <span>{formatCountdown(secondsLeft)}</span>
      <div>{isPlaying ? `ends around ${endsAround(secondsLeft)}` : hasPlayer ? 'paused' : 'Starts with playback'}</div>
    </div>
  );

  // A new countdown can sit just below the pinned footer. Reveal it on
  // selection, without moving the layers on open or every time it ticks.
  const timerRef = useRef<HTMLDivElement>(null);
  const previousTotal = useRef(timerTotal);
  useEffect(() => {
    if (!standalone && timerTotal !== null && previousTotal.current !== timerTotal) {
      timerRef.current?.scrollIntoView({ block: 'nearest' });
    }
    previousTotal.current = timerTotal;
  }, [standalone, timerTotal]);

  function closeEditor() {
    setMinutes(null);
    customRef.current?.focus();
  }

  function handleEscape(e: React.KeyboardEvent) {
    if (editing && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // Dismiss the editor before the now-playing sheet.
      closeEditor();
    }
  }

  return (
    <div ref={timerRef} className={`sheet-timer${standalone ? ' standalone' : ''}`}>
      {standalone && !editing && (
        <div className="timer-face">
          <TimerSky progress={secondsLeft !== null && timerTotal ? 1 - secondsLeft / timerTotal : null} />
          <h2>Sleep timer</h2>
          {status || (!isPlaying && <p>Starts with playback</p>)}
        </div>
      )}
      <div className="sheet-row-head">
        {standalone && !editing
          ? <h3 className="sheet-label">Duration</h3>
          : <Heading className="sheet-label"><Timer size={18} aria-hidden="true" />Sleep timer</Heading>}
        <button
          ref={customRef}
          type="button"
          className={`timer-btn timer-custom${custom && !editing ? ' active' : ''}`}
          aria-expanded={editing}
          onClick={() => editing ? closeEditor() : setMinutes('')}
          onKeyDown={handleEscape}
        >
          {editing ? 'Cancel' : 'Custom'}
          <span className="sr-only">{editing ? ' custom sleep timer' : ' sleep timer'}</span>
          {custom && !editing && <span> · {timerTotal / 60}m</span>}
        </button>
      </div>

      {editing ? (
        <form
          className="timer-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            // Setting a duration explicitly should always start it afresh.
            onTimerSelect(duration * 60);
            closeEditor();
          }}
        >
          <label>
            <input
              className="preset-input"
              aria-label="Sleep timer minutes"
              aria-invalid={invalid}
              aria-describedby={noteId}
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="done"
              placeholder="1–480"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              onKeyDown={handleEscape}
              // The user opened the field from the custom button.
              // eslint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
            />
            minutes
          </label>
          <button type="submit" className="preset-save-btn" onKeyDown={handleEscape} disabled={!valid}>Set timer</button>
        </form>
      ) : (
        <div className="timer-chips">
          {TIMER_PRESETS.map((t) => {
            const active = timerTotal === t.secs && secondsLeft !== null;
            const end = standalone && isPlaying && !active ? endsAround(t.secs, previewTime) : null;
            return (
              <button
                key={t.label}
                type="button"
                className={`timer-btn${active ? ' active' : ''}`}
                aria-pressed={active}
                aria-label={`Sleep timer, ${t.spoken}`}
                aria-describedby={end ? `${noteId}-end-${t.secs}` : undefined}
                onClick={() => active ? onTimerClear() : onTimerSelect(t.secs)}
              >
                {standalone ? t.label.replace('m', ' min').replace('h', ' hr') : t.label}
                {end && <span id={`${noteId}-end-${t.secs}`}><span className="sr-only">Ends around </span>{end}</span>}
                {active && standalone && isPlaying && <span>Active</span>}
              </button>
            );
          })}
        </div>
      )}

      {secondsLeft !== null && (
        <div className="timer-status">
          {(!standalone || editing) && status}
          {!editing && (
            <div className="timer-options">
              <button
                type="button"
                className="timer-btn timer-extend"
                onClick={() => onTimerExtend(30 * 60)}
                aria-label="Add 30 minutes to the sleep timer"
              >+30m</button>
              <button
                type="button"
                className="timer-btn timer-extend"
                onClick={() => onTimerExtend(60 * 60)}
                aria-label="Add an hour to the sleep timer"
              >+1h</button>
              <button
                type="button"
                className="timer-btn timer-off"
                onClick={onTimerClear}
                aria-label="Turn the sleep timer off"
              >Off</button>
            </div>
          )}
        </div>
      )}

      <p className="sheet-note" id={noteId} aria-live="polite">{editing ? hint : note}</p>
    </div>
  );
}

export default function MixControls({
  activeSounds,
  soundState,
  isPlaying,
  onSoundVolume,
  onRemoveSound,
  masterVolume,
  onMasterVolume,
  secondsLeft,
  timerTotal,
  onTimerSelect,
  onTimerExtend,
  onTimerClear,
  onClearMix,
  onDrift,
  onSave, onAddSound,
  startSaving = false,
  mutedIds,
  soloIds,
  onToggleMute,
  onToggleSolo,
  sleepSafe,
  onSleepSafe,
}: MixControlsProps) {
  const [saving, setSaving] = useState(startSaving);
  const [name, setName] = useState('');

  // The host re-mounts/keys this when its open/save intent changes, but also
  // sync if the intent flips while mounted (desktop panel stays mounted).
  useEffect(() => { setSaving(startSaving); }, [startSaving]);

  const handleSave = useCallback(() => {
    if (!name.trim()) return;
    haptic(12);
    onSave(name.trim());
    setName('');
    setSaving(false);
  }, [name, onSave]);

  return (
    <>
      <div className="sheet-scroll">
        <div className="sheet-layers">
          <div className="sheet-row-head">
            <h3 className="sheet-label"><Layers size={18} aria-hidden="true" />Layers</h3>
            <button className="sheet-add" type="button" onClick={onAddSound} aria-label="Add sound">
              <Plus size={16} aria-hidden="true" />Add
            </button>
            {activeSounds.length > 0 && (
              <button
                type="button"
                className="sheet-clear"
                onClick={onClearMix}
                aria-label="Stop the whole mix"
              >
                <Square size={12} fill="currentColor" aria-hidden="true" />Stop mix
              </button>
            )}
          </div>
          {activeSounds.map((sound) => (
            <LayerRow
              key={sound.id}
              sound={sound}
              volume={soundState[sound.id]?.volume ?? 0.5}
              muted={mutedIds.includes(sound.id)}
              soloed={soloIds.includes(sound.id)}
              onSoundVolume={onSoundVolume}
              onRemoveSound={onRemoveSound}
              onToggleMute={onToggleMute}
              onToggleSolo={onToggleSolo}
            />
          ))}
          {activeSounds.length === 0 && (
            <p className="sheet-empty">Add a sound from the library to start your mix.</p>
          )}
        </div>

        <div className="sheet-master">
          <div className="sheet-row-head">
            <h3 className="sheet-label"><Volume2 size={18} aria-hidden="true" />Master volume</h3>
            <span className="sheet-value">{formatPercent(masterVolume)}</span>
          </div>
          <input
            type="range"
            className="drift-slider"
            min={0}
            max={1}
            step={0.01}
            value={masterVolume}
            style={sliderFill(masterVolume)}
            aria-label="Master volume"
            aria-valuetext={formatPercent(masterVolume)}
            onChange={(e) => onMasterVolume(Number(e.target.value))}
          />
          <button
            type="button"
            className={`sleep-safe${sleepSafe ? ' on' : ''}`}
            aria-pressed={sleepSafe}
            onClick={() => onSleepSafe(!sleepSafe)}
          >
            <span className="sleep-safe-label">
              Sleep-safe
              <span className="sleep-safe-hint">Softens layered sounds</span>
            </span>
            <span className="sleep-safe-dot" aria-hidden="true" />
          </button>
        </div>

        <TimerControls
          secondsLeft={secondsLeft}
          timerTotal={timerTotal}
          isPlaying={isPlaying}
          onTimerSelect={onTimerSelect}
          onTimerExtend={onTimerExtend}
          onTimerClear={onTimerClear}
        />
      </div>
      <div className="sheet-actions">
        {!saving ? (
          <>
            <button type="button" className="sheet-action accent" onClick={onDrift}>
              <MoonStar size={18} aria-hidden="true" />
              Drift mode
            </button>
            <button
              type="button"
              className="sheet-action warm"
              onClick={() => setSaving(true)}
              disabled={activeSounds.length === 0}
            >
              <Bookmark size={18} aria-hidden="true" />
              Save mix
            </button>
          </>
        ) : (
          <div className="preset-save-row">
            <input
              className="preset-input"
              // [v0.0.27 a11y] A placeholder is not a reliable accessible name
              // (it vanishes on input and isn't consistently announced), so the
              // field carries an explicit label for screen readers.
              aria-label="Name this mix"
              placeholder="Name this mix…"
              value={name}
              maxLength={40}
              // [v0.0.28] Mobile-keyboard polish: the action key reads "done"
              // (Enter already saves), and autocorrect/spellcheck stay out of the
              // way so a short mix name — often a proper noun — isn't mangled.
              enterKeyHint="done"
              autoCorrect="off"
              spellCheck={false}
              // Focus is user-initiated: the field only appears after the user
              // taps "save mix" (or the player's save), so auto-focus is expected.
              // eslint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave();
                if (e.key === 'Escape') { e.stopPropagation(); setSaving(false); setName(''); }
              }}
            />
            <button
              type="button"
              className="preset-save-btn"
              disabled={!name.trim()}
              onClick={handleSave}
            >Save</button>
            <button
              type="button"
              className="preset-cancel"
              aria-label="Cancel saving mix"
              onClick={() => { setSaving(false); setName(''); }}
            ><X size={18} aria-hidden="true" /></button>
          </div>
        )}
      </div>
    </>
  );
}
