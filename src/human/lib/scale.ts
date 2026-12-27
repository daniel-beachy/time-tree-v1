import { NOW, START } from './time';
import type { Year } from './types';

/** The constant scale of the long scroll: one screen of height is this many years. */
export const SCREEN_YEARS = 10000;
export const SCREENS = (NOW - START) / SCREEN_YEARS;

/** The date under the reader's eye: coarse enough to read while scrolling, never finer than the scale can show. */
export function fmtRuler(y: Year): string {
  if (y >= NOW - 25) return 'today';
  const step = y < -10000 ? 1000 : y < 0 ? 100 : 50;
  const r = y < -10000 ? 2000 - Math.round((2000 - y) / step) * step : Math.round(y / step) * step;
  if (r < -10000) return `${(2000 - r).toLocaleString('en-US')} years ago`;
  if (r < 0) return `${(-r).toLocaleString('en-US')} BCE`;
  return r === 0 ? '1 CE' : r < 1500 ? `${r} CE` : String(r);
}

export interface LabelBox { y: number; h: number }
/**
 * Gives each label a side of the line (0 or 1), or null where it would touch one that came before it.
 * Labels come in order of importance and never move: a label off its own date would break the scale.
 */
export function placeLabels(boxes: LabelBox[], sides: 1 | 2, gap = 6): (0 | 1 | null)[] {
  const taken: [number, number][][] = [[], []];
  let next: 0 | 1 = 0;
  return boxes.map(({ y, h }) => {
    const a = y - h / 2 - gap / 2, b = y + h / 2 + gap / 2;
    const free = (s: number) => taken[s].every(([c, d]) => b <= c || a >= d);
    const order: (0 | 1)[] = sides === 1 ? [0] : [next, next ? 0 : 1];
    const side = order.find(free);
    if (side == null) return null;
    taken[side].push([a, b]);
    next = side ? 0 : 1;
    return side;
  });
}
