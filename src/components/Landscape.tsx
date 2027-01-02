import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AudioLines, ChevronLeft, ChevronRight, CloudRain, Heart, Pause, Play, SlidersHorizontal, TrainFront, Trees, Waves, Wind, Clock, CloudLightning, Flame, Fan, Droplets, Bell, type LucideIcon } from 'lucide-react';
import { useListMotion } from '../hooks/useListMotion';
import { Atmosphere } from './Atmosphere';
import type { Artwork, Scene, SceneArt } from '../lib/scenes';
import { SCENES, portraitMedia } from '../lib/scenes';
import type { Preset } from '../types';

type OnPlay = (preset: Preset) => void;

export function SceneCard({ scene, artwork = scene, onPlay, current, playing, onFavorite, saved, detailed }: {
  detailed?: boolean;
  artwork?: Artwork;
  onFavorite?: (id: string) => void; saved?: boolean;
  scene: Scene; onPlay: OnPlay; current: boolean; playing: boolean;
}) {
  const pause = current && playing;
  const Glyph = pause ? Pause : Play;
  return (
    <div role="listitem" className="scene-item">
      <button type="button" className={`scene-card${current ? ' current' : ''}`}
        onClick={() => onPlay(scene.preset)}
        aria-label={`${pause ? 'Pause' : 'Play'} scene ${scene.preset.name}`}>
        <img alt="" draggable={false} className="scene-cover" src={detailed ? artwork.cover : artwork.thumbnail} />
        {current && <span className="scene-status">{playing ? <AudioLines size={15} /> : <Pause size={14} />}{playing ? 'Playing' : 'Paused'}</span>}
        <span className="scene-info">
          <span className="scene-name">{scene.preset.name}</span>
          {detailed && <span className="scene-description">{scene.mood}</span>}
        </span>
        <span className="scene-action"><Glyph size={15} fill="currentColor" /></span>
      </button>
      {onFavorite && (
        <button type="button" className="card-heart" aria-pressed={saved}
          aria-label={saved ? `Remove ${scene.preset.name} from favourites` : `Favourite ${scene.preset.name}`}
          onClick={() => onFavorite(scene.preset.id)}>
          <Heart size={18} fill={saved ? 'currentColor' : 'none'} />
        </button>
      )}
    </div>
  );
}

const [lake, ...others] = SCENES;
// Keep the opening scene near the end when another is playing.
const gallery = [...others.slice(0, -1), lake, others[others.length - 1]];

const collections = {
  All: [],
  Rain: ['rain', 'thunder'],
  Water: ['ocean', 'stream', 'underwater'],
  Wind: ['wind', 'forest'],
  Cozy: ['fire', 'train', 'clock', 'chimes', 'fan'],
};
type Collection = keyof typeof collections;

