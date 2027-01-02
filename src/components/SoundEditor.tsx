import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SOUND_EDITOR_MODELS, type SoundVariant } from './soundEditorDefs';
import { AudioLines, ChevronDown, Play, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { SOUND_GLYPHS } from './SoundCard';
import { VariantMark, variantToken } from '../lib/variantIcons';
import { sliderFill } from '../lib/sliderFill';
import { formatPercent } from '../lib/format';

interface SoundEditorProps {
  soundId: string;
  /** Whether the sound is in the mix (audible), so shaping can be heard. */
  active?: boolean;
  /** Add the sound to the mix from inside the editor. */
  onPlay?: () => void;
  onClose?: () => void;
  initialValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
}

/** Every parameter reads as a percentage of its own range, so a slider at
 *  half-way always says 50% regardless of the underlying engine units. */
function asPercent(value: number, min: number, max: number): string {
  const span = max - min;
  const pct = span > 0 ? ((value - min) / span) * 100 : 0;
  return formatPercent(Math.min(100, Math.max(0, pct)) / 100);
}

export default function SoundEditor({
  soundId,
  active = false,
  onPlay,
  onClose,
  initialValues,
  onValuesChange,
}: SoundEditorProps) {
  const soundType = SOUND_EDITOR_MODELS[soundId];
  const [editingBlend, setEditingBlend] = useState(false);
  useEffect(() => setEditingBlend(false), [soundId]);
  const defaults = useMemo(
    () => Object.fromEntries(
      (soundType?.groups ?? []).flatMap(g => g.params).map(p => [p.key, p.def]),
    ),
    [soundType],
  );

  const [values, setValues] = useState<Record<string, number>>(initialValues ?? defaults);
  useEffect(() => { setValues(initialValues ?? defaults); }, [defaults, initialValues, soundId]);

  // Sliders (level 3) start hidden; most users stay on the variant chips.
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { setExpanded(false); }, [soundId]);

  // The parent is told outside the state updater: React may run an updater
  // twice, and each call here re-tunes a live sound.
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const applyValues = useCallback((next: Record<string, number>) => {
    valuesRef.current = next;
    setValues(next);
    onValuesChange?.(next);
  }, [onValuesChange]);

  const handleChange = useCallback((key: string, value: number) => {
    if (key === 'canopy') setEditingBlend(true);
    applyValues({ ...valuesRef.current, [key]: value });
  }, [applyValues]);

  const variants = soundType?.variants;
  /** Full slider values for a variant: its overrides on top of the defaults. */
  const resolve = useCallback(
    (v: SoundVariant) => ({ ...defaults, ...v.values }),
    [defaults],
  );
  // Which variant the current values match (a pure read; editing a slider
  // simply stops matching and the selection reads as "custom").
  const selected = useMemo(() => {
    if (!variants) return null;
    return variants.find((v) => {
      const r = resolve(v);
      return Object.keys(r).every((k) => Math.abs((values[k] ?? defaults[k]) - r[k]) < 1e-4);
    }) ?? null;
  }, [variants, values, resolve, defaults]);

  // The editor is inserted after the entire row. Keyboard users should be
  // able to reach it without first tabbing through all the adjacent cards.
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    trigger.current = document.querySelector(`[data-sound-id="${CSS.escape(soundId)}"] .card-editor-icon`);
    if (trigger.current?.matches(':focus-visible')) panel.current?.focus();
  }, [soundId]);

  // The inline panel can open below the player's dock on a phone.
  // Reveal the new controls with minimal movement, keeping focus on the
  // tapped button. The app's scroll padding already accounts for the dock.
  useEffect(() => {
    if (!matchMedia('(max-width: 760px)').matches) return;
    const target = expanded ? panel.current?.querySelector('.sb-row') : panel.current;
    target?.scrollIntoView({
      block: 'nearest',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }, [soundId, expanded]);

  const close = useCallback(() => {
    onClose?.();
    trigger.current?.focus();
  }, [onClose]);

  useEffect(() => {
    const root = panel.current;
    if (!root || !onClose) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    };
    root.addEventListener('keydown', escape);
    return () => root.removeEventListener('keydown', escape);
  }, [close, onClose]);

  if (!soundType) return null;
  const title = soundType.label.toLowerCase();
  const Glyph = SOUND_GLYPHS[soundId] ?? AudioLines;
  // Only label groups when the controls cover several aspects of a sound.
  // The fabric preset has its own controls. Older mixes can have both
  // surfaces, in which case both sets of controls remain available.
  const canopy = values.canopy ?? 0;
  const groups = soundId !== 'rain' ? soundType.groups : soundType.groups.filter(({ label }) => {
    if (label === 'tent') return canopy > 0;
    if (label === 'blend') return editingBlend || (canopy > 0 && canopy < 1);
    return canopy < 1;
  });
  const showGroupLabels = groups.length > 1;
  // Chip-only sounds never reveal sliders or the fine-tune disclosure.
  const variantsOnly = soundType.variantsOnly ?? false;
  const showSliders = !variantsOnly && (!variants || expanded);

  return (
    <div
      id={`sound-editor-${soundId}`}
      className="sb-panel"
      role="group"
      aria-label={`${soundType.label} editor`}
      tabIndex={-1}
      ref={panel}
    >
      <div className="sb-head">
        <Glyph className="sb-icon" size={27} strokeWidth={1.45} aria-hidden="true" />
        <h3 className="sb-title">{soundType.label}</h3>
        {!active && onPlay && (
          <button
            type="button"
            className="sb-play-btn"
            onClick={event => {
              // Play disappears once this layer joins the mix. Continue at
              // the selected preset, or at Fine-tune for a custom sound.
              if (event.currentTarget.matches(':focus-visible')) {
                const next = panel.current?.querySelector<HTMLElement>('.sb-variant.active, .sb-finetune');
                (next ?? panel.current)?.focus();
              }
              onPlay();
            }}
            aria-label={`Play ${title} to hear your changes`}
          >
            <Play size={15} strokeWidth={1.7} fill="currentColor" aria-hidden="true" />
            <span>Play</span>
          </button>
        )}
        <button
          type="button"
          className="sb-icon-btn"
          onClick={() => applyValues(defaults)}
          aria-label={`Reset ${title} to its defaults`}
          title="Reset to defaults"
        >
          <RotateCcw size={18} strokeWidth={1.7} aria-hidden="true" />
        </button>
        {onClose && (
          <button
            type="button"
            className="sb-icon-btn"
            onClick={close}
            aria-label={`Close ${title} editor`}
            title="Close editor"
          >
            <X size={20} strokeWidth={1.7} aria-hidden="true" />
          </button>
        )}
      </div>

      {variants && (
        <div className="sb-variants" role="group" aria-label={`${title} presets`}>
          {variants.map((v, i) => (
            <button
              key={v.name}
              type="button"
              className={`sb-variant${selected?.name === v.name ? ' active' : ''}`}
              aria-pressed={selected?.name === v.name}
              onClick={() => { setEditingBlend(false); applyValues(resolve(v)); }}
            >
              <VariantMark token={variantToken(v.icon, i, variants.length)} />
              <span className="sb-variant-label">{v.name}</span>
            </button>
          ))}
        </div>
      )}

      {variants && !variantsOnly && (
        <button
          type="button"
          className={`sb-finetune${expanded ? ' open' : ''}`}
          aria-expanded={expanded}
          onClick={() => setExpanded((e) => !e)}
        >
          <SlidersHorizontal size={16} strokeWidth={1.7} aria-hidden="true" />
          <span>Fine-tune</span>
          {!selected && <span className="sb-custom">Custom</span>}
          <ChevronDown className="sb-finetune-caret" size={17} strokeWidth={1.7} aria-hidden="true" />
        </button>
      )}

      {showSliders && groups.map(group => (
        <div key={group.label} className="sb-group" role="group" aria-label={group.label}>
          {showGroupLabels && <div className="sb-group-label" aria-hidden="true">{group.label}</div>}
          <div className="sb-rows">
            {group.params.map(p => (
              <div key={p.key} className="sb-row">
                <div className="sb-row-header" aria-hidden="true">
                  <span className="sb-param-label">{p.label}</span>
                  <span className="sb-param-val">{asPercent(values[p.key] ?? p.def, p.min, p.max)}</span>
                </div>
                <input
                  type="range"
                  className="drift-slider"
                  min={p.min}
                  max={p.max}
                  step={p.step}
                  value={values[p.key] ?? p.def}
                  style={sliderFill(values[p.key] ?? p.def, p.min, p.max)}
                  aria-label={p.label}
                  aria-valuetext={asPercent(values[p.key] ?? p.def, p.min, p.max)}
                  onChange={e => handleChange(p.key, Number(e.target.value))}
                />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
