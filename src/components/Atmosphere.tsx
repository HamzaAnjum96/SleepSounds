import { memo, useEffect, useRef, type CSSProperties } from 'react';
import { PaintedLight } from './PaintedLight';
import { lighting, type Lighting } from './lightMaps';
import './Atmosphere.css';

const counts = { stars: 12, mist: 10, snow: 24, rain: 28 };

// Rain on indoor window panes stays in the painting.
const weather: Partial<Record<string, keyof typeof counts>> = {
  'builtin-moonlit-lake': 'stars',
  'builtin-desert-moon': 'stars',
  'builtin-deep-rest': 'stars',
  'builtin-starfall': 'stars',
  'builtin-windy-forest': 'mist',
  'builtin-evening-porch': 'mist',
  'builtin-snowfall': 'snow',
  'builtin-rainfall': 'rain',
  'builtin-distant-storm': 'rain',
  'cover-windmill': 'stars',
  'cover-greenhouse': 'mist',
  'cover-viaduct': 'mist',
  'alt-northern-lights': 'stars',
  'alt-starfall': 'stars',
  'alt-snowfall': 'snow',
  'alt-rainfall': 'rain',
};

// Stagger depth and position independently. The arrangement is fixed across
// timer ticks and scene changes, with nearer particles appearing larger.
const particles = Array.from({ length: Math.max(...Object.values(counts)) }, (_, i) => ({
  left: `${(17 + i * 61.8) % 100}%`,
  '--y': `${(37 + i * 42.2) % 100}%`,
  '--phase': -((i * 37 + 13) % 100) / 100,
  '--depth': ((i * 71 + 27) % 100) / 100,
  '--veer': `${(i * 29) % 53 - 26}px`,
} as CSSProperties));

function Weather({ sceneId, effect, light }: {
  sceneId: string; effect?: keyof typeof counts; light?: Lighting;
}) {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = layer.current!;
    let inView = false;
    const sync = () => node.toggleAttribute('data-visible', inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    observer.observe(node);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return (
    <div ref={layer} className="atmosphere" data-effect={effect ?? 'light'} data-scene={sceneId} aria-hidden="true">
      {light && <PaintedLight map={light} />}
      {effect && (
        <div className="particles">
          {particles.slice(0, counts[effect]).map((style, i) => <i key={i} style={style} />)}
        </div>
      )}
    </div>
  );
}

export const Atmosphere = memo(function Atmosphere({ sceneId, active }: { sceneId: string; active: boolean }) {
  const effect = weather[sceneId];
  const light = lighting[sceneId];
  return active && (effect || light)
    ? <Weather key={sceneId} sceneId={sceneId} effect={effect} light={light} />
    : null;
});
