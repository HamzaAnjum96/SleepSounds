/**
 * The persistent player bar. Appears at the bottom of the shell whenever a
 * mix is active: play/pause with the sleep-timer ring, what's playing, the
 * countdown at a glance, and the way into the now-playing sheet.
 */

import { forwardRef, memo } from 'react';
import { AudioLines, BookmarkPlus, Heart, Pause, Play, SlidersHorizontal, Volume2 } from 'lucide-react';
import { sliderFill } from '../lib/sliderFill';

// The timer ring is drawn just outside the 44px play disc: a 52px box (the
// button plus the 4px inset in .mp-ring), stroked at r=24 so it clears the
// disc's edge without touching it.
const RING_BOX = 52;
const RING_R = 24;
const RING_C = 2 * Math.PI * RING_R;

interface MiniPlayerProps {
  title: string;
  cover: string;
  saved: boolean;
  onFavorite?: () => void;
  volume: number;
  onVolume: (v: number) => void;
  subtitle: string;
  isPlaying: boolean;
  /** Remaining fraction of the sleep timer, or null when no timer is set. */
  timerFrac: number | null;
  onTogglePlay: () => void;
  onOpen: () => void;
  /** Save the current mix — the discoverable entry point, so saving doesn't
   *  hide one layer deep in the sheet. */
  onSave: () => void;
}

const MiniPlayer = forwardRef<HTMLDivElement, MiniPlayerProps>(function MiniPlayer({
  title, cover, volume, onVolume, saved, onFavorite,
  subtitle,
  isPlaying,
  timerFrac,
  onTogglePlay,
  onOpen,
  onSave,
}, ref) {
  return (
    <div className={onFavorite ? 'mini-player' : 'mini-player personal'} ref={ref}>
      <div className="mp-play-wrap">
        <button
          type="button"
          className={`mp-play${isPlaying ? ' playing' : ''}`}
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause size={18} fill="currentColor"/> : <Play size={18} fill="currentColor"/>}
        </button>
        {timerFrac !== null && (
          <svg className="mp-ring" viewBox={`0 0 ${RING_BOX} ${RING_BOX}`} aria-hidden="true">
            <circle
              cx={RING_BOX / 2} cy={RING_BOX / 2} r={RING_R}
              fill="none"
              stroke="var(--warm)"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray={RING_C}
              strokeDashoffset={RING_C * (1 - timerFrac)}
            />
          </svg>
        )}
      </div>

      <button
        type="button"
        className="mp-body feature-mix"
        onClick={onOpen}
        aria-label="Open now playing"
      >
        <img src={cover} alt="" />
        <SlidersHorizontal size={20} className="mp-sliders" />
        <span className="mp-title">{title}</span>
        <span className="mp-subtitle">{subtitle}</span>
      </button>

      <label className="mp-volume"><Volume2 size={19} /><input className="drift-slider" type="range" aria-label="Playback volume"
        min={0} max={1} step={0.01} value={volume} style={sliderFill(volume)} onChange={e => onVolume(e.target.valueAsNumber)} /></label>
      <span className="mp-info">
        <AudioLines size={16} aria-hidden="true" />
        {timerFrac !== null ? subtitle : isPlaying ? 'Now playing' : 'Paused'}
      </span>
      <button
        type="button"
        className="mp-save"
        onClick={onSave}
        aria-label="Save this mix"
      >
        <BookmarkPlus size={20} /><span>Save mix</span>
      </button>

      {onFavorite && (
        <button className="feature-like" type="button" aria-pressed={saved}
          aria-label={saved ? 'Remove from saved' : 'Save scene'} onClick={onFavorite}>
          <Heart size={20} fill={saved ? 'currentColor' : 'none'} />
        </button>
      )}
      <button className="mp-expand" type="button" onClick={onOpen} aria-label="Edit playing mix"><SlidersHorizontal size={20} /></button>
    </div>
  );
});

// [v0.0.35 perf] memo so the player bar skips re-render when App re-renders for
// something it doesn't show — a volume drag, a library toggle. All props are
// primitives or (from App) constant-identity handlers, so the shallow compare is
// exactly right; a timer tick still updates it (subtitle / ring change).
export default memo(MiniPlayer);
