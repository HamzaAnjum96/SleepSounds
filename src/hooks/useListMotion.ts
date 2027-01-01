import { useLayoutEffect, useRef, type RefObject } from 'react';

/** Only move items on a deliberate filter or gallery change. The rest of the
 * page, current scroll position and any focused controls stay live. */
export function useListMotion(list: RefObject<HTMLElement | null>, selection: string) {
  const previous = useRef(selection);
  useLayoutEffect(() => {
    if (selection === previous.current) return;
    previous.current = selection;
    const root = list.current;
    if (!root || !root.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const items = Array.from(root.children).filter(item => {
      const box = item.getBoundingClientRect();
      return box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth;
    });
    const animations = items.map((item, i) => item.animate([
      { opacity: .48, translate: '0 9px' },
      { opacity: 1, translate: '0 0' },
    ], {
      duration: 275, delay: Math.min(i, 4) * 18, fill: 'backwards',
      easing: 'cubic-bezier(.2,.74,.22,1)',
    }));
    return () => animations.forEach(a => a.cancel());
  }, [list, selection]);
}
