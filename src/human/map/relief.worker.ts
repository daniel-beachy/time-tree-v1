// Turns a relief file into terrain shading for the map, away from the main thread. See reliefMath.ts for the sums.
import { halve, PAD, TILE, tint, toEqualEarth, type ReliefLevel } from './reliefMath';

export interface ReliefJob { id: number; url: string; lon0: number }
export interface ReliefResult { id: number; levels?: ReliefLevel[] }

// The app's TypeScript setup knows the page, not workers, so the two calls used here are spelled out.
const self_ = self as unknown as { onmessage: (e: MessageEvent<ReliefJob>) => void; postMessage(m: ReliefResult, t: Transferable[]): void };

async function grey(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const bmp = await createImageBitmap(await r.blob());
  const { width: w, height: h } = bmp;
  const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  const px = ctx.getImageData(0, 0, w, h).data, data = new Uint8Array(w * h);
  for (let i = 0; i < data.length; i++) data[i] = px[i * 4];
  return { data, w, h };
}

self_.onmessage = async ({ data: { id, url, lon0 } }) => {
  try {
    const src = await grey(url);
    // The full size first, then halves of it down to a phone's world view. Averaging flattens the slopes, so each step gets a little more contrast.
    let img = toEqualEarth(src.data, src.w, src.h, lon0, src.w);
    const levels: ReliefLevel[] = [];
    for (let gain = src.w > 2048 ? 0.8 : 1; ; gain *= 1.35) {
      const all = new ImageData(tint(img.data, gain), img.w, img.h), tiles: ReliefLevel['tiles'] = [];
      for (let y = 0; y < img.h; y += TILE) for (let x = 0; x < img.w; x += TILE) {
        const w = Math.min(TILE, img.w - x), h = Math.min(TILE, img.h - y);
        // Past the edge of the picture this gives clear pixels, which is what lies there.
        tiles.push({ img: await createImageBitmap(all, x - PAD, y - PAD, w + 2 * PAD, h + 2 * PAD), x, y, w, h });
      }
      levels.push({ width: img.w, height: img.h, tiles });
      if (img.w <= 512) break;
      img = halve(img);
    }
    self_.postMessage({ id, levels }, levels.flatMap((l) => l.tiles.map((t) => t.img)));
  } catch { self_.postMessage({ id }, []); }
};
