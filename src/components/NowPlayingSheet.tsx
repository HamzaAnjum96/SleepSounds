import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioLines, ChevronDown, Pause, Play, X } from 'lucide-react';
import type { Sound, SoundState } from '../types';
import type { Artwork } from '../lib/scenes';
import { haptic } from '../lib/haptics';
import { useFocusTrap } from '../hooks/useFocusTrap';
import MixControls from './MixControls';
import './Player.css';

/**
 * A bottom sheet on phones and a centered dialog on wider screens. The
 * header stays within reach while the layers and settings scroll underneath.
 */

interface NowPlayingSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  artwork: Artwork;
  otherPainting?: Artwork;
  onChangeArtwork: () => void;
  activeSounds: Sound[];
  soundState: Record<string, SoundState>;
  isPlaying: boolean;
  onTogglePlay: () => void;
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
  onSave: (name: string, artworkId: string) => void;
  onAddSound: () => void;
  /** Open straight into the save-name field — used when the user taps save on
   *  the mini player rather than opening the sheet to browse. */
  startSaving?: boolean;
  mutedIds: string[];
  soloIds: string[];
  onToggleMute: (id: string) => void;
  onToggleSolo: (id: string) => void;
  sleepSafe: boolean;
  onSleepSafe: (on: boolean) => void;
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  tracking: boolean;
  height: number;
  offset: number;
  lastY: number;
  lastT: number;
  dy: number;
  velocity: number;
}

