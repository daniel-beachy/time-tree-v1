// Is every species in public/data/species.json tied to its own iNaturalist entry, and not to something else?
//   node scripts/check-photos.mjs         # lists the ones that aren't
//   node scripts/check-photos.mjs --fix   # looks those up again; no match means no photo
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inatFields, inatUrl, isMatch, matchTaxon } from './inat-match.mjs';
import { SPECIES } from './species.mjs';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/data/species.json');
const get = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`iNaturalist: HTTP ${r.status}`);
  await new Promise((f) => setTimeout(f, 1000)); // their limit is about one request a second
  return (await r.json()).results;
};

const species = JSON.parse(await fs.readFile(FILE, 'utf8'));
// species.json has TimeTree's names; the list the build searches with is ours.
const ours = new Map(SPECIES.map(([sci, common]) => [common, sci]));
const nameOf = (s) => ours.get(s.name) ?? s.sci;

const tied = species.filter((s) => s.inat), entry = new Map();
for (let i = 0; i < tied.length; i += 30) for (const t of await get(`https://api.inaturalist.org/v1/taxa/${tied.slice(i, i + 30).map((s) => s.inat).join(',')}`)) entry.set(t.id, t);

const wrong = tied.filter((s) => { const t = entry.get(s.inat); return !t || !(isMatch(nameOf(s), t.name) || isMatch(s.sci, t.name)); });
for (const s of wrong) console.log(`${s.name} (${s.sci}) shows ${entry.get(s.inat)?.name ?? 'an entry that is gone'}`);

if (process.argv.includes('--fix')) {
  for (const s of wrong) {
    const t = matchTaxon(nameOf(s), await get(inatUrl(nameOf(s)))), f = t && inatFields(t);
    Object.assign(s, { inat: f?.inatId ?? null, wiki: f?.wiki ?? null, photo: f?.photo?.url ?? null, photoCredit: f?.photo?.credit ?? null });
    if (f?.extinct) s.extinct = true; else delete s.extinct;
    console.log(`  ${s.name}: ${t ? `now ${t.name}` : 'no match, so no photo'}`);
  }
  if (wrong.length) await fs.writeFile(FILE, JSON.stringify(species));
}
console.log(`${tied.length} species with an entry, ${wrong.length} tied to something else${process.argv.includes('--fix') ? ' before this run' : ''}. Without a photo: ${species.filter((s) => !s.photo).map((s) => s.name).join(', ')}`);
process.exit(wrong.length && !process.argv.includes('--fix') ? 1 : 0);
