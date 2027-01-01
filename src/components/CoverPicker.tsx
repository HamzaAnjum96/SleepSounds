import { useId, useRef } from 'react';
import { Check } from 'lucide-react';
import { ALTERNATE_ART, MIX_COVERS, SCENES, type Artwork } from '../lib/scenes';
import './CoverPicker.css';

interface CoverPickerProps {
  value: Artwork;
  onSelect: (cover: Artwork) => void;
}

function coverLabel(cover: Artwork) {
  return cover.sceneId ? `${cover.name} (alternate)` : cover.name;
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
    const firstAlternate = MIX_COVERS.length + SCENES.length;
    // The alternate row has a fifth painting. Move to the nearest edge above it.
    const target = {
      ArrowLeft: index + (rtl ? 1 : -1),
      ArrowRight: index + (rtl ? -1 : 1),
      ArrowUp: Math.min(index - 4, firstAlternate - 1),
      ArrowDown: index < firstAlternate ? index + 4 : -1,
      Home: 0,
      End: buttons.length - 1,
    }[e.key];
    if (target === undefined) return;
    e.preventDefault();
    const next = buttons[target];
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
      <p className="cover-label">Alternate paintings</p>
      <div className="mix-covers alternate">{ALTERNATE_ART.map(option)}</div>
    </div>
  );
}