export default function NowPlayingSheet({
  open,
  onClose,
  title,
  artwork, otherPainting, onChangeArtwork,
  activeSounds,
  soundState,
  isPlaying,
  onTogglePlay,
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
}: NowPlayingSheetProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const closeTimer = useRef<number>();
  const keyboardStop = useRef(false);
  // Undefined follows the opening intent. Null leaves the save editor and
  // returns to the mixer, even on entry directly from the player's Save button.
  const [draft, setDraft] = useState<Artwork | null>();
  const draftCover = draft === undefined ? (startSaving ? artwork : null) : draft;
  const cover = draftCover ?? artwork;

  useFocusTrap(sheetRef, open);

  // Let CSS interpolate from the actual release position. Only a swipe
  // continues offscreen. Button and keyboard exits use a shorter fade.
  const requestClose = useCallback((after?: () => void, swipe = false) => {
    const sheet = sheetRef.current;
    const root = sheet?.parentElement;
    if (!sheet || !root || closeTimer.current !== undefined) return;
    keyboardStop.current = !!after && !!sheet.querySelector(':focus-visible');
    dragRef.current = null;
    const duration = swipe ? 230 : 175;
    const finish = () => {
      if (sheet !== sheetRef.current) return;
      sheet.ontransitionend = null;
      window.clearTimeout(closeTimer.current);
      onClose();
      after?.();
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    root.style.setProperty('--sheet-exit-time', `${duration}ms`);
    root.classList.remove('dragging');
    root.classList.add('closing');
    if (swipe) root.classList.add('dismissed');
    sheet.style.transform = '';
    if (backdropRef.current) backdropRef.current.style.opacity = '';
    // A busy frame can start the transition late. Wait for it to finish,
    // with a fallback for suspended tabs or a cancelled transition.
    sheet.ontransitionend = (event) => {
      if (event.target === sheet && event.propertyName === 'transform') finish();
    };
    closeTimer.current = window.setTimeout(finish, duration + 150);
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      setDraft(undefined);
      return;
    }
    // The save field may already have focus. Starting from Adjust mix
    // replaces that opener with the mini player's equivalent control.
    const sheet = sheetRef.current;
    const restore = startSaving && sheet?.contains(document.activeElement)
      ? document.querySelector<HTMLElement>('.mp-save')
      : document.activeElement === document.body
        ? document.querySelector<HTMLElement>('.mp-body')
        : document.activeElement as HTMLElement | null;
    const initial = startSaving ? sheet?.querySelector<HTMLInputElement>('.preset-save-row input') : closeRef.current;
    initial?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(closeTimer.current);
      closeTimer.current = undefined;
      dragRef.current = null;
      // Removing the last layer also removes the player that opened us.
      // Keep Undo within reach of keyboard users while its toast is visible.
      if (keyboardStop.current) {
        const undo = document.querySelector<HTMLElement>('.toast-action');
        (undo ?? document.getElementById('sounds-title'))?.focus();
      } else {
        restore?.focus({ preventScroll: true });
      }
      keyboardStop.current = false;
    };
  }, [open, startSaving, requestClose]);

  // Capture only the header. Scrolling, sliders and buttons stay native.
  function onGripDown(e: React.PointerEvent<HTMLDivElement>) {
    const sheet = sheetRef.current;
    if (!sheet || !e.isPrimary || e.button !== 0 || closeTimer.current !== undefined ||
      (e.target instanceof Element && e.target.closest('button'))) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId, startX: e.clientX, startY: e.clientY,
      tracking: false, height: 0, offset: 0, lastY: e.clientY, lastT: e.timeStamp, dy: 0, velocity: 0,
    };
  }

  function onGripMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (!sheet || !backdrop || !d || d.pointerId !== e.pointerId) return;
    const dy = e.clientY - d.startY;
    if (!d.tracking) {
      if (Math.abs(dy) < 4) return;
      if (dy < 0 || Math.abs(e.clientX - d.startX) > dy) {
        dragRef.current = null;
        return;
      }
      // Pick up a still-settling sheet without a jump. Read geometry
      // once, then only write transform and opacity while tracking.
      const bounds = sheet.getBoundingClientRect();
      d.tracking = true;
      d.height = bounds.height;
      d.offset = Math.max(0, bounds.top - sheet.offsetTop);
      sheet.parentElement?.classList.add('dragging');
    }
    const elapsed = Math.max(1, e.timeStamp - d.lastT);
    const speed = (e.clientY - d.lastY) / elapsed;
    d.velocity = elapsed > 80 ? speed : .4 * d.velocity + .6 * speed;
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    d.dy = Math.max(0, dy + d.offset);
    sheet.style.transform = `translateY(${d.dy}px)`;
    backdrop.style.opacity = String(Math.max(0, 1 - d.dy / d.height));
  }

  function onGripEnd(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    const sheet = sheetRef.current;
    if (!sheet || !d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    // A fast pull followed by a pause is no longer a flick. Cancellation
    // (e.g. the browser taking over a pinch) always returns to rest.
    const speed = e.timeStamp - d.lastT < 90 ? d.velocity : 0;
    const distance = d.dy - d.offset;
    if (e.type === 'pointerup' && speed > -.4 &&
        (distance > Math.min(100, d.height * .18) || (distance > 28 && speed > .6))) {
      requestClose(undefined, true);
      return;
    }
    sheet.parentElement?.classList.remove('dragging');
    sheet.style.transform = '';
    if (backdropRef.current) backdropRef.current.style.opacity = '';
  }

  const handleClearMix = useCallback(() => {
    haptic(10);
    requestClose(onClearMix);
  }, [onClearMix, requestClose]);

  const handleRemove = useCallback((id: string) => {
    if (activeSounds.length <= 1) requestClose(() => onRemoveSound(id));
    else onRemoveSound(id);
  }, [activeSounds.length, onRemoveSound, requestClose]);

  if (!open) return null;

  return (
    <div className="sheet-root">
      <div ref={backdropRef} className="sheet-backdrop" onClick={() => requestClose()} aria-hidden="true" />
      <div ref={sheetRef} className="sheet" role="dialog" aria-modal="true" aria-label="Now playing">
        <div
          className={`sheet-grip${draftCover ? ' saving' : otherPainting ? ' switchable' : ''}`}
          onPointerDown={onGripDown}
          onPointerMove={onGripMove}
          onPointerUp={onGripEnd}
          onPointerCancel={onGripEnd}
          onLostPointerCapture={onGripEnd}
        >
          <img alt="" draggable={false} src={cover.bedside ?? cover.portrait} className="sheet-art" />
          <div className="sheet-handle" aria-hidden="true" />
          {otherPainting && !draftCover && (
            <button type="button" className="sheet-art-switch" aria-label={`Change artwork for ${title}`}
              title={otherPainting.sceneId ? 'Use alternate painting' : 'Use standard painting'}
              onClick={onChangeArtwork}>
              <img alt="" draggable={false} src={otherPainting.thumbnail} />
              Change artwork
            </button>
          )}
          <div className="sheet-head">
            <div className="sheet-head-text">
              <span className="sheet-eyebrow">
                <AudioLines size={16} aria-hidden="true" />
                {draftCover ? 'Save mix' : isPlaying ? 'Now playing' : 'Paused'}
              </span>
              <h2 className="sheet-title" title={title}>{title}</h2>
            </div>
            <button
              type="button"
              className={`sheet-play${isPlaying ? ' playing' : ''}`}
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying
                ? <Pause size={21} fill="currentColor" aria-hidden="true" />
                : <Play size={21} fill="currentColor" aria-hidden="true" />}
            </button>
            <button
              ref={closeRef}
              type="button"
              className="sheet-close"
              onClick={() => requestClose()}
              aria-label="Close now playing"
            >
              <ChevronDown size={24} aria-hidden="true" />
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        </div>

        <MixControls
          activeSounds={activeSounds}
          soundState={soundState}
          isPlaying={isPlaying}
          onSoundVolume={onSoundVolume}
          onRemoveSound={handleRemove}
          masterVolume={masterVolume}
          onMasterVolume={onMasterVolume}
          secondsLeft={secondsLeft}
          timerTotal={timerTotal}
          onTimerSelect={onTimerSelect}
          onTimerExtend={onTimerExtend}
          onTimerClear={onTimerClear}
          onClearMix={handleClearMix}
          onDrift={onDrift}
          onSave={onSave}
          artwork={cover}
          onPickCover={setDraft}
          onAddSound={onAddSound}
          saving={!!draftCover}
          mutedIds={mutedIds}
          soloIds={soloIds}
          onToggleMute={onToggleMute}
          onToggleSolo={onToggleSolo}
          sleepSafe={sleepSafe}
          onSleepSafe={onSleepSafe}
        />
      </div>
    </div>
  );
}
