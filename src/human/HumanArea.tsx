import { useEffect, useState } from 'react';
import { Chapter } from './Chapter';
import { Landing } from './Landing';
import { LongScroll } from './LongScroll';
import { Sources } from './Sources';
import { loadIndex } from './lib/content';
import type { HumanIndex } from './lib/types';
import './human.css';

/** Entry point for the Human Story area: #/human, #/human/to-scale, #/human/sources, #/human/<chapter>, #/human/<chapter>/<stop>?d=1 */
export function HumanArea({ args, query }: { args: string[]; query: URLSearchParams }) {
  const [index, setIndex] = useState<HumanIndex | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { loadIndex().then(setIndex).catch((e) => setErr(String(e))); }, []);
  // Arriving at a chapter from elsewhere starts at its top; moving between stops inside one does not jump.
  // The long scroll finds its own place when the address names one.
  useEffect(() => { if (args[0] !== 'to-scale' || !query.get('at')) window.scrollTo(0, 0); }, [args[0]]); // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return <p className="error center" style={{ padding: 80 }}>Couldn't load Human Story: {err}</p>;
  if (!index) return <div className="center" style={{ padding: 80 }}><div className="spinner" /></div>;
  if (args[0] === 'to-scale') return <LongScroll index={index} at={query.get('at')} />;
  if (args[0] === 'sources') return <Sources index={index} />;
  const chapter = index.chapters.find((c) => c.id === args[0]);
  if (!chapter) return <Landing index={index} />;
  return <Chapter key={chapter.id} index={index} chapter={chapter} stopId={args[1]} deepOpen={query.get('d') === '1'} visit={query} />;
}
