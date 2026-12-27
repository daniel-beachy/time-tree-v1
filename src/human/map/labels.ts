// Places the map's labels so that none touch. Labels are asked for in order of importance; each takes the first of its spots
// that is free, gets smaller if it must, and is left out if nothing fits.

/** [x0, y0, x1, y1] in screen pixels. */
export type Box = [number, number, number, number];
/** The middle of a label for one of its possible places, given the label's width and height. */
export type Spots = (w: number, h: number) => [number, number][];
export interface Ask { text: string; sizes: number[]; color: string; alpha: number; italic?: boolean; spots: Spots }
export interface Placed extends Ask { size: number; x: number; y: number }

const GAP_X = 5, GAP_Y = 2;
const hit = (a: Box, b: Box, gx = 0, gy = 0) => a[0] < b[2] + gx && b[0] < a[2] + gx && a[1] < b[3] + gy && b[1] < a[3] + gy;
/** The same name in another spelling counts as the same: Cusco and Cuzco, Chang'an and Changan. */
const same = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '').replace(/z/g, 's');

export class LabelSheet {
  readonly placed: Placed[] = [];
  private boxes: Box[] = [];
  private names = new Set<string>();
  private w: number; private h: number;
  private measure: (text: string, size: number, italic: boolean) => number;
  private blocked: Box[]; private avoid: Box[];

  /** `blocked` is never covered (highlighted places, panels over the map); `avoid` only when there is no other way (dots, routes). */
  constructor(w: number, h: number, measure: (text: string, size: number, italic: boolean) => number, blocked: Box[], avoid: Box[]) {
    this.w = w; this.h = h; this.measure = measure; this.blocked = blocked; this.avoid = avoid;
  }

  /** True if the label found a place. */
  place(a: Ask): boolean {
    const name = same(a.text);
    if (this.names.has(name) || a.alpha <= 0.05) return false;
    for (const size of a.sizes) {
      const tw = this.measure(a.text, size, !!a.italic), th = size * 1.1;
      const free = a.spots(tw, th).map(([x, y]) => ({ x, y, box: [x - tw / 2, y - th / 2, x + tw / 2, y + th / 2] as Box }))
        .filter(({ box: b }) => b[0] >= 3 && b[1] >= 3 && b[2] <= this.w - 3 && b[3] <= this.h - 3
          && !this.boxes.some((o) => hit(b, o, GAP_X, GAP_Y)) && !this.blocked.some((o) => hit(b, o)));
      const best = free.find(({ box }) => !this.avoid.some((o) => hit(box, o))) ?? free[0];
      if (!best) continue;
      this.boxes.push(best.box); this.names.add(name);
      this.placed.push({ ...a, size, x: best.x, y: best.y });
      return true;
    }
    return false;
  }
}

/** Around a dot of radius `r`: above, below, beside, then the corners. */
export const around = ([x, y]: [number, number], r: number): Spots => (w, h) => {
  const dy = r + h / 2 + 1, dx = r + w / 2 + 3;
  return [[x, y - dy], [x, y + dy], [x + dx, y], [x - dx, y], [x + dx * 0.85, y - dy], [x - dx * 0.85, y - dy], [x + dx * 0.85, y + dy], [x - dx * 0.85, y + dy], [x, y - dy - h], [x, y + dy + h]];
};

/** On the point itself, then nudged off it a little at a time. */
export const near = ([x, y]: [number, number]): Spots => (w, h) => {
  const out: [number, number][] = [[x, y]];
  for (const f of [0.7, 1.2, 1.8]) out.push([x, y - h * f], [x, y + h * f], [x + w * 0.35 * f, y], [x - w * 0.35 * f, y]);
  for (const f of [1.2, 1.9]) out.push([x + w * 0.45, y - h * f], [x - w * 0.45, y - h * f], [x + w * 0.45, y + h * f], [x - w * 0.45, y + h * f]);
  return out;
};

/** A state's shape as horizontal slices, for finding where a name fits inside it. In map units, so it is made once per projection. */
export interface Slices { parts: { box: Box; step: number; rows: [number, number][][] }[] }
const ROWS = 28;

