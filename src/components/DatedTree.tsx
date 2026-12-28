import { forwardRef, useMemo, useState } from 'react';
import { useTree } from './TreeContext';
import { useWidth } from './TimeStrip';
import { GROUP_COLORS, type Species } from '../lib/data';
import { displayTree, eachNode, ladderize, type DNode } from '../lib/layout';
import { timeScale, type ScaleMode } from '../lib/timescale';
import { EVENTS, EVENT_COLORS } from '../data/events';
import { fmtAge, fmtShort, friendly } from '../lib/format';
import { movedOut } from '../lib/insights';
import { textWidth, useFonts, wrapText } from '../lib/measure';
import { href } from '../lib/router';
import { spArg } from '../views/Relate';
import './DatedTree.css';

interface Props {
  species: Species[];
  mode: ScaleMode;
  /** pair whose common ancestor is highlighted */
  focus?: [Species, Species];
  /** world event ids drawn as vertical lines; 'major' = all major events in range */
  events?: string[] | 'major';
  onRemove?: (s: Species) => void;
  /** fixed width for exports; otherwise fills its container */
  rowH?: number;
}

/** A horizontal, time-calibrated tree ("chronogram") of a handful of species: past on the left, today on the right. */
export const DatedTree = forwardRef<SVGSVGElement, Props>(function DatedTree({ species, mode, focus, events = 'major', onRemove, rowH = 40 }, svgRef) {
  const tree = useTree();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<DNode | null>(null);

  const layout = useMemo(() => {
    if (species.length < 2) return null;
    const keep = new Set(species.map((s) => s.node));
    const root = displayTree(tree, tree.mrcaOf([...keep]), keep);
    ladderize(root);
    let row = 0;
    const place = (d: DNode) => {
      if (!d.children.length) { d.y = row++; return; }
      d.children.forEach(place);
      d.y = (d.children[0].y! + d.children[d.children.length - 1].y!) / 2;
    };
    place(root);
    const nodes: DNode[] = [];
    eachNode(root, (d) => nodes.push(d));
    return { root, nodes, rows: row };
  }, [species, tree, tree.version]);

  const W = Math.max(width, 320);
  const narrow = W < 560;
  const labelW = narrow ? 130 : 270;
  const top = 34, padL = narrow ? 48 : 56; // room for the date of the oldest fork
  const H = layout ? top + layout.rows * rowH + 34 : 0;
  const rootAge = layout?.root.age ?? 1;
  // log offset = youngest fork, so the most recent splits get room whatever the tree's age
  const youngest = layout ? Math.max(0.01, Math.min(...layout.nodes.filter((d) => d.children.length).map((d) => d.age))) : 1;
  const oldest = mode === 'log' ? Math.pow(rootAge + youngest, 1.08) - youngest + 0.2 : rootAge * 1.08 + 0.2;
  const x = timeScale(mode, oldest, 0, padL, W - labelW, youngest);
  const yOf = (d: DNode) => top + d.y! * rowH + rowH / 2;
  const focusNode = focus ? tree.mrca(focus[0].node, focus[1].node) : -1;
  const focusPath = useMemo(() => {
    const set = new Set<number>();
    if (focus) for (const f of focus) for (let n = f.node; n >= 0 && n !== focusNode; n = tree.nodes[n].p) set.add(n);
    return set;
  }, [focus, focusNode, tree]);

  const evs = useMemo(() => {
    const list = events === 'major' ? EVENTS.filter((e) => e.major) : EVENTS.filter((e) => events.includes(e.id));
    return list.filter((e) => e.age < oldest && e.age > 0.05);
  }, [events, oldest]);

  // Ticks that fit; drop ones closer than 46px to the previous.
  const ticks = useMemo(() => {
    let last = -Infinity;
    return x.ticks().filter((t) => t <= oldest).sort((a, b) => b - a).filter((t) => {
      const px = x(t);
      if (px - last < 46) return false;
      last = px;
      return true;
    });
  }, [x, oldest]);

  // Labels are measured, so that none runs off the drawing or over another branch.
  useFonts();
  const branches = layout ? layout.nodes.filter((d) => d.parent).flatMap((d) => {
    const px = x(d.parent!.age), py = yOf(d.parent!), y = yOf(d);
    return [[px, Math.min(py, y), px, Math.max(py, y)], [px, y, x(d.age), y]];
  }) : [];
  /** A fork's label: left of the fork, else its name goes to the right where nothing is in the way, else only the date is shown. */
  const forkLabel = (d: DNode, name: string) => {
    const px = x(d.age), y = yOf(d), date = fmtShort(d.age), full = name ? `${date} · ${name}` : date;
    const w = textWidth(full, 10, { mono: true });
    const left = (text: string) => ({ text, x: px - 6, y: y - 7, anchor: 'end' as const });
    if (px - 6 - w >= 2) return [left(full)];
    const nw = textWidth(name, 10, { mono: true });
    if (name && px + 13 + nw < x(0) - 6) {
      for (const by of [y + 4, y - 7, y + 14]) {
        if (!branches.some(([x0, y0, x1, y1]) => x1 > px + 6 && x0 < px + 15 + nw && y1 > by - 10 && y0 < by + 3)) return [left(date), { text: name, x: px + 13, y: by, anchor: 'start' as const }];
      }
    }
    return [left(date)];
  };
  // The highlighted fork's label first, then the others, oldest first, where they don't sit on one already there.
  const taken: number[][] = [];
  const labels = new Map<number, ReturnType<typeof forkLabel>>();
  const forks = layout ? layout.nodes.filter((d) => d.children.length).sort((a, b) => +(b.i === focusNode) - +(a.i === focusNode) || b.age - a.age) : [];
  for (const d of forks) {
    const isFocus = d.i === focusNode, name = tree.nodes[d.i].n;
    if (!isFocus && layout!.rows > 8) continue;
    const label = forkLabel(d, isFocus && name && !narrow ? friendly(name) ?? name : '');
    const boxes = label.map((l) => { const w = textWidth(l.text, 10, { mono: true }); return l.anchor === 'end' ? [l.x - w, l.y - 9, l.x, l.y + 3] : [l.x, l.y - 9, l.x + w, l.y + 3]; });
    if (boxes.some((b) => taken.some((t) => b[0] < t[2] && t[0] < b[2] && b[1] < t[3] && t[1] < b[3]))) continue;
    taken.push(...boxes);
    labels.set(d.i, label);
  }
  /** A leaf's name with the scientific one beside it, or under it, or a long name on two lines. */
  const leafLines = (sp: Species, bold: boolean): { text: string; sci?: boolean; beside?: boolean }[] => {
    const room = labelW - 14 - (onRemove ? 18 : 0), size = narrow ? 12 : 14;
    const wide = (s: string) => textWidth(s, size, { weight: bold ? 600 : 400 });
    if (wide(sp.name) > room) return wrapText(sp.name, room, wide).map((text) => ({ text }));
    const sci = textWidth(sp.sci, 11, { italic: true });
    if (narrow || sci > room) return [{ text: sp.name }];
    return [{ text: sp.name }, { text: sp.sci, sci: true, beside: wide(sp.name) + 6 + sci <= room }];
  };

  return (
    <div ref={ref} className="dated-tree">
      {layout && width > 0 && (
        <svg ref={svgRef} width={W} height={H} viewBox={`0 0 ${W} ${H}`} xmlns="http://www.w3.org/2000/svg" fontFamily="Space Grotesk, system-ui, sans-serif">
          <rect width={W} height={H} fill="#070b16" className="dt-bg" />
          {/* axis */}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={top - 6} y2={H - 26} stroke="#ffffff10" />
              <text x={x(t)} y={H - 10} fill="#8a93b8" fontSize={10} textAnchor="middle" fontFamily="JetBrains Mono, monospace">{t === 0 ? 'today' : fmtShort(t)}</text>
            </g>
          ))}
          {/* events */}
          {evs.map((e, i) => (
            <g key={e.id} className="dtr-ev">
              <line x1={x(e.age)} x2={x(e.age)} y1={top - 8} y2={H - 26} stroke={EVENT_COLORS[e.kind]} strokeDasharray="3 4" opacity={0.65} />
              <text x={x(e.age)} y={i % 2 ? 24 : 12} fontSize={11} textAnchor="middle"><title>{e.title} · {fmtAge(e.age)}</title>{e.icon}</text>
            </g>
          ))}
          {/* branches */}
          {layout.nodes.filter((d) => d.parent).map((d) => {
            const p = d.parent!;
            const onPath = focusPath.has(d.i);
            return (
              <path key={'b' + d.i} d={`M${x(p.age)},${yOf(p)} V${yOf(d)} H${x(d.age)}`} fill="none"
                stroke={onPath ? '#5ef0c8' : d.group !== 'mixed' ? GROUP_COLORS[d.group] ?? '#9aa4c8' : '#9aa4c8'} strokeOpacity={onPath ? 0.95 : 0.6} strokeWidth={onPath ? 2.4 : 1.6} />
            );
          })}
          {/* root stub */}
          <path d={`M${x(oldest) + 6},${yOf(layout.root)} H${x(layout.root.age)}`} stroke="#9aa4c8" strokeOpacity={0.4} strokeWidth={1.6} />
          {/* internal nodes */}
          {layout.nodes.filter((d) => d.children.length).map((d) => {
            const isFocus = d.i === focusNode;
            return (
              <g key={'n' + d.i} className="dtr-node" onMouseEnter={() => setHover(d)} onMouseLeave={() => setHover(null)}>
                {isFocus && <circle cx={x(d.age)} cy={yOf(d)} r={11} fill="#5ef0c822" stroke="#5ef0c8" />}
                <circle cx={x(d.age)} cy={yOf(d)} r={isFocus ? 5 : 3.5} fill={isFocus ? '#5ef0c8' : '#0c1224'} stroke={isFocus ? '#5ef0c8' : '#c7cde6'} strokeWidth={1.2} />
                <rect x={x(d.age) - 10} y={yOf(d) - 10} width={20} height={20} fill="transparent" />
                {labels.get(d.i)?.map((label) => (
                  <text key={label.anchor} x={label.x} y={label.y} fontSize={10} textAnchor={label.anchor} fill={isFocus ? '#5ef0c8' : '#8a93b8'} fontFamily="JetBrains Mono, monospace" className="halo">
                    {label.text}
                  </text>
                ))}
              </g>
            );
          })}
          {/* leaves */}
          {layout.nodes.filter((d) => !d.children.length).map((d) => {
            const sp = tree.byNode.get(d.i);
            if (!sp) return null;
            const inFocus = !!focus?.some((f) => f.id === sp.id);
            const lines = leafLines(sp, inFocus), two = lines.length > 1 && !lines[1].beside;
            // Each name leads to a comparison: with the other one of the pair, or with the human; the human's own with another species here.
            const other = focus ? (focus[0].id === sp.id ? focus[1] : focus[0]) : sp.id === 9606 ? species.find((s) => s.id !== 9606) : null;
            return (
              <g key={'l' + d.i} className="dtr-leaf">
                <circle cx={x(0)} cy={yOf(d)} r={4} fill={GROUP_COLORS[sp.group]} />
                <a href={href('relate', [spArg(sp), other ? spArg(other) : '9606'])}>
                  <text x={x(0) + 10} y={yOf(d) + (two ? -2 : 4)} fontSize={narrow ? 12 : 14} fill={inFocus ? '#5ef0c8' : '#e8ecff'} fontWeight={inFocus ? 600 : 400}>
                    <title>{`${sp.name} · ${sp.sci}`}</title>
                    {lines.map((l, i) => (
                      <tspan key={i} {...(i && two ? { x: x(0) + 10, dy: 13 } : i ? { dx: 6 } : {})} {...(l.sci ? { fill: '#8a93b8', fontSize: 11, fontStyle: 'italic', fontWeight: 400 } : {})}>{l.text}</tspan>
                    ))}
                  </text>
                </a>
                {onRemove && (
                  <text x={W - 6} y={yOf(d) + 4} fontSize={14} fill="#8a93b8" textAnchor="end" className="dtr-x" onClick={() => onRemove(sp)}><title>Remove</title>×</text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {hover && layout && (
        <div className="dtr-tip" style={{ left: Math.min(x(hover.age) + 14, W - 250), top: yOf(hover) + 12 }}>
          <b>{tree.nodes[hover.i].n ? friendly(tree.nodes[hover.i].n) ?? tree.nodes[hover.i].n : 'Common ancestor'}</b>
          <div className="mono small" style={{ color: 'var(--glow)' }}>{fmtAge(hover.age)}</div>
          {!tree.nodes[hover.i].u && tree.nodes[hover.i].hi > 0 && <div className="tiny muted">95% CI {fmtShort(tree.nodes[hover.i].lo)}–{fmtShort(tree.nodes[hover.i].hi)}{movedOut(tree.nodes[hover.i]) && ', but the date was moved to fit the rest of the tree'}</div>}
          <div className="tiny muted">{hover.leaves} species below</div>
        </div>
      )}
    </div>
  );
});