export function SceneGallery({ currentId, featuredId, playing, onPlay, favorites, onFavorite, sceneArt }: {
  sceneArt: SceneArt;
  featuredId?: string;
  favorites: Scene[]; onFavorite: (id: string) => void;
  currentId: string | null; playing: boolean; onPlay: OnPlay;
}) {
  const [expanded, setExpanded] = useState(false);
  const [category, setCategory] = useState<Collection>('All');
  // Liked scenes have their own row. View all also offers the current
  // banner scene when it has not already been saved.
  const scenes = gallery.filter(scene => !favorites.includes(scene))
    .filter(scene => expanded
      ? category === 'All' || collections[category].some(id => scene.preset.state[id]?.enabled)
      : scene.id !== featuredId);
  const strip = useRef<HTMLDivElement>(null);
  useListMotion(strip, expanded ? category : 'shelf');
  useLayoutEffect(() => {
    if (!expanded) strip.current?.scrollTo({ left: 0, behavior: scrollBehavior() });
  }, [expanded, featuredId]);
  const toggleGallery = () => {
    setCategory('All');
    setExpanded(!expanded);
    if (!matchMedia('(max-width: 760px)').matches) return;
    requestAnimationFrame(() => {
      const shelf = strip.current?.closest('section');
      if (!expanded) shelf?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
      else shelf?.closest('.app')?.scrollTo({ top: 0, behavior: scrollBehavior() });
    });
  };
  if (!scenes.length && (!expanded || category === 'All')) return null;
  return (
    <section className="section shelves" aria-labelledby="scene-heading">
      <div className="section-head">
        <h2 id="scene-heading" tabIndex={-1} className="section-title">Explore scenes</h2>
        <div className="browse-actions">
          <button type="button" aria-expanded={expanded} aria-controls="scenes" className="scene-expand"
            onClick={toggleGallery}>{expanded ? 'Show less' : 'View all'}<ChevronRight size={15} aria-hidden="true" /></button>
          {!expanded && <RowControls strip={strip} count={scenes.length} label="scenes" />}
        </div>
      </div>
      {expanded && (
        <div className="scene-categories" role="group" aria-label="Filter scenes">
          {(Object.keys(collections) as Collection[]).map(name => (
            <button key={name} type="button" aria-controls="scenes" aria-pressed={category === name}
              onClick={() => setCategory(name)}>{name}</button>
          ))}
        </div>
      )}
      {!scenes.length && <p role="status">All scenes in this category are in Saved.</p>}
      <div className={`scene-row${expanded ? ' expanded' : ''}`} ref={strip} id="scenes" role="list">
        {scenes.map((scene) => <SceneCard detailed={expanded} key={scene.preset.id} scene={scene} artwork={sceneArt[scene.id]} onPlay={onPlay}
          current={currentId === scene.preset.id} playing={playing} saved={false} onFavorite={onFavorite} />)}
      </div>
    </section>
  );
}

export function RowControls({ strip, count, label }: {
  strip: React.RefObject<HTMLDivElement | null>; count: number; label: string;
}) {
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const measure = () => setOverflow(el.scrollWidth > el.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [strip, count]);
  const advance = (step: number) => {
    const el = strip.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
    const limit = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    const next = step < 0 && pos < 1 ? limit : step > 0 && pos >= limit - 1 ? 0 : pos + el.clientWidth * step;
    el.scrollTo({ left: rtl * next, behavior: scrollBehavior() });
  };
  if (!overflow) return null;
  return <>
    <button type="button" className="scene-prev round" onClick={() => advance(-1)} aria-label={`Previous ${label}`}><ChevronLeft /></button>
    <button type="button" className="scene-next round" onClick={() => advance(1)} aria-label={`Next ${label}`}><ChevronRight /></button>
  </>;
}

export function scrollBehavior() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
}

// Keep the old painting and its own gradient until the new one has decoded.
// One extra layer preserves a crossfade interrupted by a second quick swipe.
function Backdrop({ scene, active }: { scene: Artwork; active: boolean }) {
  const [layers, setLayers] = useState([{ scene, id: 0 }]);
  const shown = layers[layers.length - 1];
  useEffect(() => {
    if (scene.cover === shown.scene.cover) return;
    let live = true;
    const img = new Image();
    img.src = matchMedia(portraitMedia).matches ? scene.portrait : scene.cover;
    void img.decode().then(() => {
      if (!live) return;
      const next = { scene, id: shown.id + 1 };
      if (scrollBehavior() === 'instant') setLayers([next]);
      else setLayers(previous => [...previous.slice(-2), next]);
    }).catch(() => { /* Keep the last painting if the download fails. */ });
    return () => { live = false; };
  }, [scene, shown]);
  return (
    <div className="scene-paint" aria-hidden="true">
      {layers.map(layer => (
        <div key={layer.id} className="backdrop" data-landscape={layer.scene === lake ? 'aurora' : undefined}
          onAnimationEnd={event => {
            if (layer === shown && event.target === event.currentTarget) {
              setLayers(current => current[current.length - 1] === shown ? [shown] : current);
            }
          }}>
          <picture>
            <source media={portraitMedia} srcSet={layer.scene.portrait} />
            <img alt="" src={layer.scene.cover} data-art={layer === shown ? layer.scene.id : undefined} />
          </picture>
          {layer === shown && <Atmosphere sceneId={shown.scene.id} active={active} />}
        </div>
      ))}
    </div>
  );
}

