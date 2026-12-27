// Places the map's labels so that none touch. Labels are asked for in order of importance; each takes the first of its spots
// that is free, gets smaller if it must, and is left out if nothing fits.

/** [x0, y0, x1, y1] in screen pixels. */
export type Box = [number, number, number, number];
/** The middle of a label for one of its possible places, given the label's width and height. */
export type Spots = (w: number, h: number) => [number, number][];
/** One way to place a label: how big, where, and the point a thin line should lead to if the name stands apart from its thing. */
export interface Try { size: number; spots: Spots; to?: [number, number] }
export interface Ask { text: string; tries: Try[]; color: string; alpha: number; italic?: boolean; /** May repeat a name already on the map, such as a second ice sheet. */ again?: boolean }
export interface Placed extends Ask { size: number; x: number; y: number; /** The leader line, from the label's edge. */ line?: [number, number, number, number] }
/** The same places at each size, largest first. */
export const at = (sizes: number[], spots: Spots): Try[] => sizes.map((size) => ({ size, spots }));

const GAP_X = 5, GAP_Y = 2;
const hit = (a: Box, b: Box, gx = 0, gy = 0) => a[0] < b[2] + gx && b[0] < a[2] + gx && a[1] < b[3] + gy && b[1] < a[3] + gy;
/** The same name in another spelling counts as the same: Cusco and Cuzco, Chang'an and Changan. */
const same = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').replace(/z/g, 's');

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
    if ((this.names.has(name) && !a.again) || a.alpha <= 0.05) return false;
    for (const { size, spots, to } of a.tries) {
      const tw = this.measure(a.text, size, !!a.italic), th = size * 1.1;
      const free = spots(tw, th).map(([x, y]) => ({ x, y, box: [x - tw / 2, y - th / 2, x + tw / 2, y + th / 2] as Box, line: undefined as Placed['line'], beads: [] as Box[] }))
        .filter((c) => {
          const b = c.box;
          if (b[0] < 3 || b[1] < 3 || b[2] > this.w - 3 || b[3] > this.h - 3 || this.boxes.some((o) => hit(b, o, GAP_X, GAP_Y)) || this.blocked.some((o) => hit(b, o))) return false;
          if (!to) return true;
          // The line leaves from the nearest edge of the label and may not run through another one.
          const x = Math.max(b[0], Math.min(b[2], to[0])), y = Math.max(b[1], Math.min(b[3], to[1]));
          c.line = [x, y, to[0], to[1]]; c.beads = beads([x, y], to);
          return !c.beads.some((d) => this.boxes.some((o) => hit(d, o)));
        });
      // Dodging dots is worth a small move, not a trip to the other end of an empire.
      const best = free.slice(0, 16).find(({ box }) => !this.avoid.some((o) => hit(box, o))) ?? free[0];
      if (!best) continue;
      this.boxes.push(best.box); this.names.add(name); this.blocked.push(...best.beads);
      this.placed.push({ ...a, size, x: best.x, y: best.y, line: best.line });
      return true;
    }
    return false;
  }
}

/** Small boxes along a line, so names can stay off it. */
export function beads([x0, y0]: [number, number], [x1, y1]: [number, number]): Box[] {
  const n = Math.min(60, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8)), out: Box[] = [];
  for (let j = 0; j <= n; j++) { const x = x0 + ((x1 - x0) * j) / (n || 1), y = y0 + ((y1 - y0) * j) / (n || 1); out.push([x - 1.5, y - 1.5, x + 1.5, y + 1.5]); }
  return out;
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
export interface Slices { parts: { box: Box; step: number; rows: [number, number][][] }[]; home?: [number, number] | null }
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
    home,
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

export interface Frame { k: number; x: number; y: number; w: number; h: number }

/**
 * Inside a state, roomiest first and only where it can be seen. `over` is how much of the name may stick out in all:
 * 0 keeps it inside, 0.5 lets a quarter hang over each side, as printed maps do with small states.
 */
