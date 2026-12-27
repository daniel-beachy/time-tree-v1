import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { href } from '../lib/router';
import { SCREENS, SCREEN_YEARS, fmtRuler, placeLabels } from './lib/scale';
import { NOW, START, fmtGenerations, fmtWhen, scalePos } from './lib/time';
import type { Chapter, HumanIndex, Year } from './lib/types';
import { ScaleStrip } from './ScaleStrip';

const pct = (y: Year) => `${scalePos(y) * 100}%`;
const FARMING = 'fertile-crescent';
/** These get their name first where names compete for room; the rest follow in order of time. */
const FIRST = [FARMING, 'jebel-irhoud', 'writing-begins', 'roman-empire', 'great-pyramid', 'columbian-exchange', 'eight-billion'];
/** "Not the only humans" covers the whole of chapter 1, so it has no one place on the line. */
const NO_PLACE = ['not-alone'];

/** All 300,000 years at one constant scale: a screen of scrolling for every 10,000 years. */
export function LongScroll({ index, at }: { index: HumanIndex; at: string | null }) {
  const track = useRef<HTMLDivElement>(null);
  const labels = useRef(new Map<string, HTMLElement>());
  const [height, setHeight] = useState(0);
  const [side, setSide] = useState<Record<string, 0 | 1 | null>>({});
  const [year, setYear] = useState<Year>(START);

  const stops = useMemo(() => {
    const rank = (id: string) => { const i = FIRST.indexOf(id); return i < 0 ? FIRST.length : i; };
    return index.stops.filter((s) => s.major && s.checked && !NO_PLACE.includes(s.id)).sort((a, b) => rank(a.id) - rank(b.id) || a.year - b.year);
  }, [index]);
  const inTime = useMemo(() => [...stops].sort((a, b) => a.year - b.year), [stops]);
  const ticks = useMemo(() => Array.from({ length: Math.floor(SCREENS) }, (_, i) => START + i * SCREEN_YEARS).slice(1), []);
  const color = (id: string) => index.chapters.find((c) => c.id === id)?.color;

  // Names are measured, then placed. Again whenever the screen changes size.
  useLayoutEffect(() => {
    const el = track.current!;
    const place = () => {
      const H = el.offsetHeight, ids = [...stops.map((s) => s.id), ...ticks.map(String)];
      const years = [...stops.map((s) => s.year), ...ticks];
      const sides = getComputedStyle(el).getPropertyValue('--sides').trim() === '1' ? 1 : 2;
      const got = placeLabels(ids.map((id, i) => ({ y: scalePos(years[i]) * H, h: labels.current.get(id)?.offsetHeight ?? 0 })), sides);
      setHeight(H);
      setSide(Object.fromEntries(ids.map((id, i) => [id, got[i]])));
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    document.fonts?.ready.then(place);
    return () => ro.disconnect();
  }, [stops, ticks]);

  // The marker reads the date in the middle of the screen.
  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      const b = track.current?.getBoundingClientRect();
      if (b) setYear(Math.round(START + Math.min(1, Math.max(0, (innerHeight / 2 - b.top) / b.height)) * (NOW - START)));
    };
    const ask = () => { raf ||= requestAnimationFrame(read); };
    read();
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', ask);
    return () => { cancelAnimationFrame(raf); removeEventListener('scroll', ask); removeEventListener('resize', ask); };
  }, []);

  /** Puts a stop in the middle of the screen. A jump, not a glide: 28 screens flying past would make people ill. */
  const goTo = (id: string) => {
    const s = stops.find((x) => x.id === id), el = track.current;
    if (!s || !el) return;
    scrollTo({ top: el.getBoundingClientRect().top + scrollY + scalePos(s.year) * el.offsetHeight - innerHeight / 2, behavior: 'instant' });
    labels.current.get(id)?.focus({ preventScroll: true });
  };
  useEffect(() => { if (at) goTo(at); }, [at]); // eslint-disable-line react-hooks/exhaustive-deps

  // Coming back from a stop returns to where the reader left the line.
  const leave = (id: string) => history.replaceState(null, '', href('human', ['to-scale'], { at: id }));

  const px = (from: Year) => Math.round((1 - scalePos(from)) * height);
  const tall = (c: Chapter) => {
    const screens = (c.to - c.from) / SCREEN_YEARS;
    return screens >= 1 ? `${screens.toFixed(screens < 10 ? 1 : 0)} screens` : `${Math.max(1, Math.round(((c.to - c.from) / (NOW - START)) * height))} pixels`;
  };
  const yearOf = (id: string) => index.stops.find((s) => s.id === id)?.year ?? NOW;
  const here = index.chapters.findLast((c) => year >= c.from) ?? index.chapters[0];

  return (
    <div className="hs-long">
      <header className="hs-long-head">
        <a className="small" href={href('human')}>← Human Story</a>
        <h1>300,000 years at one scale</h1>
        <p className="hs-lede">From here down, every screen you scroll is 10,000 years. The line is almost empty for a long time.</p>
        <div className="row" style={{ justifyContent: 'center', marginTop: 20 }}>
          <button className="btn" onClick={() => goTo(FARMING)}>Skip to the first farmers</button>
        </div>
      </header>

      <div className="hs-long-body">
        <div className="hs-long-track" ref={track} style={{ height: `calc(${SCREENS} * 100svh)` }}>
          <div className="hs-long-eye" aria-hidden><i /></div>
          {index.chapters.map((c) => <span key={c.id} className="hs-long-band" style={{ top: pct(c.from), height: `${(scalePos(c.to) - scalePos(c.from)) * 100}%`, background: c.color }} />)}
          {ticks.map((y) => (
            <span key={y} aria-hidden className={`hs-long-tick s${side[y] ?? 'x'}`} style={{ top: pct(y) }} ref={(e) => { if (e) labels.current.set(String(y), e); }}>{(2000 - y).toLocaleString('en-US')} years ago</span>
          ))}
          <ol>
            {inTime.map((s) => (
              <li key={s.id} style={{ top: pct(s.year), ['--c' as string]: color(s.chapter) }}>
                <a className={`s${side[s.id] ?? 'x'}`} data-stop={s.id} href={href('human', [s.chapter, s.id])} onClick={() => leave(s.id)} ref={(e) => { if (e) labels.current.set(s.id, e); }}>
                  <b>{s.title}</b>
                  <span>{fmtWhen(s.year, s.yearEnd, s.precision)}</span>
                </a>
              </li>
            ))}
          </ol>
        </div>
        <div className="hs-long-bar">
          <div className="hs-long-now">
            <b style={{ color: here.color }}>{fmtRuler(year)}</b>
            <span>{fmtGenerations(year)}</span>
          </div>
          <ScaleStrip index={index} year={year} active={here.id} />
          <button className="btn sm" style={{ visibility: year < yearOf(FARMING) - 100 ? 'visible' : 'hidden' }} onClick={() => goTo(FARMING)}>Skip to farming</button>
        </div>
      </div>

      <section className="hs-long-end">
        <h2>Today</h2>
        <p className="hs-lede">
          On your screen, the first farmers are {px(yearOf(FARMING)).toLocaleString('en-US')} pixels above the end of the line and the first writing is {px(yearOf('writing-begins'))}. Everything since 1750 takes up the last {px(1750)}.
        </p>
        <p className="muted small">Only the main stops are marked, and where they crowd together some have no name. The chapters have them all. This is how tall each one is on the line above:</p>
        <ul>
          {index.chapters.map((c) => (
            <li key={c.id}><a href={href('human', [c.id])}><i style={{ background: c.color }} /><span>{c.n}. {c.title}</span><b>{tall(c)}</b></a></li>
          ))}
        </ul>
        <button className="btn" onClick={() => scrollTo({ top: 0, behavior: 'instant' })}>Back to the start</button>
      </section>
    </div>
  );
}
