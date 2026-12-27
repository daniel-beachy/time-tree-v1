// Terrain shading for the map: asks the worker for it once per size and middle longitude, then keeps the result.
import type { ReliefJob, ReliefResult } from './relief.worker';
import type { ReliefLevel } from './reliefMath';

export type ReliefSize = 2048 | 4096;
/** The same picture at falling sizes, largest first. */
export type Relief = ReliefLevel[];

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, (r: Relief | null) => void>();
const kept = new Map<string, Promise<Relief | null>>();

/** Resolves to null where the browser can't do it or the file didn't load: the map then stays flat. */
export function loadRelief(size: ReliefSize, lon0: number): Promise<Relief | null> {
  const key = `${size}:${lon0}`;
  let p = kept.get(key);
  if (!p) {
    p = ask(size, lon0);
    kept.set(key, p);
    p.then((r) => { if (!r) kept.delete(key); });
  }
  return p;
}

function ask(size: ReliefSize, lon0: number): Promise<Relief | null> {
  if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') return Promise.resolve(null);
  if (!worker) {
    worker = new Worker(new URL('./relief.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<ReliefResult>) => { waiting.get(e.data.id)?.(e.data.levels ?? null); waiting.delete(e.data.id); };
    worker.onerror = () => { for (const done of waiting.values()) done(null); waiting.clear(); };
  }
  const job: ReliefJob = { id: nextId++, url: new URL(`./data/human/map/relief-${size}.webp`, document.baseURI).href, lon0 };
  return new Promise((resolve) => { waiting.set(job.id, resolve); worker!.postMessage(job); });
}
