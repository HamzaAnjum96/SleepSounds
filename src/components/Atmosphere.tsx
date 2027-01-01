import { memo, useEffect, useRef, type CSSProperties } from 'react';
import './Atmosphere.css';

const counts = { stars: 12, mist: 10, bubbles: 10, snow: 24, sparks: 9, rain: 28, glints: 12 };

const weather: Record<string, keyof typeof counts> = {
  'builtin-moonlit-lake': 'stars',
  'builtin-desert-moon': 'stars',
  'builtin-deep-rest': 'stars',
  'builtin-starfall': 'stars',
  'builtin-hidden-falls': 'mist',
  'builtin-windy-forest': 'mist',
  'builtin-evening-porch': 'mist',
  'builtin-underwater': 'bubbles',
  'builtin-snowfall': 'snow',
  'builtin-night-train': 'snow',
  'builtin-fireside': 'sparks',
  'builtin-rainfall': 'rain',
  'builtin-distant-storm': 'rain',
  'builtin-curled-up': 'rain',
  'builtin-fan-rain': 'rain',
  'builtin-ocean-night': 'glints',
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

function Weather({ sceneId }: { sceneId: string }) {
  const layer = useRef<HTMLDivElement>(null);
  const effect = weather[sceneId];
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
    <div ref={layer} className="atmosphere" data-effect={effect} data-scene={sceneId} aria-hidden="true">
      {particles.slice(0, counts[effect]).map((style, i) => <i key={i} style={style} />)}
    </div>
  );
}

export const Atmosphere = memo(function Atmosphere({ sceneId, active }: { sceneId: string; active: boolean }) {
  return active && weather[sceneId] ? <Weather key={sceneId} sceneId={sceneId} /> : null;
});
