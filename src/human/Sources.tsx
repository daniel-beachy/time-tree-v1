import { useEffect, useState, type ReactNode } from 'react';
import { href } from '../lib/router';
import { loadJson } from './lib/content';
import { GEN_YEARS } from './lib/time';
import type { HumanIndex } from './lib/types';

interface SourceUse { id: string; citation: string; url: string; /** Numbers of the chapters that cite it. */ chapters: number[]; /** The hand-drawn map layers rest on it. */ map?: boolean }
interface Picture { stop: string; chapter: string; title: string; credit: string; licence: string; url: string }
interface SourcesData { sources: SourceUse[]; pictures: Picture[]; claims: number }

const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>;

/** Sources and method: how the story was checked, what the maps, charts and dates rest on, and everything cited. */
export function Sources({ index }: { index: HumanIndex }) {
  const [data, setData] = useState<SourcesData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { loadJson<SourcesData>('sources.json').then(setData).catch((e) => setErr(String(e))); }, []);
  const url = (id: string) => data?.sources.find((s) => s.id === id)?.url ?? href('human', ['sources']);
  const n = (v: number) => v.toLocaleString('en-US');
  const checked = index.stops.filter((s) => s.checked).length;
  const cited = data?.sources.filter((s) => s.chapters.length) ?? [];

  if (err) return <p className="error center" style={{ padding: 80 }}>Couldn't load the sources: {err}</p>;
  if (!data) return <div className="center" style={{ padding: 80 }}><div className="spinner" /></div>;
  return (
    <div className="hs-doc">
      <a className="small" href={href('human')}>← Human Story</a>
      <h1>Sources & method</h1>
      <p className="hs-lede">
        Human Story has {index.stops.length} stops. {checked === index.stops.length ? 'All' : checked} of them were checked against {n(cited.length)} sources, {n(data.claims)} statements in all.
      </p>

      <section>
        <h2>How it was written and checked</h2>
        <ul>
          <li>Each stop was first written from published sources, mostly research papers, museums, universities and reference works. In a later pass, every date, number, name and cause was looked up again in the sources the stop lists.</li>
          <li>What a source didn't say was corrected, softened or cut. For some journal papers only the abstract could be read; then only what the abstract says counts.</li>
          <li>Both the writing and the checking were done by an AI model, Claude. No historian has reviewed the text. If you find a mistake, please <Out to="https://github.com/daniel-beachy/time-tree-v1/issues">report it on GitHub</Out>.</li>
          <li>A stop marked <span className="hs-badge">Debated</span> or <span className="hs-badge">Uncertain</span> says what is in question. Wikipedia is linked for further reading and is never a stop's only source.</li>
        </ul>
      </section>

      <section>
        <h2>Dates, generations and people</h2>
        <ul>
          <li><b>Dates:</b> before 10,000 BCE they read as "years ago", counted back from the year 2000. "About" means the date is an estimate.</li>
          <li><b>Generations</b> are {GEN_YEARS} years long. The average over the last 250,000 years was about 26.9 years (<Out to={url('wang-2023')}>Wang and others, 2023</Out>).</li>
          <li><b>People alive:</b> the figure on the map comes from <Out to="https://ourworldindata.org/grapher/population">Our World in Data</Out>, which starts in 10,000 BCE. Numbers before 1800 are rough estimates.</li>
        </ul>
      </section>

      <section>
        <h2>Maps</h2>
        <ul>
          <li><b>Land, terrain, rivers, lakes and today's borders:</b> made with <Out to="https://www.naturalearthdata.com">Natural Earth</Out> (public domain). Rivers and lakes have today's shapes on every map, although some have moved or dried up since. Canals and lakes made by dams are left out.</li>
          <li><b>States and empires:</b> <Out to={url('cliopatria-2025')}>Seshat Cliopatria</Out> (Bennett and others, 2025), CC BY 4.0, simplified. Borders are snapshots, a century or more apart before 1800, so a map can lag behind the date it shows. Old borders were rarely sharp lines.</li>
          <li><b>Ice-age coasts and ice sheets:</b> drawn by hand and simplified, after <Out to={url('degroeve-2022')}>De Groeve and others, 2022</Out>, <Out to={url('dalton-2023')}>Dalton and others, 2023</Out>, and <Out to={url('hughes-2016')}>Hughes and others, 2016</Out>.</li>
          <li><b>Routes, the first farming areas and the ranges of other human species:</b> drawn by hand from the papers under "Maps" below. They show a direction or a rough area, not an exact path or edge.</li>
          <li><b>Cities and sites:</b> a dot marks where a place was, not how big it was.</li>
        </ul>
      </section>

      <section>
        <h2>Charts</h2>
        <p>All chart data comes through <Out to="https://ourworldindata.org">Our World in Data</Out> (CC BY 4.0). Each chart stop also lists the original source, such as the United Nations or the World Bank.</p>
      </section>

      <section>
        <h2>Everything cited</h2>
        {index.chapters.map((c) => {
          const list = data.sources.filter((s) => s.chapters.includes(c.n));
          return <List key={c.id} title={`${c.n}. ${c.title}`} color={c.color} sources={list} />;
        })}
        <List title="Maps" color="var(--muted)" sources={data.sources.filter((s) => s.map)} />
      </section>

      <section>
        <h2>Pictures</h2>
        <p>Every picture is in the public domain or under CC0 or CC BY. They were resized, and some were cropped. None was made with AI.</p>
        <details className="hs-doc-list">
          <summary><i style={{ background: 'var(--glow)' }} /><span>Picture credits</span><b>{data.pictures.length}</b></summary>
          <ul className="hs-sources">
            {data.pictures.map((p) => <li key={p.stop}><a href={href('human', [p.chapter, p.stop])}>{p.title}</a>: <Out to={p.url}>{p.credit}</Out>, {p.licence}</li>)}
          </ul>
        </details>
      </section>
    </div>
  );
}

function List({ title, color, sources }: { title: string; color: string; sources: SourceUse[] }) {
  return (
    <details className="hs-doc-list">
      <summary><i style={{ background: color }} /><span>{title}</span><b>{sources.length}</b></summary>
      <ol className="hs-sources">{sources.map((s) => <li key={s.id}><Out to={s.url}>{s.citation}</Out></li>)}</ol>
    </details>
  );
}
