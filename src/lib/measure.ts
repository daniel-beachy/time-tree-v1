import { useEffect, useState } from 'react';

// Widths of text drawn in SVG, where nothing wraps or shrinks by itself.

const SANS = '"Space Grotesk", system-ui, sans-serif', MONO = '"JetBrains Mono", monospace';
let ctx: CanvasRenderingContext2D | null = null;

export function textWidth(text: string, size: number, opts: { mono?: boolean; weight?: number; italic?: boolean } = {}): number {
  ctx ??= document.createElement('canvas').getContext('2d');
  if (!ctx) return text.length * size * 0.6;
  ctx.font = `${opts.italic ? 'italic ' : ''}${opts.weight ?? 400} ${size}px ${opts.mono ? MONO : SANS}`;
  return ctx.measureText(text).width;
}

/** Renders the component again once the page's fonts have arrived: widths measured before that belong to another font. */
export function useFonts(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    const again = () => { if (live) setN((x) => x + 1); };
    document.fonts?.ready.then(again);
    document.fonts?.addEventListener('loadingdone', again);
    return () => { live = false; document.fonts?.removeEventListener('loadingdone', again); };
  }, []);
  return n;
}

/** Splits a name into at most `max` lines that fit `room`; what is still too long ends in "…". */
export function wrapText(text: string, room: number, width: (s: string) => number, max = 2): string[] {
  const lines: string[] = [];
  let rest = text.split(' ');
  while (rest.length && lines.length < max) {
    let n = lines.length === max - 1 ? rest.length : 1;
    if (n === 1) while (n < rest.length && width(rest.slice(0, n + 1).join(' ')) <= room) n++;
    let line = rest.slice(0, n).join(' ');
    if (width(line) > room) {
      while (line.length > 1 && width(line + '…') > room) line = line.slice(0, -1);
      line = line.trimEnd() + '…';
    }
    lines.push(line);
    rest = rest.slice(n);
  }
  return lines;
}