export const inside = (s: Slices, f: Frame, over = 0): Spots => (tw, th) => {
  const out: [number, number][] = [];
  for (const { box, step, rows } of s.parts) {
    const found: { x: number; y: number; score: number }[] = [];
    // How many slices the letters reach into, up and down. Those must be inside too, unless the name may stick out.
    const reach = over ? 0 : Math.floor(th / 2 / (step * f.k) + 0.5), midY = ((box[1] + box[3]) / 2) * f.k + f.y;
    rows.forEach((spans, r) => {
      const y = (box[1] + (r + 0.5) * step) * f.k + f.y;
      if (y < th || y > f.h - th || r < reach || r + reach >= ROWS) return;
      for (const [a, b] of spans) {
        let x0 = Math.max(4, a * f.k + f.x), x1 = Math.min(f.w - 4, b * f.k + f.x);
        for (let i = r - reach; i <= r + reach && x1 > x0; i++) {
          if (i === r) continue;
          const shared = rows[i].map(([c, d]) => [Math.max(x0, c * f.k + f.x), Math.min(x1, d * f.k + f.x)]).sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0];
          if (shared) [x0, x1] = shared; else x1 = x0;
        }
        const room = x1 - x0 - tw - 4;
        if (x1 <= x0 || room < -over * tw) continue;
        const off = s.home ? Math.hypot((x0 + x1) / 2 - (s.home[0] * f.k + f.x), y - (s.home[1] * f.k + f.y)) : Math.abs(y - midY) * 0.6;
        if (s.home && off > tw * 1.1) continue;
        found.push({ x: (x0 + x1) / 2, y, score: Math.min(room, tw) - off });
        if (room > tw * 0.4) for (const g of [0.2, 0.8]) found.push({ x: x0 + tw / 2 + 2 + room * g, y, score: Math.min(room, tw) - off - tw * 0.5 });
      }
    });
    found.sort((p, q) => q.score - p.score);
    for (const c of found.slice(0, 40)) out.push([c.x, c.y]);
    // Only the largest part with room: a name on a far-off strip reads as another state's.
    if (out.length) break;
  }
  return out;
};

/** Whether a point on screen lies in the state. */
export const covers = (s: Slices, f: Frame, x: number, y: number) => s.parts.some(({ box, step, rows }) => {
  const mx = (x - f.x) / f.k, row = rows[Math.floor(((y - f.y) / f.k - box[1]) / step)];
  return !!row?.some(([a, b]) => mx >= a && mx <= b);
});

/** Points a leader line may end on: the middle of the widest slice that can be seen, then others spread up and down the shape. */
export function hearts(s: Slices, f: Frame): [number, number][] {
  for (const { box, step, rows } of s.parts) {
    const mid: { p: [number, number]; wide: number }[] = [];
    rows.forEach((spans, r) => {
      const y = (box[1] + (r + 0.5) * step) * f.k + f.y;
      if (y < 6 || y > f.h - 6) return;
      let row: { p: [number, number]; wide: number } | null = null;
      for (const [a, b] of spans) {
        const x0 = Math.max(6, a * f.k + f.x), x1 = Math.min(f.w - 6, b * f.k + f.x);
        if (x1 > x0 && x1 - x0 > (row?.wide ?? 0)) row = { p: [(x0 + x1) / 2, y], wide: x1 - x0 };
      }
      if (row) mid.push(row);
    });
    if (!mid.length) continue;
    const best = mid.reduce((p, q) => (q.wide > p.wide ? q : p));
    return [best, ...[0.5, 0.25, 0.75, 0.1, 0.9].map((q) => mid[Math.floor(q * (mid.length - 1))])].map((m) => m.p);
  }
  return [];
}

/** Around a point at growing distances, for a name with a leader line. Places for which `poor` is true come last. */
export const apart = ([x, y]: [number, number], poor: (x: number, y: number) => boolean): Spots => (tw, th) => {
  const good: [number, number][] = [], rest: [number, number][] = [];
  for (const d of [10, 18, 28, 40, 56, 76, 100]) for (const deg of [270, 90, 0, 180, 315, 225, 45, 135, 292, 248, 68, 112]) {
    const c = Math.cos((deg * Math.PI) / 180), v = Math.sin((deg * Math.PI) / 180);
    const p: [number, number] = [x + c * (d + tw / 2), y + v * (d + th / 2)];
    ([-0.4, 0, 0.4].some((q) => poor(p[0] + q * tw, p[1])) ? rest : good).push(p);
  }
  return [...good, ...rest];
};