const features: Record<string, LucideIcon[]> = {
  'builtin-starfall': [AudioLines, Bell, Wind],
  'builtin-snowfall': [Waves, Flame, Trees],
  'builtin-moonlit-lake': [Waves, Trees, Wind],
  'builtin-night-train': [TrainFront, CloudRain],
  'builtin-desert-moon': [Wind, AudioLines],
  'builtin-hidden-falls': [Waves, Trees],
  'builtin-fan-rain': [Fan, CloudRain],
  'builtin-fireside': [Flame, Wind],
  'builtin-ocean-night': [Waves, Wind],
  'builtin-deep-rest': [AudioLines, Wind],
  'builtin-windy-forest': [Trees, Wind],
  'builtin-curled-up': [CloudRain, Clock],
  'builtin-evening-porch': [Bell, Wind],
  'builtin-distant-storm': [CloudLightning, CloudRain, Wind],
  'builtin-underwater': [Droplets],
  'builtin-rainfall': [CloudRain],
};
const previews = SCENES.filter(scene => ['builtin-moonlit-lake', 'builtin-night-train',
  'builtin-desert-moon', 'builtin-hidden-falls', 'builtin-starfall', 'builtin-snowfall'].includes(scene.preset.id));

export function Feature({ animate, stepScene, player, scene, onPreview, customTitle, summary, playing, loaded, saved, dim, onPlay, onFavorite, onMix }: {
  stepScene?: (step: number) => void;
  animate: boolean; player: ReactNode; scene: Artwork; onPreview: (scene: Scene) => void; customTitle?: string; summary: string; playing: boolean; loaded: boolean;
  saved: boolean; dim: number; onPlay: () => void; onFavorite: () => void; onMix: () => void;
}) {
  const Glyph = playing ? Pause : Play;
  const title = customTitle || scene.name;
  const sceneId = scene.sceneId ?? scene.id;
  const previewIndex = previews.findIndex(item => item.id === sceneId);
  const icons = !customTitle && features[sceneId];
  const banner = useRef<HTMLElement>(null);
  const last = useRef(scene);
  const direction = useRef(0);
  const touch = useRef<{ x: number; y: number; width: number; id: number; motion: boolean } | null>(null);

  // Move the existing text nodes, preserving the live region, controls and focus.
  useLayoutEffect(() => {
    const from = last.current;
    last.current = scene;
    const step = direction.current || Math.sign(SCENES.findIndex(item => item.id === sceneId)
      - SCENES.findIndex(item => item.id === (from.sceneId ?? from.id)));
    direction.current = 0;
    const root = banner.current!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    if (from.cover === scene.cover || reduced.matches || !root.animate) return;
    const side = getComputedStyle(root).direction === 'rtl' ? -step : step;
    root.style.setProperty('--enter-side', String(side));
    const motions = Array.from(root.querySelectorAll('#feature-title, .feature-mood'), (node, index) =>
      node.animate([
        { opacity: .12, transform: `translateX(${side * 12}px)` },
        { opacity: 1, transform: 'translateX(0)' },
      ], { duration: 310, delay: index * 30, fill: 'backwards', easing: 'cubic-bezier(.2,.72,.24,1)' }));
    const cancel = () => motions.forEach(motion => motion.cancel());
    reduced.addEventListener('change', cancel);
    return () => {
      cancel();
      reduced.removeEventListener('change', cancel);
    };
  }, [scene, sceneId]);

  function advance(step: number) {
    direction.current = Math.sign(step);
    if (loaded) stepScene?.(step);
    else onPreview(previews[(previewIndex + step + previews.length) % previews.length]);
  }

  function release() {
    touch.current = null;
    const root = banner.current!;
    root.removeAttribute('data-sliding');
    root.style.removeProperty('--pull');
    root.style.removeProperty('--bleed');
  }

  return (
    <section ref={banner} className="feature" aria-labelledby="feature-title"
      onTouchStart={event => {
        const finger = event.touches[0];
        if ((loaded && !stepScene) || event.touches.length !== 1 || (event.target as Element).closest('button, input, label')) {
          release();
          return;
        }
        touch.current = { x: finger.clientX, y: finger.clientY, id: finger.identifier,
          width: event.currentTarget.clientWidth, motion: scrollBehavior() !== 'instant' };
      }}
      onTouchMove={event => {
        const start = touch.current;
        if (!start) return;
        const finger = event.touches[0];
        if (event.touches.length !== 1 || finger.identifier !== start.id) return release();
        const dx = finger.clientX - start.x;
        const dy = finger.clientY - start.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
        if (Math.abs(dx) < 1.3 * Math.abs(dy)) return release();
        if (!start.motion) return;
        // Saturate the displacement, leaving the transport and page still.
        const pull = 15 * Math.tanh(dx / 95);
        const root = event.currentTarget;
        root.setAttribute('data-sliding', '');
        root.style.setProperty('--pull', pull + 'px');
        root.style.setProperty('--bleed', String(1 + Math.abs(pull) / start.width));
      }}
      onTouchCancel={release}
      onTouchEnd={event => {
        const start = touch.current;
        release();
        const finger = event.changedTouches[0];
        if (!start || finger.identifier !== start.id) return;
        const dx = finger.clientX - start.x;
        if (Math.abs(dx) < Math.max(48, 1.6 * Math.abs(finger.clientY - start.y))) return;
        const step = Math.sign(dx) * (getComputedStyle(event.currentTarget).direction === 'rtl' ? 1 : -1);
        advance(step);
      }}>
      <div className="panorama" style={{ opacity: 1 - dim * .62 }}><Backdrop scene={scene} active={animate} /></div>
      <div className="feature-caption">
        <p className={`eyebrow${loaded ? ' loaded' : ''}${playing ? ' sounding' : ''}`}>
          <span className="wave" aria-hidden="true">{[5,11,17,9,21,14,7,13,5].map((n,i) =>
            <i key={i} style={{ height:n, animationDelay: -i * 0.38 + 's' }} />)}</span>
          {loaded ? (playing ? 'Now playing' : 'Paused') : 'Featured scene'}
        </p>
        <h2 id="feature-title" tabIndex={-1} aria-live={loaded ? undefined : "polite"} aria-atomic="true" className={title.length > 16 ? 'long-name' : ''}>
          {title}
        </h2>
        <p className="feature-mood">
          {icons ? summary.split(' · ').map((text, i) => {
            const Icon = icons[i] ?? AudioLines;
            return <span key={text}><Icon size={19} aria-hidden="true" />{text}</span>;
          }) : summary}
        </p>
        <div className="feature-controls">
          {loaded && stepScene && (
            <button className="scene-skip previous" type="button" aria-label="Previous soundscape"
              onClick={() => advance(-1)}><ChevronLeft size={21} /></button>
          )}
          {player || <>
            <button className="feature-play" type="button" onClick={onPlay}>
              <Glyph size={19} fill="currentColor" aria-hidden="true" />
              <span>{playing ? 'Pause' : loaded ? 'Resume' : 'Play scene'}</span>
            </button>
            <button className="round feature-mix" type="button" aria-label="Adjust mix" title="Adjust mix" onClick={onMix}>
              <SlidersHorizontal size={21} />
            </button>
            <button className="round feature-like" type="button" aria-pressed={customTitle ? undefined : saved}
              title={customTitle ? 'Save this mix' : saved ? 'Remove from favourites' : 'Favourite scene'}
              aria-label={customTitle ? 'Save current mix' : saved ? 'Remove from favourites' : 'Favourite scene'} onClick={onFavorite}>
              <Heart size={22} fill={saved ? 'currentColor' : 'none'} />
            </button>
          </>}
          {loaded && stepScene && (
            <button className="scene-skip next" type="button" aria-label="Next soundscape"
              onClick={() => advance(1)}><ChevronRight size={21} /></button>
          )}
        </div>
        {!loaded && <div className="scene-picker" role="group" aria-label="Featured scenes">
          {previews.map((item, index) => (
            <button type="button" key={item.preset.id} aria-pressed={sceneId === item.id}
              aria-label={`Preview ${item.preset.name}`} title={item.preset.name}
              onClick={() => advance(index - previewIndex)}>
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="currentColor">
                <path d="M10 0C11.2 7.6 12.4 8.8 20 10C12.4 11.2 11.2 12.4 10 20C8.8 12.4 7.6 11.2 0 10C7.6 8.8 8.8 7.6 10 0Z" />
              </svg>
            </button>
          ))}
        </div>}
      </div>
    </section>
  );
}
