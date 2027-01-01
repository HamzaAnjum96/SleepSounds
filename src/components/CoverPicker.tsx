import { useId, useRef } from 'react';
import { Check } from 'lucide-react';
import { ALTERNATE_ART, MIX_COVERS, SCENES, SOUND_ART, type Artwork } from '../lib/scenes';
import './CoverPicker.css';

interface CoverPickerProps {
  value: Artwork;
  onSelect: (cover: Artwork) => void;
}

function coverLabel(cover: Artwork) {
  if (cover.id.startsWith('cover-sound-')) return `${cover.name} (sound)`;
  return cover.sceneId ? `${cover.name} (alternate)` : cover.name;
}

// The grids have both four- and five-column rows. Keep the same column
// across groups, clamping to the last painting when the next row is shorter.
function adjacentRow(buttons: HTMLButtonElement[], current: HTMLButtonElement, step: number) {
  const rows: HTMLButtonElement[][] = [];
  for (const button of buttons) {
    const row = rows[rows.length - 1];
    if (row?.[0].offsetTop === button.offsetTop) row.push(button);
    else rows.push([button]);
  }
  const index = rows.findIndex(row => row.includes(current));
  const next = rows[index + step];
  return next?.[Math.min(rows[index].indexOf(current), next.length - 1)];
}

export default function CoverPicker({ value, onSelect }: CoverPickerProps) {
  const picker = useRef<HTMLDivElement>(null);
  const hint = useId();

  // Keep a single tab stop even when the chooser needs to scroll.
  function navigate(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (!picker.current || e.altKey || e.ctrlKey || e.metaKey) return;
    const buttons = Array.from(picker.current.querySelectorAll('button'));
    const index = buttons.indexOf(e.currentTarget);
    const rtl = getComputedStyle(picker.current).direction === 'rtl';
    let next: HTMLButtonElement | undefined;
    switch (e.key) {
      case 'ArrowLeft': next = buttons[index + (rtl ? 1 : -1)]; break;
      case 'ArrowRight': next = buttons[index + (rtl ? -1 : 1)]; break;
      case 'ArrowUp': next = adjacentRow(buttons, e.currentTarget, -1); break;
      case 'ArrowDown': next = adjacentRow(buttons, e.currentTarget, 1); break;
      case 'Home': next = buttons[0]; break;
      case 'End': next = buttons[buttons.length - 1]; break;
      default: return;
    }
    e.preventDefault();
    next?.focus();
    next?.click();
  }

  function option(cover: Artwork) {
    const selected = value.id === cover.id;
    const label = coverLabel(cover);
    return (
      <button key={cover.id} type="button" aria-label={label} title={label}
        aria-pressed={selected} tabIndex={selected ? 0 : -1} onKeyDown={navigate} onClick={() => onSelect(cover)}>
        <img className="scene-cover" src={cover.thumbnail} draggable={false} alt="" />
        <span className="cover-fallback">{cover.name}</span>
        {selected && <Check size={18} aria-hidden="true" />}
      </button>
    );
  }

  return (
    <div ref={picker} className="cover-picker" role="group" aria-label="Cover artwork" aria-describedby={hint}>
      <span id={hint} className="sr-only">Use the arrow keys to choose a cover. Home and End jump to the first and last paintings.</span>
      <p className="cover-label">Cover art <span aria-live="polite">{coverLabel(value)}</span></p>
      <div className="mix-covers exclusive" role="group" aria-label="Mix covers">{MIX_COVERS.map(option)}</div>
      <p className="cover-label">From scenes</p>
      <div className="mix-covers">{SCENES.map(option)}</div>
      <p className="cover-label">From sounds</p>
      <div className="mix-covers sounds" role="group" aria-label="Sound covers">{SOUND_ART.map(option)}</div>
      <p className="cover-label">Alternate paintings</p>
      <div className="mix-covers alternate">{ALTERNATE_ART.map(option)}</div>
    </div>
  );
}
