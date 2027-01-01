import { useEffect, useRef } from 'react';

// Coordinates in the paintings, independent of the device and its crop.
// Each region is [left, top, width, height], in percent. In order these
// pick up the lamp, the light in the mist and two successive wave crests.
const coast = {
  main: {
    wide: [[68, 10, 17, 21], [46, 15, 32, 21], [1, 66, 39, 13], [38, 57, 39, 21]],
    phone: [[57, 20, 22, 12], [28, 21, 42, 14], [0, 44, 39, 9], [31, 43, 42, 10]],
  },
  alternate: {
    wide: [[73, 15, 12, 15], [58, 17, 24, 12], [18, 60, 41, 13], [55, 65, 34, 20]],
    phone: [[57, 14, 22, 14], [22, 16, 46, 13], [0, 42, 40, 10], [31, 41, 45, 11]],
  },
};

export function CoastLight({ alternate }: { alternate: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = host.current!;
    const image = root.closest('.backdrop, .drift-sky')?.querySelector('picture img');
    if (!(image instanceof HTMLImageElement)) return;

    // Match object-fit: cover on the decoded picture. Only recompute when
    // the source or viewport changes. CSS fades the brushwork in place.
    function align(img: HTMLImageElement) {
      const { naturalWidth: w, naturalHeight: h, clientWidth, clientHeight } = img;
      if (!w || !h || !clientWidth || !clientHeight || !root.clientWidth) return;
      const [x, y] = getComputedStyle(img).objectPosition.split(' ').map(parseFloat);
      const scale = Math.max(clientWidth / w, clientHeight / h);
      const width = w * scale, height = h * scale;
      const paint = alternate ? coast.alternate : coast.main;
      const regions = w > h ? paint.wide : paint.phone;
      regions.forEach(([left, top, span, depth], i) => {
        const light = root.children[i] as HTMLElement;
        const dx = left * width / 100, dy = top * height / 100;
        Object.assign(light.style, {
          left: ((clientWidth - width) * x / 100 + dx) + 'px',
          top: ((clientHeight - height) * y / 100 + dy) + 'px',
          width: (span * width / 100) + 'px',
          height: (depth * height / 100) + 'px',
          backgroundImage: 'url("' + img.currentSrc + '")',
          backgroundSize: width + 'px ' + height + 'px',
          backgroundPosition: -dx + 'px ' + -dy + 'px',
        });
      });
    }

    const update = () => align(image);
    const observer = new ResizeObserver(update);
    observer.observe(root);
    image.addEventListener('load', update);
    return () => {
      observer.disconnect();
      image.removeEventListener('load', update);
    };
  }, [alternate]);

  return (
    <div className="coast-light" ref={host}>
      <span className="beacon" /><span className="haze" />
      <span className="swell" /><span className="surf" />
    </div>
  );
}
