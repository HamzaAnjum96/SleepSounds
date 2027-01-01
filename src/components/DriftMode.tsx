import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { AudioLines, Clock, Image, Minimize2, Moon, Pause, Play, Square, Sun, SunDim } from 'lucide-react';
import { Atmosphere } from './Atmosphere';
import BrandMark from './BrandMark';
import { formatCountdown } from '../lib/time';
import { portraitMedia } from '../lib/scenes';
import { platform } from '../platform';
import { useFocusTrap } from '../hooks/useFocusTrap';
import './DriftMode.css';

interface DriftModeProps {
  sceneId: string;
  art: string;
  portrait?: string;
  title: string;
  open: boolean;
  onClose: () => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  mixNames: string[];
  secondsLeft: number | null;
  timerTotal: number | null;
}

const QUIET_AFTER_MS = 5000;
const lightLevels = [
  { id: 'scene', label: 'Full artwork', Icon: Sun },
  { id: 'dim', label: 'Dim artwork', Icon: SunDim },
  { id: 'night', label: 'Dark clock', Icon: Moon },
] as const;

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const date = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

// Update just once a minute, on the boundary. Recalculate after a suspended
// tab wakes, since a mobile browser may have throttled the timeout.
const BedsideClock = memo(function BedsideClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let tick: number;
    const sync = () => {
      window.clearTimeout(tick);
      if (document.hidden) return;
      const current = new Date();
      setNow(current);
      tick = window.setTimeout(sync, 60_000 - (current.getTime() % 60_000));
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearTimeout(tick);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return (
    <div className="drift-time">
      <div className="drift-date">{date.format(now)}</div>
      <time className="drift-clock" dateTime={now.toISOString()}>
        {clock.formatToParts(now).map(({ type, value }, index) => type === 'dayPeriod'
          ? <small key={index}>{value}</small>
          : value.trim())}
      </time>
    </div>
  );
});

