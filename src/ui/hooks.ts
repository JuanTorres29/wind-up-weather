import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';

/** Width of an element in CSS pixels, zero until it is on the page. */
export function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const watch = new ResizeObserver(([entry]) => setWidth(Math.round(entry!.contentRect.width)));
    watch.observe(element);
    return () => watch.disconnect();
  }, [ref]);
  return width;
}

const STILL = '(prefers-reduced-motion: reduce)';
export const prefersStill = () => window.matchMedia(STILL).matches;

export function useTall(limit: number): boolean {
  const query = `(min-height: ${limit}px)`;
  return useSyncExternalStore((change) => {
    const media = window.matchMedia(query);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, () => window.matchMedia(query).matches);
}

/** Only one thing plays at a time. */
let stopOther: () => void = () => {};
export function takeTurn(stop: () => void) {
  if (stop !== stopOther) stopOther();
  stopOther = stop;
}
