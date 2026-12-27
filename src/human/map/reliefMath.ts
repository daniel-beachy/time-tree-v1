// Pure number work for the terrain shading: grey relief in longitude and latitude in, warm light and shadow in Equal Earth out.
// No canvas and no DOM here, so the worker can run it and scripts/human/test-relief.mjs can check it against d3.

/** The grey of flat ground (and sea) in the Natural Earth relief files. Darker is slope in shadow, lighter is slope in the sun. */
const FLAT = 206;
/** Greys this close to flat are compression noise or plains, and stay clear. */
const DEAD = 3;

/** Pixels each tile repeats of its neighbours, so smoothing has something to work with at the edges. */
export const PAD = 2;
export const TILE = 1024;
/** One size of the picture. Tiles keep a close-up cheap: Chrome stalls on one 33 MB image, but only the tiles on screen are used. */
export interface ReliefLevel { width: number; height: number; tiles: { img: ImageBitmap; x: number; y: number; w: number; h: number }[] }

const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, M = Math.sqrt(3) / 2;
/** Equal Earth's own y for a value of its angle, which runs from -π/3 to π/3 as latitude runs from pole to pole. */
const poly = (l: number) => l * (A1 + A2 * l ** 2 + l ** 6 * (A3 + A4 * l ** 2));
const slope = (l: number) => A1 + 3 * A2 * l ** 2 + l ** 6 * (7 * A3 + 9 * A4 * l ** 2);
const Y_MAX = poly(Math.PI / 3);
const X_MAX = Math.PI / (M * A1);
/** Width over height of the whole world in Equal Earth. */
export const ASPECT = X_MAX / Y_MAX;

/**
 * One row of the output at height v (0 top, 1 bottom): its latitude, and the longitude at its left edge. Within a row
 * longitude is a straight line in x, which is what keeps the whole reprojection cheap.
 */
export function rowAt(v: number): { lat: number; lonLeft: number } {
  const y = Y_MAX * (1 - 2 * v);
  let l = y / A1;
  for (let i = 0; i < 12; i++) { const d = (poly(l) - y) / slope(l); l -= d; if (Math.abs(d) < 1e-10) break; }
  const lat = Math.asin(Math.max(-1, Math.min(1, Math.sin(l) / M)));
  const lonLeft = (-X_MAX * M * slope(l)) / Math.cos(l);
  return { lat: (lat * 180) / Math.PI, lonLeft: (lonLeft * 180) / Math.PI };
}

/** Reprojects a grey image (longitude -180 to 180, latitude 90 to -90) with `lon0` in the middle. Outside the globe is flat. */
export function toEqualEarth(grey: Uint8Array, sw: number, sh: number, lon0: number, w: number): { data: Uint8Array; w: number; h: number } {
  const h = Math.round(w / ASPECT);
  const out = new Uint8Array(w * h).fill(FLAT);
  for (let j = 0; j < h; j++) {
    const { lat, lonLeft } = rowAt((j + 0.5) / h);
    const sy = Math.max(0, Math.min(sh - 1, ((90 - lat) / 180) * sh - 0.5));
    const y0 = Math.floor(sy), fy = sy - y0, r0 = y0 * sw, r1 = Math.min(sh - 1, y0 + 1) * sw;
    const step = (-2 * lonLeft) / w;
    for (let i = 0; i < w; i++) {
      const lon = lonLeft + (i + 0.5) * step;
      if (lon < -180 || lon > 180) continue;
      let sx = (((lon + lon0 + 540) % 360) / 360) * sw - 0.5;
      if (sx < 0) sx += sw;
      const x0 = Math.floor(sx), fx = sx - x0, x1 = x0 + 1 === sw ? 0 : x0 + 1;
      const top = grey[r0 + x0] * (1 - fx) + grey[r0 + x1] * fx, bottom = grey[r1 + x0] * (1 - fx) + grey[r1 + x1] * fx;
      out[j * w + i] = top * (1 - fy) + bottom * fy + 0.5;
    }
  }
  return { data: out, w, h };
}

/** Half the size, averaging four pixels into one, so a zoomed-out map doesn't sparkle. */
export function halve(src: { data: Uint8Array; w: number; h: number }) {
  const w = src.w >> 1, h = src.h >> 1, data = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const p = 2 * j * src.w + 2 * i;
    data[j * w + i] = (src.data[p] + src.data[p + 1] + src.data[p + src.w] + src.data[p + src.w + 1] + 2) >> 2;
  }
  return { data, w, h };
}

/** Grey to a see-through colour: dark brown where slopes are in shadow, cream where they catch the light, clear where it is flat. */
export function tint(data: Uint8Array, gain: number): Uint8ClampedArray<ArrayBuffer> {
  const lut = new Uint8Array(256);
  for (let g = 0; g < 256; g++) {
    const d = Math.max(0, Math.abs(g - FLAT) - DEAD) * gain;
    // A soft ceiling: the steepest slopes level off instead of turning into black or white patches.
    lut[g] = g < FLAT ? 165 * (1 - Math.exp(-d / 38)) : 120 * (1 - Math.exp(-d / 22));
  }
  const out = new Uint8ClampedArray(data.length * 4);
  for (let i = 0, o = 0; i < data.length; i++, o += 4) {
    const g = data[i], a = lut[g];
    if (!a) continue;
    if (g < FLAT) { out[o] = 20; out[o + 1] = 11; out[o + 2] = 4; } else { out[o] = 255; out[o + 1] = 226; out[o + 2] = 176; }
    out[o + 3] = a;
  }
  return out;
}