function DriftMode({
  sceneId, art, portrait, title, open, onClose, isPlaying, onTogglePlay,
  onStop, mixNames, secondsLeft, timerTotal,
}: DriftModeProps) {
  const [level, setLevel] = useState<typeof lightLevels[number]['id']>('scene');
  const [artOnly, setArtOnly] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const quietTimer = useRef<number | undefined>(undefined);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const clockRef = useRef<HTMLButtonElement | null>(null);
  const wakeRef = useRef<HTMLButtonElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(rootRef, open);

  const wake = useCallback(() => {
    setQuiet(false);
    window.clearTimeout(quietTimer.current);
    quietTimer.current = window.setTimeout(() => setQuiet(true), QUIET_AFTER_MS);
  }, []);

  const showControls = useCallback(() => {
    wake();
    if (!artOnly) closeRef.current?.focus({ preventScroll: true });
  }, [wake, artOnly]);

  // Return directly to the clock switch when waking the painting. While
  // the artwork fills the display, the wake button is the only target.
  useEffect(() => {
    if (open && artOnly) {
      const target = quiet ? wakeRef.current : clockRef.current;
      target?.focus({ preventScroll: true });
    }
  }, [artOnly, open, quiet]);

  useEffect(() => {
    if (!open) {
      setArtOnly(false);
      return;
    }
    wake();
    const restore = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    void platform.requestWakeLock();

    return () => {
      window.clearTimeout(quietTimer.current);
      void platform.releaseWakeLock();
      // A sheet that launched this view may already have unmounted.
      const trigger = restore?.isConnected && restore !== document.body ? restore
        : document.querySelector<HTMLElement>('.expand-art');
      trigger?.focus({ preventScroll: true });
    };
  }, [open, wake]);

  useEffect(() => {
    if (!open) return;
    const keyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') return; // Handled by the app, including during load.
      // Intercept the first key before the app's Space shortcut or the Tab
      // trap can activate a hidden control or focus the disappearing overlay.
      if (quiet && ['Enter', ' ', 'Tab'].includes(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        showControls();
        return;
      }
      wake();
    };
    window.addEventListener('keydown', keyDown, true);
    return () => window.removeEventListener('keydown', keyDown, true);
  }, [open, quiet, showControls, wake]);

  if (!open) return null;
  const clockLabel = artOnly ? 'Show clock' : 'Hide clock';
  const ClockIcon = artOnly ? Clock : Image;
  const Transport = isPlaying ? Pause : Play;
  const layers = mixNames.join(' · ');
  const mix = title || layers;
  const progress = secondsLeft != null && timerTotal ? secondsLeft / timerTotal : 0;

  return (
    <div ref={rootRef} className={`drift-mode${quiet ? ' quiet' : ''}`} data-light={level} data-sky={sceneId}
      data-art-only={artOnly || undefined}
      role="dialog" aria-modal="true" aria-label="Drift mode"
      onPointerDown={quiet ? undefined : wake}>
      <div className="drift-sky">
        <picture>
          {portrait && <source srcSet={portrait} media={portraitMedia} />}
          <img alt="" className="drift-art" src={art} />
        </picture>
        <Atmosphere sceneId={sceneId} active={isPlaying && level !== 'night'} />
      </div>
      <div className="drift-top">
        <div className="drift-mark"><BrandMark /><span>Drift mode</span></div>
        <div className="drift-display">
          {level !== 'night' && (
            <button ref={clockRef} type="button" className="drift-clock-switch"
              title={clockLabel} aria-label={clockLabel} onClick={() => {
                if (!artOnly) {
                  window.clearTimeout(quietTimer.current);
                  setQuiet(true);
                }
                setArtOnly(!artOnly);
              }}>
              <ClockIcon size={20} aria-hidden="true" />
            </button>
          )}
          <div className="drift-light" role="group" aria-label="Display brightness">
            {lightLevels.map(({ id, label, Icon }) => (
              <button key={id} type="button" aria-label={label} title={label}
                aria-pressed={level === id} onClick={() => {
                  if (id === 'night') setArtOnly(false);
                  setLevel(id);
                }}>
                <Icon size={20} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="drift-center">
        {!artOnly && <BedsideClock />}
        <div className="drift-meta" hidden={artOnly}>
          <div className="drift-mix" title={layers}>
            {isPlaying ? <AudioLines size={20} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
            <span>{mix}</span>
          </div>
          {secondsLeft !== null && (
            <div className="drift-countdown" role="timer" aria-label="Sleep timer">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                strokeWidth="2.5" aria-hidden="true">
                <circle cx="12" cy="12" r="10" opacity=".25" />
                <circle cx="12" cy="12" r="10" strokeLinecap="round" pathLength="1"
                  strokeDasharray={1} strokeDashoffset={1 - progress} transform="rotate(-90 12 12)" />
              </svg>
              {formatCountdown(secondsLeft)} {isPlaying ? 'left' : 'paused'}
            </div>
          )}
        </div>
        <div className="drift-controls">
          <button ref={closeRef} type="button" className="drift-side drift-back" onClick={onClose}
            aria-label="Back to the mixer" title="Back to the mixer">
            <Minimize2 size={21} aria-hidden="true" />
          </button>
          <button type="button" className={`drift-orb${isPlaying ? ' playing' : ''}`}
            onClick={onTogglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>
            <Transport size={25} fill="currentColor" aria-hidden="true" />
          </button>
          <button type="button" className="drift-side drift-stop" onClick={onStop}
            aria-label="Stop the mix" title="Stop the mix">
            <Square size={16} fill="currentColor" aria-hidden="true" />
          </button>
        </div>
      </div>
      {/* Cover hidden controls with a separate click target. Waking on
          pointerdown would let the following click land on Stop. */}
      {quiet && <button ref={wakeRef} type="button" className="drift-wake" onClick={showControls} aria-label="Show controls" />}
    </div>
  );
}

export default memo(DriftMode);
