import { useMemo } from 'react';
import type { Species, Tree } from '../lib/data';
import { GROUP_COLORS } from '../lib/data';
import { EVENTS, EVENT_COLORS, type WorldEvent } from '../data/events';
import { timeScale } from '../lib/timescale';
import { fmtShort, friendly } from '../lib/format';
import { href } from '../lib/router';
import { textWidth, useFonts, wrapText } from '../lib/measure';
import { useWidth } from './TimeStrip';

/**
 * Vertical "two family lines meeting" diagram: today at the bottom, the common ancestor at the top,
 * with every named group each lineage passes through, and world events as horizontal rules.
 */
export function LineagePath({ tree, a, b, mrca }: { tree: Tree; a: Species; b: Species; mrca: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const top = tree.nodes[mrca].a;
  const W = Math.max(width, 300);
  useFonts();
  // The two names share the bottom row, each on its own half. A long one takes two lines, and then the drawing is taller.
  const nameW = (s: string) => textWidth(s, 14, { weight: 600 });
  const nameA = wrapText(a.name, W / 2 - 12, nameW), nameB = wrapText(b.name, W / 2 - 12, nameW);
  const extra = nameA.length > 1 || nameB.length > 1 ? 18 : 0;
  const H = 460 + extra, foot = H - 40 - extra;
  const y = timeScale('log', top, 0, 70, foot);
  const narrow = W < 560;
  const xa = W * (narrow ? 0.38 : 0.36), xb = W * (narrow ? 0.62 : 0.64), xm = W / 2;

  const side = (sp: Species) => {
    const out: { i: number; age: number; name: string }[] = [];
    let prevY = Infinity;
    for (let n = tree.nodes[sp.node].p; n >= 0 && n !== mrca; n = tree.nodes[n].p) {
      const node = tree.nodes[n];
      if (!node.n || node.u) continue;
      const yy = y(node.a);
      if (Math.abs(prevY - yy) < (narrow ? 26 : 15)) continue;
      prevY = yy;
      out.push({ i: n, age: node.a, name: node.n });
    }
    return out;
  };
  /** The space a group's name and age take beside a line. */
  const groupBox = (sci: string, age: number, at: number, dir: 1 | -1): Box => {
    const name = label(sci, narrow), old = textWidth(fmtShort(age), 10, { mono: true }), w = textWidth(name, 12);
    const far = at + dir * (10 + (narrow ? Math.max(w, old) : w + 6 + old)), yy = y(age);
    return [Math.min(at, far), yy - (narrow ? 11 : 8), Math.max(at, far), yy + (narrow ? 16 : 8)];
  };
  const la = useMemo(() => side(a), [a, mrca, W, tree.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const lb = useMemo(() => side(b), [b, mrca, W, tree.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const evs = EVENTS.filter((e) => e.major && e.age < top * 0.97 && e.age > 0.02);
  const events = placeEvents(evs, y, W, xa, xb, foot, [
    ...la.map((n) => groupBox(n.name, n.age, xa, -1)), ...lb.map((n) => groupBox(n.name, n.age, xb, 1)),
    [xm - 100, y(top) - 32, xm + 100, y(top) - 14],
  ]);
  const ca = GROUP_COLORS[a.group] || '#5ef0c8', cb = GROUP_COLORS[b.group] || '#8b7bff';
  const lineA = '#5ef0c8', lineB = '#8b7bff';

  return (
    <div ref={ref} className="lineage">
      {width > 0 && (
        <svg width={W} height={H} role="img" aria-label={`Lineages of ${a.name} and ${b.name} back to their common ancestor`}>
          <defs>
            <filter id="lp-glow"><feGaussianBlur stdDeviation="2.5" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          </defs>
          {events.map(({ e, full, text, x: ex, y: ey }) => (
            <g key={e.id} opacity={0.75}>
              <line x1={8} x2={W - 8} y1={y(e.age)} y2={y(e.age)} stroke={EVENT_COLORS[e.kind]} strokeDasharray="2 5" opacity={0.45} />
              {text && <text x={ex} y={ey} textAnchor="end" className="lp-event"><title>{full}</title>{text}</text>}
            </g>
          ))}
          <path d={`M${xa},${foot} L${xa},${y(top) + 30} Q${xa},${y(top)} ${xm},${y(top)}`} stroke={lineA} strokeWidth={3} fill="none" filter="url(#lp-glow)" className="lp-draw" />
          <path d={`M${xb},${foot} L${xb},${y(top) + 30} Q${xb},${y(top)} ${xm},${y(top)}`} stroke={lineB} strokeWidth={3} fill="none" filter="url(#lp-glow)" className="lp-draw" />
          <circle cx={xm} cy={y(top)} r={9} fill="var(--warm)" filter="url(#lp-glow)" />
          <text x={xm} y={y(top) - 18} textAnchor="middle" className="lp-anc">Common ancestor · {fmtShort(top)}</text>
          {la.map((n) => (
            <a key={n.i} href={href('explore', [n.i])}>
              <circle cx={xa} cy={y(n.age)} r={4} fill="#0c1224" stroke={lineA} strokeWidth={2} />
              {narrow ? (
                <text x={xa - 10} y={y(n.age) + 1} textAnchor="end" className="lp-node"><title>{n.name}</title>{label(n.name, narrow)}<tspan x={xa - 10} dy={12} className="lp-age">{fmtShort(n.age)}</tspan></text>
              ) : <text x={xa - 10} y={y(n.age) + 4} textAnchor="end" className="lp-node">{label(n.name, narrow)} <tspan className="lp-age">{fmtShort(n.age)}</tspan></text>}
            </a>
          ))}
          {lb.map((n) => (
            <a key={n.i} href={href('explore', [n.i])}>
              <circle cx={xb} cy={y(n.age)} r={4} fill="#0c1224" stroke={lineB} strokeWidth={2} />
              {narrow ? (
                <text x={xb + 10} y={y(n.age) + 1} className="lp-node"><title>{n.name}</title>{label(n.name, narrow)}<tspan x={xb + 10} dy={12} className="lp-age">{fmtShort(n.age)}</tspan></text>
              ) : <text x={xb + 10} y={y(n.age) + 4} className="lp-node">{label(n.name, narrow)} <tspan className="lp-age">{fmtShort(n.age)}</tspan></text>}
            </a>
          ))}
          {([[nameA, xa, ca, 4, xm - 8], [nameB, xb, cb, xm + 8, W - 4]] as const).map(([lines, at, color, from, to], i) => {
            // Under its own line if it fits there, else moved just enough to stay on its half.
            const half = Math.max(...lines.map(nameW)) / 2, cx = Math.max(from + half, Math.min(to - half, at));
            return (
              <text key={i} x={cx} y={foot + 22} textAnchor="middle" className="lp-leaf" fill={color}>
                {lines.map((l, j) => <tspan key={j} x={cx} dy={j ? 17 : 0}>{l}</tspan>)}
              </text>
            );
          })}
          <text x={xm} y={H - 4} textAnchor="middle" className="lp-event">today</text>
        </svg>
      )}
    </div>
  );
}

type Box = [x0: number, y0: number, x1: number, y1: number];
const hits = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** Finds each event a place at the right-hand edge where its label touches no other: above its line, below it, or only the icon on it. */
function placeEvents(evs: WorldEvent[], y: (age: number) => number, W: number, xa: number, xb: number, foot: number, taken: Box[]) {
  const all = [...taken];
  return evs.map((e) => {
    const full = `${e.icon} ${e.title} · ${fmtShort(e.age)}`, at = y(e.age);
    const tries: [string, number, number][] = [[full, W - 10, at - 4], [full, W - 10, at + 12]];
    // The icon fits at the edge, or in the gap between the two lines.
    const spots: number[] = [];
    for (let x = W - 10; x > xa + 18; x -= 6) if (x > xb + 24 || x < xb - 6) spots.push(x);
    for (const by of [at + 4, at - 4, at + 12]) for (const x of spots) tries.push([e.icon, x, by]);
    for (const [text, x, by] of tries) {
      const box: Box = [x - textWidth(text, 10) - 4, by - 11, x + 2, by + 4];
      if (by > foot - 2 || all.some((b) => hits(b, box))) continue;
      all.push(box);
      return { e, full, text, x, y: by };
    }
    return { e, full, text: '', x: 0, y: 0 };
  });
}

function label(sci: string, narrow: boolean) {
  const f = friendly(sci);
  if (narrow) { const t = f && f.length < 18 ? f : sci; return t.length > 15 ? t.slice(0, 14) + '…' : t; }
  return f && f !== sci ? `${f}` : sci;
}