/** `rings` are the outlines as drawn. The largest parts of the state are sliced; `home`, if given, puts the part around it first. */
export function slice(rings: [number, number][][], home?: [number, number] | null): Slices {
  const sized = rings.map((ring) => {
    let area = 0; const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
    ring.forEach(([x, y], i) => { const [px, py] = ring[(i || ring.length) - 1]; area += px * y - x * py; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); });
    return { ring, area: Math.abs(area / 2), box: b };
  }).filter((r) => r.area > 0).sort((a, b) => b.area - a.area);
  const gap = (b: Box) => (home ? Math.hypot(Math.max(b[0] - home[0], 0, home[0] - b[2]), Math.max(b[1] - home[1], 0, home[1] - b[3])) : 0);
  const main = sized.slice(0, 6).filter((r) => r.area > sized[0].area * 0.05);
  if (home) main.sort((a, b) => gap(a.box) - gap(b.box));
  return {
    parts: main.slice(0, home ? 1 : 4).map(({ ring, box }) => {
      const step = (box[3] - box[1]) / ROWS;
      const rows = Array.from({ length: ROWS }, (_, r) => {
        const y = box[1] + (r + 0.5) * step, xs: number[] = [];
        ring.forEach(([x1, y1], i) => { const [x0, y0] = ring[(i || ring.length) - 1]; if ((y0 > y) !== (y1 > y)) xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0)); });
        xs.sort((a, b) => a - b);
        const spans: [number, number][] = [];
        for (let i = 0; i + 1 < xs.length; i += 2) spans.push([xs[i], xs[i + 1]]);
        return spans;
      });
      return { box, step, rows };
    }),
  };
}

/**
 * Inside a state where the whole name fits on it, roomiest first and only where it can be seen; with `beside`, also just
 * outside it. `at` turns map units into screen pixels.
 */
export const inside = (s: Slices, at: { k: number; x: number; y: number; w: number; h: number }, beside: boolean): Spots => (tw, th) => {
  const out: [number, number][] = [];
  for (const { box, step, rows } of s.parts) {
    const found: { x: number; y: number; score: number }[] = [];
    const reach = Math.floor(th / 2 / (step * at.k) + 0.5), midY = ((box[1] + box[3]) / 2) * at.k + at.y;
    rows.forEach((spans, r) => {
      const y = (box[1] + (r + 0.5) * step) * at.k + at.y;
      if (y < th || y > at.h - th) return;
      for (const [a, b] of spans) {
        let x0 = a * at.k + at.x, x1 = b * at.k + at.x;
        // The rows the letters reach into must be inside too.
        for (let i = Math.max(0, r - reach); i <= Math.min(ROWS - 1, r + reach); i++) {
          if (i === r) continue;
          const over = rows[i].map(([c, d]) => [Math.max(x0, c * at.k + at.x), Math.min(x1, d * at.k + at.x)]).sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0];
          if (!over || over[1] <= over[0]) { x1 = x0; break; }
          x0 = over[0]; x1 = over[1];
        }
        if (r - reach < 0 || r + reach > ROWS - 1) x1 = Math.min(x1, x0 + (step * at.k >= th ? x1 - x0 : 0));
        x0 = Math.max(x0, 4); x1 = Math.min(x1, at.w - 4);
        const room = x1 - x0 - tw - 4;
        if (room < 0) continue;
        const off = Math.abs(y - midY) * 0.6;
        found.push({ x: (x0 + x1) / 2, y, score: Math.min(room, tw) - off });
        if (room > tw * 0.4) for (const f of [0.2, 0.8]) found.push({ x: x0 + tw / 2 + 2 + room * f, y, score: Math.min(room, tw) - off - tw * 0.5 });
      }
    });
    found.sort((a, b) => b.score - a.score);
    for (const f of found.slice(0, 40)) out.push([f.x, f.y]);
  }
  if (beside && s.parts.length) {
    const [a, b, c, d] = s.parts[0].box, x0 = a * at.k + at.x, y0 = b * at.k + at.y, x1 = c * at.k + at.x, y1 = d * at.k + at.y;
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    // On the shape's own middle if it is small, then around it.
    out.push([x, y0 - th * 0.7], [x, y1 + th * 0.7], [x1 + tw / 2 + 4, y], [x0 - tw / 2 - 4, y], [x1 + tw * 0.3, y0 - th * 0.7], [x0 - tw * 0.3, y0 - th * 0.7], [x1 + tw * 0.3, y1 + th * 0.7], [x0 - tw * 0.3, y1 + th * 0.7]);
    for (const f of [1.8, 2.9]) out.push([x, y0 - th * f], [x, y1 + th * f]);
  }
  return out;
};
