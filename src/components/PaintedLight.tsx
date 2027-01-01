import { useEffect, useRef } from 'react';
import type { Lighting } from './lightMaps';

// Each patch reuses its own section of the original image. Only its opacity
// animates. No per-frame drawing, image warping or additional art downloads.
export function PaintedLight({ map }: { map: Lighting }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = host.current!;
    const image = root.closest('.backdrop, .drift-sky')?.querySelector('picture img');
    if (!(image instanceof HTMLImageElement)) return;

    function align(img: HTMLImageElement) {
      const { naturalWidth: w, naturalHeight: h, clientWidth, clientHeight } = img;
      if (!w || !h || !clientWidth || !clientHeight || !root.clientWidth) return;
      const [x, y] = getComputedStyle(img).objectPosition.split(' ').map(parseFloat);
      const scale = Math.max(clientWidth / w, clientHeight / h);
      const width = w * scale, height = h * scale;
      const originX = img.offsetLeft + (clientWidth - width) * x / 100;
      const originY = img.offsetTop + (clientHeight - height) * y / 100;
      const portrait = w <= h;
      const crop = portrait ? (w === h ? map.bedsideLeft : map.cropLeft) : undefined;
      const regions = portrait && map.phone ? map.phone : map.wide;
      const originalWidth = crop === undefined ? w : 1536;

      regions.forEach(([, [left, top, span, depth]], i) => {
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
      {map.wide.map(([name, , delay = 0], i) => (
        <span key={i} className={name} style={{ animationDelay: delay + 's' }} />
      ))}
    </div>
  );
}
