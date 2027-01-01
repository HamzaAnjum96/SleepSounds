import { useEffect, useRef, type CSSProperties } from 'react';
import type { Lighting } from './lightMaps';

// Highlights and sky details use one frame of reference. Only the CSS
// animations run between layout changes. The painting itself stays still.
export function PaintedLight({ map }: { map: Lighting }) {
  const host = useRef<HTMLDivElement>(null);
  const points = map.stars ?? map.motes;
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = host.current!;
    const image = root.closest('.backdrop, .drift-sky')?.querySelector('picture img');
    if (!(image instanceof HTMLImageElement)) return;

    function align(img: HTMLImageElement) {
      const { naturalWidth: w, naturalHeight: h, clientWidth, clientHeight } = img;
      const sky = field.current;
      if (!img.complete || !w || !h || !clientWidth || !clientHeight || !root.clientWidth) {
        if (sky) sky.hidden = true;
        return;
      }
      const [x, y] = getComputedStyle(img).objectPosition.split(' ').map(parseFloat);
      const scale = Math.max(clientWidth / w, clientHeight / h);
      const width = w * scale, height = h * scale;
      const originX = img.offsetLeft + (clientWidth - width) * x / 100;
      const originY = img.offsetTop + (clientHeight - height) * y / 100;
      const portrait = w <= h;
      const crop = portrait ? (w === h ? map.bedsideLeft : map.cropLeft) : undefined;
      const regions = portrait && map.phone ? map.phone : map.wide;
      const originalWidth = crop === undefined ? w : 1536;

      // Align the whole canvas once. Off-screen lights stay outside the
      // crop instead of being redistributed over the visible foreground.
      if (sky) {
        Object.assign(sky.style, {
          left: originX - (crop ?? 0) * scale + 'px',
          top: originY + 'px',
          width: originalWidth * scale + 'px',
          height: height + 'px',
          fontSize: scale * 100 + 'px', // Scale the dust's short em-based drift.
        });
        sky.hidden = false;
      }

      regions?.forEach(([, [left, top, span, depth]], i) => {
        const light = root.children[i] as HTMLElement;
        const dx = (left * originalWidth / 100 - (crop ?? 0)) * scale;
        const dy = top * height / 100;
        Object.assign(light.style, {
          left: originX + dx + 'px',
          top: originY + dy + 'px',
          width: span * originalWidth * scale / 100 + 'px',
          height: depth * height / 100 + 'px',
          backgroundImage: 'url("' + img.currentSrc + '")',
          backgroundSize: width + 'px ' + height + 'px',
          backgroundPosition: -dx + 'px ' + -dy + 'px',
        });
      });
    }

    const update = () => align(image);
    const observer = new ResizeObserver(update);
    update();
    observer.observe(root);
    observer.observe(image);
    image.addEventListener('load', update);
    return () => {
      observer.disconnect();
      image.removeEventListener('load', update);
    };
  }, [map]);

  return (
    <div className="painted-light" ref={host}>
      {map.wide?.map(([name, , delay = 0], i) => (
        <span key={i} className={name} style={{ animationDelay: delay + 's' }} />
      ))}
      {points && (
        <div className="painted-points" ref={field} hidden>
          {points.map(([x, y], i) => (
            <i key={i} style={{
              left: x / 1536 * 100 + '%',
              top: y / 1024 * 100 + '%',
              '--phase': -((i * 37 + 13) % 100) / 100,
              '--depth': ((i * 71 + 27) % 100) / 100,
            } as CSSProperties} />
          ))}
          {map.trail && (
            <svg className="meteor" viewBox="0 0 1536 1024" fill="none">
              {/* A short bright head and a longer, fading tail. */}
              <path d={map.trail} pathLength="1" />
              <path d={map.trail} pathLength="1" />
              <path d={map.trail} pathLength="1" />
            </svg>
          )}
        </div>
      )}
    </div>
  );
}
