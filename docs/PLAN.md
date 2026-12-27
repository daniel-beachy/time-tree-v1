# Human Story: build plan

A new area inside Deep Roots that teaches human history, from the first *Homo sapiens* about 300,000
years ago to today, through a world map that changes as you move through time.

Written 2026-11-12 in a Fable planning session with Dan. An Opus session should be able to build from
this without re-deciding anything. Where this plan says "verify", the fact came from memory and the
building or curating session must confirm it against a source before it ships.

"Human Story" is a working title. Dan can rename it; the route and folder names below stay.

## 1. What Dan asked for

- Learn human history in the most accessible way possible: all the history we never think about, and
  how scattered hunter-gatherers became one globally connected civilisation.
- Very visual: maps first, charts second, text third.
- Deep content that is not overwhelming at first glance.
- One global story. Regions can be explored separately later.
- Start at about 300,000 years ago as a short opening. The bulk is the last 12,000 years.
- The last 200 years get a factual overview that is mostly charts, but the World Wars and similar
  events are still covered properly.
- Scale is a supporting idea, not the organising one. Show how crammed recent history is, but lay the
  content out so it teaches well.
- It lives inside Deep Roots but should feel like its own area, more than another tab.
- Research and content curation are Opus work, not Fable work.

## 2. Decisions

| Topic | Decision | Reason |
|---|---|---|
| Home | Inside Deep Roots, in a self-contained `src/human/` folder with its own data under `public/data/human/` | Shares the shell and deploy; can be lifted into its own app later without untangling |
| Feel | Same layout and type as the rest of the app, but a warm earth palette and no starfield, switched on by `data-area="human"` on `<html>` | Dan wants it to feel separate without redesigning the app |
| Structure | Nine chapters, each a scroll of "stops". Not a ruler | Dan chose teaching over strict scale |
| Scale | A thin to-scale strip always on screen, plus one full-width version on the landing page | Keeps the "crammed at the end" point without letting it drive layout |
| Hero visual | A world map that changes with the active stop | Agreed with Dan |
| Units | Every date shows a calendar date or "years ago", plus generations. One setting switches which is primary | Dan wanted both |
| Start | About 300,000 years ago (earliest *Homo sapiens*). Not fire, not the chimp split | Fire is older than our species; the chimp split felt wrong to Dan |
| End | Today, with a lighter final chapter that is mostly charts | Agreed with Dan |
| Depth | Three levels: chapter intro, stop card, deep dive | "Deep but not overwhelming" |
| Content source | Hand-curated JSON and Markdown in the repo, written by Opus from cited sources, compiled and validated by a script | No API covers this; validation keeps unattended curation honest |
| Hosting | Unchanged: static on GitHub Pages. No new Worker endpoints | Everything is bundled or fetched from CORS-friendly APIs |
| Branch | Build on `human-story`. Merge to `main` (which deploys) only at a checkpoint Dan approves | The live site is on the portfolio; a half-built area should not appear there |
| Later, not in the core | Threads, region lens, "meanwhile" view, quiz hooks | Agreed cut for the first build; the data model carries their tags from day one |

## 3. Experience

### Routes

Hash routes, like the rest of the app (`src/lib/router.ts`).

- `#/human`: landing page.
- `#/human/<chapterId>`: a chapter.
- `#/human/<chapterId>/<stopId>`: the same chapter, scrolled to that stop.
- `?d=1` on a stop route opens its deep dive.

`App.tsx` currently waits for the species tree before rendering any view. The human area must render
without it.

### Landing page

- Short hero: what this is, in two sentences.
- The whole story to scale: one full-width horizontal bar of 300,000 years with the nine chapters as
  coloured bands. Chapters 3 to 9 together are the last 4% of it. A caption says so in years and in
  generations.
- Chapter grid: nine cards, each with number, title, date range, one line, and a small static map
  thumbnail.
- Sources and method link.

### Chapter page

- **Desktop (720 px and wider):** the map is sticky on the left, about 58% of the width and the full
  height under the top bar. Stop cards scroll in a column on the right.
- **Phone:** the map is sticky at the top at about 42svh. Stop cards scroll underneath.
- The stop nearest the middle of the card column is the active stop (IntersectionObserver). The map
  moves to that stop's map state with a 600 ms transition. With `prefers-reduced-motion`, it cuts.
- A year readout sits on the map: the active stop's date, the generations figure, and the estimated
  world population at that time.
- The chapter opens with an intro card (level 1) and ends with a "next chapter" card.
- A chapter rail (nine numbered chips) allows jumping between chapters.
- The to-scale strip is fixed at the right edge on desktop (vertical) and under the top bar on phone
  (horizontal, 6 px tall). It shows chapter bands, a marker for the active stop, and ticks for stops
  flagged `major`. Tapping it opens a small popover that lists the chapters with their true share of
  the 300,000 years.

### Stop card (level 2)

Title, date line, place, a 40 to 70 word blurb, an optional image with credit, a confidence badge when
the stop is `debated` or `uncertain`, and a "Go deeper" button when a deep dive exists.

### Deep dive (level 3)

A drawer (right side on desktop, full-screen sheet on phone) with 250 to 600 words under fixed
subheads: What happened, How we know, What's debated, Why it matters. Then numbered sources and
further reading links. Closing it returns to the same scroll position.

### Entrances from the existing app

- A seventh nav item, "Human Story", styled with the warm accent.
- A wide card on Home below the existing mode grid.
- A card at the "today" end of Deep Time: on that view's linear scale all 300,000 years is under half
  a pixel, and the card says so and links in.

## 4. Architecture

### Folders

```
content/human/            authored content (source of truth)
  chapters.json           the nine chapters
  stops/<nn>-<id>.json    one file per chapter: its stops, in order
  deep/<stopId>.md        deep dives
  sources.json            every cited source
  series/*.json           chart series
  map/*.geojson           hand-authored map layers (dispersal, routes, hominins, farming)
scripts/human/
  build-human.mjs         validates content, compiles to public/data/human/
  fetch-*.mjs             one script per external dataset (download, simplify, convert)
public/data/human/        generated; committed, like public/data today
public/img/human/         images copied into the repo
src/human/
  HumanArea.tsx           route switch for the area; sets data-area
  Landing.tsx, Chapter.tsx, StopCard.tsx, DeepDive.tsx, ScaleStrip.tsx, ChapterRail.tsx
  map/HumanMap.tsx        canvas + SVG overlay + zoom
  map/layers.ts           layer registry
  map/transition.ts       tweening between map states
  charts/SeriesChart.tsx  line and area charts
  lib/time.ts             date formatting and generations
  lib/content.ts          typed loaders for public/data/human/
  human.css               the area's theme and layout
```

`package.json` changes: add `topojson-client` (runtime), `topojson-server` and `topojson-simplify`
(dev). `build` becomes `node scripts/human/build-human.mjs && tsc -b && vite build`. Add
`check:human` to run only the validator.

### Time

- `Year` is a number. Positive is CE, negative is BCE (3200 BCE is `-3200`). There is no correction for
  the missing year zero; nothing here needs that precision.
- Display rule: older than 10,000 BCE shows as "about N years ago", rounded to two significant
  figures. Otherwise "3200 BCE" or "1450 CE".
- Generations: `(2026 - year) / GEN_YEARS`, rounded to two significant figures and prefixed "about".
  `GEN_YEARS = 27` (average human generation time over the last 250,000 years was about 26.9 years:
  Wang et al. 2023, *Science Advances*; verify).
- A preference `human:unit` (`date` or `generations`) picks which is shown large. Use `usePref` from
  `src/lib/store.ts`.

### Data model

```ts
type RegionId = 'africa' | 'sw-asia' | 'europe' | 's-asia' | 'e-asia' | 'se-asia-pacific'
              | 'n-america' | 'c-s-america' | 'global';
type ThemeId  = 'food' | 'settlement' | 'knowledge' | 'exchange' | 'technology' | 'power'
              | 'belief' | 'health' | 'art' | 'environment' | 'movement';

interface Chapter {
  id: string; n: number; title: string; subtitle: string;
  from: Year; to: Year;
  intro: string;              // level 1, at most 80 words
  color: string;              // band colour on the scale strip
  map: MapState;              // state shown for the intro card
  keyNumbers: { label: string; value: string; sources: string[] }[];   // 2 to 4
}

interface Stop {
  id: string; chapter: string;
  kind: 'event' | 'map' | 'chart' | 'artifact';
  title: string;
  year: Year; yearEnd?: Year;
  precision: 'exact' | 'circa' | 'range';
  dateNote?: string;          // e.g. "dates from 23,000 to 21,000 years ago are disputed"
  place?: { name: string; lat: number; lon: number };
  regions: RegionId[]; themes: ThemeId[];
  blurb: string;              // level 2, 40 to 70 words
  image?: { src: string; width: number; height: number; alt: string; caption: string; credit: string; licence: string; sourceUrl: string };
  map?: MapState;             // omitted: keep the previous stop's state
  chart?: { series: string[]; from?: Year; to?: Year; log?: boolean; note?: string };
  deep?: boolean;             // content/human/deep/<id>.md exists
  confidence: 'established' | 'debated' | 'uncertain';
  sources: string[];          // ids in sources.json, at least one
  links: { label: string; url: string }[];
  major?: boolean;            // tick on the scale strip
  checked?: string;           // date a separate verifier pass confirmed it; see section 7
}

interface MapState {
  year: Year;
  view: 'world' | RegionId | { center: [number, number]; zoom: number };
  layers: LayerId[];
  highlight?: { places?: string[]; routes?: string[]; polities?: string[] };
  labels?: { lat: number; lon: number; text: string }[];
}

interface Source {
  id: string; type: 'paper' | 'book' | 'dataset' | 'museum' | 'reference' | 'web';
  citation: string; url: string; accessed: string;
}

interface Series {
  id: string; title: string; unit: string;
  points: [Year, number][];
  sources: string[]; note?: string;   // e.g. "estimates before 1800 are rough"
}
```

### Map engine

- Projection: `d3.geoEqualEarth()`. Region views are presets of centre and zoom.
- Rendering: one `<canvas>` for filled and stroked geometry, redrawn on `requestAnimationFrame`, with
  an SVG overlay for labels, place markers and anything tappable. Device pixel ratio capped at 2.
- Interaction: `d3-zoom` for pan and pinch. A "reset view" button returns to the stop's view. A user
  pan or zoom is kept until the active stop changes.
- Layers are registered in `map/layers.ts`. Each has an id, a loader for its file, and a
  `draw(ctx, path, state)` function. Features carry `from` and `to` years; a layer draws only the
  features alive at `state.year`. Snapshot layers pick the latest snapshot at or before `state.year`.
- Transitions tween the view (centre and zoom) and cross-fade layers. The year readout counts between
  values.

| Layer id | Shows | Used in chapters |
|---|---|---|
| `land` | Modern land | all |
| `paleo` | Ice-age coastline and ice sheets at a few snapshots | 1, 2, 3 |
| `hominins` | Rough ranges of other human species, drawn as soft shapes and labelled approximate | 1, 2 |
| `dispersal` | Routes of *Homo sapiens* across the world with arrival dates; a route appears once `state.year` passes its date | 1, 2, 3 |
| `farming` | Independent centres of plant and animal domestication, with crops | 3 |
| `cities` | Cities as dots sized by estimated population | 4 to 9 |
| `polities` | States and empires at dated snapshots | 4 to 9 |
| `routes` | Trade and travel routes, each with a date range | 4 to 8 |
| `borders` | Modern country borders | 9 |

Section 6 says where each layer's data comes from.

### Look

Scoped under `[data-area="human"]`, overriding the variables in `src/index.css`:

| Variable | Value | Use |
|---|---|---|
| `--bg` | `#100c08` | page |
| `--bg2` | `#1a130c` | panels |
| `--text` | `#f3ead9` | text |
| `--muted` | `#a89a84` | secondary text |
| `--glow` | `#f0b35a` | primary accent (ochre) |
| `--glow2` | `#d9694a` | second accent (terracotta) |
| `--water` | `#0b1418` | map ocean |
| `--land` | `#2e261b` | map land |
| `--ice` | `#dfe9ee` | ice sheets, 70% opacity |

- The body gradient becomes a warm one and the starfield (`body::before`) is hidden.
- Chapter titles use a display serif, Fraunces, added to the existing Google Fonts link. Everything
  else stays Space Grotesk and JetBrains Mono.
- The app is dark only today. The human area stays dark only.
- The existing footer credits TimeTree. In the human area it is replaced with the area's own data and
  image credits.

### Performance and accessibility

- The area is lazy-loaded like the other views. Each chapter's stops and layers load when the chapter
  opens. Budget: under 400 KB gzipped to first render of a chapter, under 4 MB for all human data.
- The map is decorative to assistive technology; every stop's blurb must make sense without it.
  Images have real alt text. Stops are reachable by keyboard, and the deep dive traps focus while open.

## 5. Chapters and stops

Dan asked for the curation to follow one arc: from scattered hunter-gatherers to a connected world.
The list below is the starting curation. The curating session verifies every date, may replace up to
a fifth of the stops in a chapter if the evidence or balance calls for it, and records why in the
commit message. Aim for 10 to 14 stops per chapter and a deep dive on about a third of them.

### 1. Becoming human (300,000 to 70,000 years ago)

Earliest *Homo sapiens* at Jebel Irhoud · origins across Africa rather than one cradle (Omo Kibish,
Florisbad) · not alone: Neanderthals, Denisovans, *H. naledi*, *H. floresiensis* (map) · fire and
cooking, inherited from earlier humans · Middle Stone Age toolkits and long-distance obsidian · early
ventures beyond Africa (Misliya, Skhul and Qafzeh) · beads and ochre (Blombos, Bizmoune) · the
earliest known burial in Africa (Panga ya Saidi) · when did language begin? (an honest "we don't
know" stop) · the Toba eruption and how few of us there were · green Sahara cycles.

### 2. Across the world (70,000 to 12,000 years ago)

The main dispersal out of Africa · meeting the relatives: Neanderthal and Denisovan DNA in people
today · crossing the sea to Australia and New Guinea · the oldest figurative art (Sulawesi, Chauvet,
the Lion Man) and the oldest instruments (Hohle Fels flutes) · the last other humans disappear ·
needles, clothing and life in the cold · the Sunghir burials · the Last Glacial Maximum: ice, low
seas, Beringia, Doggerland, Sunda and Sahul (map) · dogs, the first domesticated animal · the first
pottery (China, Japan) · into the Americas (White Sands, Monte Verde, Clovis) · the megafauna
extinctions · the Natufians: settling down before farming · the Younger Dryas and the start of the
Holocene.

### 3. Settling down (10,000 to 3500 BCE)

Göbekli Tepe: monuments before farming · the Fertile Crescent package · farming invented
independently around the world (map: China, New Guinea, Mesoamerica, the Andes, Africa, eastern North
America) · Jericho and Çatalhöyük · what farming cost: health, work, disease, inequality · farmers
spread into Europe; milk drinking · rising seas drown Doggerland · the green Sahara ends · pottery,
weaving, beer and bread · copper smelting · the horse and the wheel · megaliths (Newgrange, early
Stonehenge).

### 4. First cities and writing (3500 to 1200 BCE)

Uruk, the first big city · writing invented for accounting, and invented again elsewhere (Egypt,
China, Mesoamerica) · Egypt unified; the Great Pyramid, while mammoths still lived on Wrangel Island ·
the Indus cities · Caral in Peru: cities without writing or pottery · bronze and the tin trade ·
Sargon and the first empire · the first law codes · Enheduanna, Gilgamesh and the first literature ·
Babylonian mathematics and astronomy · steppe migrations and the Indo-European languages · Shang
China · Minoans, Mycenaeans and the Uluburun shipwreck · Kerma and Nubia · the Lapita voyagers · the
Olmec · the alphabet · the Late Bronze Age collapse.

### 5. Empires and big ideas (1200 BCE to 500 CE)

Iron · Phoenicians and the spread of the alphabet · the Bantu expansion · the Persian Empire and its
roads · coinage · a burst of ideas across Eurasia: the Buddha, Confucius, the Hebrew prophets, the
Greek philosophers · Athenian democracy and Greek science · Alexander, Alexandria, and measuring the
Earth · Ashoka · Qin and Han China; paper · Rome: roads, law, concrete · the Silk Roads and the
monsoon trade · Teotihuacan, the Maya, and zero · Kush and Aksum · Christianity and Buddhism spread ·
Gupta India and the decimal system · plagues and the fall of Han and Western Rome.

### 6. A connected Old World (500 to 1450)

The Plague of Justinian · the rise of Islam and the caliphates · Baghdad's House of Wisdom; algebra ·
Tang and Song China: printing, gunpowder, the compass, paper money · Polynesian voyagers reach
Hawaii, Rapa Nui and Aotearoa, the last large lands settled · the Norse reach North America · Ghana
and Mali; Mansa Musa; Timbuktu · the Swahili coast and Great Zimbabwe · the Indian Ocean world:
Chola, Srivijaya, Angkor · the Maya collapse; Cahokia · universities · the Mongol Empire · the Black
Death · Zheng He's fleets · Tenochtitlan and the Inca · movable type in Korea and Gutenberg's press.

### 7. One world (1450 to 1750)

Sailing around Africa and across the Atlantic; the first circumnavigation · the Columbian Exchange ·
the Great Dying in the Americas · the fall of the Aztec and Inca empires · silver, Potosí and the
first global economy · the transatlantic slave trade · the Ottoman, Safavid, Mughal and Qing empires;
Tokugawa Japan · printing and the Reformation · the Scientific Revolution · joint-stock companies and
the first stock exchange · the Little Ice Age · Russia crosses Siberia · the Enlightenment begins.

### 8. The age of industry (1750 to 1914)

Coal and steam: why it started in Britain · the energy revolution (chart) · the American, French and
Haitian revolutions; independence in Latin America · abolition · vaccination, germ theory and
sanitation · railways, steamships and the telegraph · the Opium Wars and the Taiping Rebellion · the
Meiji Restoration · the British Raj and the Scramble for Africa · mass migration · Darwin; electricity;
the telephone; flight · votes for women; mass schooling · the first billion people.

### 9. The modern world (1914 to today)

Mostly charts, with full stops for the events that shaped it: the First World War · the 1918
influenza · the Russian Revolution and the Great Depression · the Second World War and the Holocaust ·
the atomic bomb · the United Nations and decolonisation (map) · the Cold War · revolution and famine
in China; independence and partition in India · fertiliser and the Green Revolution (chart) ·
antibiotics, vaccines and the end of smallpox (charts: life expectancy, child mortality) · from 2 to
8 billion people (chart) · poverty and literacy (charts) · space · computers and the internet
(chart) · a majority-urban world (chart) · energy, carbon dioxide and climate (charts) · a closing
card that returns to the to-scale strip.

## 6. Data sources

Licences were checked on 2026-11-12 against each source's own page or API. Items marked "unverified"
could not be confirmed and must be confirmed before use, or left out.

### Chosen sources

| Need | Source | Licence | Credit line |
|---|---|---|---|
| Base land and modern borders (`land`, `borders`) | `world-atlas` npm package (`land-50m`, `countries-110m`), from Natural Earth | Public domain | "Made with Natural Earth" |
| States and empires (`polities`) | Seshat Cliopatria, 3400 BCE to 2024 CE, about 1,600 polities with from and to years. `cliopatria.geojson.zip` in `github.com/Seshat-Global-History-Databank/cliopatria` (46 MB zip) | CC BY 4.0 | "Borders: Seshat Cliopatria (Bennett et al. 2025), CC BY 4.0, simplified" |
| Ice-age coastlines (`paleo`) | De Groeve et al. 2022 land and shelf rasters, every 500 years back to 26,000 years ago (Figshare collection 10.21942/uva.c.5754779) | CC BY 4.0 | "Coastlines: De Groeve et al. 2022, CC BY 4.0, simplified" |
| Ice sheets (`paleo`) | NADI-1 for North America (Dalton et al., Zenodo 8161764, shapefiles) and DATED-1 for Eurasia (Hughes et al. 2016, PANGAEA.848117) | CC BY 4.0 and CC BY 3.0 | "Ice: Dalton et al. NADI-1; Hughes et al. 2016 DATED-1; CC BY, simplified" |
| Cities (`cities`) | Reba, Reitsma and Seto 2016, city populations 3700 BCE to 2000 CE (Figshare 10.6084/m9.figshare.2059494) | CC BY 4.0 | "City populations: Reba, Reitsma & Seto 2016, CC BY 4.0" |
| Roman roads (part of `routes`) | Itiner-e (Zenodo 17122148) | CC BY 4.0 | "Roman roads: Itiner-e (de Soto et al. 2025), CC BY 4.0" |
| Charts | Our World in Data grapher CSVs: `https://ourworldindata.org/grapher/<slug>.csv`, with `.metadata.json` for the citation | CC BY 4.0, plus each underlying source's terms | Per chart, as its metadata gives it |
| Images | The Met Open Access API first (CC0 where `isPublicDomain` is true), then Wikimedia Commons | CC0, or per file | Creator, licence and link |
| "Read more" links | Wikipedia and Wikidata | Links only | None needed for a link |

### Hand-authored layers

No open dataset exists for these, so they are drawn by hand as small GeoJSON files in
`content/human/map/`, each feature citing its sources. Dates and locations are facts and can be
taken from the literature; shapes must be our own drawing, never traced from a published figure.

- **`dispersal`:** routes and arrival dates. Start from Bergström et al. 2021 (*Nature*,
  10.1038/s41586-021-03244-5), Groucutt et al. 2015, Clarkson et al. 2017 for Sahul, Potter et al.
  2018 and Bennett et al. 2021 for the Americas, and Wilmshurst et al. 2011 for East Polynesia.
- **`hominins`:** rough ranges of other human species, from recent reviews.
- **`farming`:** 10 to 15 centres of domestication with their crops and animals, from Larson et al.
  2014 (*PNAS*). That paper's figure is not openly licensed, so do not copy it.
- **`routes`:** Silk Roads, Indian Ocean monsoon routes, trans-Saharan routes, the Manila galleons,
  the Atlantic system, telegraph cables.

### Chart series

These grapher slugs all returned data on 2026-11-12:

| Series | Slug | Notes |
|---|---|---|
| World population, 10,000 BCE to now | `population` | Add `?csvType=filtered&country=~OWID_WRL` for World only |
| Population by region | `population-regions-with-projections` | |
| World GDP since year 1 | `global-gdp-over-the-long-run` | Maddison Project, CC BY 4.0 |
| Life expectancy | `life-expectancy` | World from 1770. One underlying source (Riley) is under JSTOR terms: unverified, so start the series where the open sources start |
| Urban share since 1950 | `share-of-population-urban` | UN data |
| Energy by source since 1800 | `global-primary-energy-by-source` | The Energy Institute's reuse terms are unverified. Until confirmed, bundle only the Smil portion |

Find and check slugs the same way for child mortality, literacy, extreme poverty, carbon dioxide
emissions, internet use and nuclear warheads.

### Do not use

- **historical-basemaps** (aourednik): GPL-3.0, which would pull derived files under the GPL.
- **HYDE 3.5** and OWID's `long-term-urban-population-region`: non-commercial licence. The older HYDE
  3.3 population data inside OWID's `population` series is CC BY and is fine.
- **Text from Wikipedia:** CC BY-SA, share-alike. Link to it; never paste or paraphrase closely.
- **British Museum images, World History Encyclopedia, OER Project, Seshat Equinox:** non-commercial.
  Link only.
- **Smithsonian Human Origins:** copyrighted. Link only.
- **OWTRAD and Chronas:** no licence.

### Data preparation

- Each external layer has one script in `scripts/human/` that downloads to a git-ignored
  `scripts/human/.cache/`, filters, simplifies and writes TopoJSON to `public/data/human/map/`.
  Outputs are committed, so CI never downloads anything.
- Simplify with `mapshaper` (add as a dev dependency). Targets: each paleo snapshot under 150 KB,
  each polity time slice under 200 KB, cities under 150 KB in total.
- `polities`: cut Cliopatria into time slices, about every 500 years before 1 CE, every 100 years
  to 1800, and at the years stops need afterwards. Keep polity name, from, to and Wikipedia link.
- `paleo`: four snapshots (20,000, 15,000, 12,000 and 8,000 years ago). Polygonise the De Groeve
  raster for each, then add the ice margins for the same time. This needs GDAL, which is not
  installed on Dan's Mac; `brew install gdal` is free. Antarctica and Greenland keep modern ice.
- `cities`: keep city, coordinates, year and population. The authors warn that the older estimates
  (Chandler) are rough; the sources page must say so.
- All credit lines above appear on the area's sources page and in the README.
## 7. Content rules

These rules are what make unattended curation trustworthy. The validator enforces the ones marked (v).

- **Voice:** plain and concrete, like the blurbs in `src/data/events.ts`. Define a term the first time
  it appears. No exclamation marks, no rhetorical questions, no dumbing down.
- **Lengths (v):** chapter intro at most 80 words; stop blurb 40 to 70 words; deep dive 250 to 600
  words under the four fixed subheads.
- **Sources (v):** every stop cites at least one source; every deep dive at least two that are
  independent of each other. Prefer review papers, university and museum pages, and standard
  reference works. Wikipedia may appear under links, never as a stop's only source.
- **Dates:** prehistoric dates are ranges, and `precision` and `dateNote` say so. Use the current
  mainstream estimate and mention a serious rival view under "What's debated".
- **Evidence and inference:** say how we know. Never state what people thought or felt as fact;
  describe the evidence (a burial, a healed injury, a flute) and what it suggests.
- **Balance (v):** from chapter 3 on, each chapter has stops in at least five of the eight regions.
  Avoid framing from one continent's point of view ("discovery", "the known world").
- **Hard subjects:** slavery, conquest, genocide, famine and war are described factually, with sourced
  figures given as ranges. No euphemism and no editorialising. Nothing about present-day party
  politics. Religions are described historically and respectfully. The story ends with data, not
  predictions.
- **Images (v):** only public domain, CC0 or CC BY, each with credit, licence and source URL.
  Copy them into `public/img/human/` as WebP, at most 1600 px wide and 200 KB. No AI-generated images.
- **Verification:** the session that writes a chapter never sets `checked`. A later, fresh session
  re-reads each stop against its sources, fixes or flags what does not hold, and sets `checked` to
  that day's date. A chapter is done when every stop has `checked`.

The validator (`build-human.mjs`) also checks: unique ids, every referenced source, series, layer,
route and place exists, coordinates are in range, years fall inside the chapter's range (with
`yearEnd` allowed to run past it), and every image file exists.

## 8. Who builds what

### Fable: the core (milestone 1)

The parts where design judgement decides whether the whole thing works. Everything here is built to a
standard Opus can copy.

1. **The area shell and its look:** `data-area` theming, nav and Home entrances, rendering without the
   species tree, landing page, chapter page layout on phone and desktop.
2. **The map engine:** projection, canvas and overlay rendering, the layer registry, time filtering,
   transitions, zoom and pan, region presets, phone performance.
3. **Scrolling that drives the map:** active-stop detection, deep links to a stop, the year readout.
4. **The to-scale strip** and the time and generations formatting.
5. **The content pipeline:** the types above, `build-human.mjs` with every validator rule, and the
   content folder layout.
6. **Stop card, deep dive drawer and the chart component.**
7. **Two exemplar chapters,** enough to prove every layer type and to set the pattern:
   chapter 2 (paleo, hominins and dispersal layers) and chapter 4 (cities, polities and routes
   layers), each with about five finished stops and one deep dive, written to the content rules.
   These ten stops are the model Opus follows; the rest of both chapters is Opus work.

Acceptance for milestone 1:

- `npm run build` passes, including the validator.
- `#/human`, `#/human/across-the-world` and `#/human/first-cities` work at 375 px and 1440 px wide.
- Scrolling a chapter moves the map to each stop's state, and a deep link lands on the right stop.
- The scale strip shows the right position and its popover lists the chapters.
- The rest of Deep Roots looks and behaves exactly as before.
- It is on the `human-story` branch, pushed, not merged.

### Opus: everything else

| Milestone | Work | Done when |
|---|---|---|
| 2. Map data | The `fetch-*.mjs` scripts for every external layer in section 6; hand-authored layers (dispersal, hominins, farming, routes) for all chapters | Every layer in section 4 draws for every chapter that uses it; total human data is under 4 MB |
| 3. Content | Chapters 1 to 9: stops, deep dives, sources, images. One chapter is one unit of work. Then the verifier pass | Validator passes; every stop has `checked`; each chapter has 10 to 14 stops and deep dives on about a third |
| 4. Charts | `fetch-series.mjs` for the series in section 6; chart stops in chapters 8 and 9; the population figure in the year readout | Every chart stop renders with its source line |
| 5. Finish | Sources and method page, README section, a repo `CLAUDE.md` (the repo has none; the playbook requires one, with the project note's path), phone and desktop pass over every chapter, performance budget check | Dan tries it on the branch; on his OK, merge to `main` and update the portfolio card |
| 6. Later | Threads (follow one theme across chapters), region lens, "meanwhile" view, quiz hooks | Separate decision with Dan |

Milestones 2 and 3 can start as soon as milestone 1 is pushed. Content for a chapter does not depend
on its map data: a stop's `map` can name layers before their files exist only if the validator is run
with `--allow-missing-layers`, which milestone 5 must not use.

## 9. Overnight and unattended runs

Dan wants scheduled overnight sessions that use full 5-hour windows, sharing the weekly limit with
his other projects' sessions. The rules live in the vault note "Usage Manager"; this section applies
them here.

- **How a run starts:** a one-time scheduled task fires just after a 5-hour window resets, reads the
  usage tool, and messages the working session to continue. This is the pattern already used for
  Boards on the Bridge. The task does no work itself.
- **Sharing:** the task sends nothing if weekly usage is at or over the stop line (90% through
  Thursday, 95% on Friday, 99% in the last stretch before the reset), or if the 5-hour window is
  already more than half used, which means another session is busy in it.
- **What is safe to run unattended:** milestone 1 after Dan says go; milestones 2 to 4 in full.
  Milestone 5's merge and anything touching the portfolio wait for Dan.
- **Rules for an unattended session:** work only on the `human-story` branch; commit and push after
  each finished unit (a layer, a chapter, a verifier pass) so a cut-off loses little; never merge to
  `main`; run the validator before each commit; if blocked, write the blocker under "Open threads" in
  the project note and move to the next unit.
- **Order of units for content nights:** chapters 3, 5, 6, 7, 1, 8, 9, then the unfinished parts of 2
  and 4, then the verifier pass in chapter order. Chapters 3 to 7 come first because they are the
  heart of what Dan wants to learn.
- **Model:** milestone 1 on Fable. Everything else on Opus.

## 10. What milestone 1 built, and where it differs from the plan above

Built on branch `human-story` (not merged to `main`): the content pipeline and validator, the map engine, the chapter page, the landing page, the deep-dive drawer, the to-scale strip, one chart component, the warm theme and the three entrances (nav item, Home card, Deep Time card). Chapters 2 and 4 each have six example stops and one deep dive; the other seven chapters show as "Being written".

Differences the next builder should know:

- **Years.** Positive is CE, negative is BCE. "N years ago" is stored as `2000 - N` (60,000 years ago is `-58000`). `src/human/lib/time.ts` formats anything before 10,000 BCE as "about N years ago".
- **Chapter `status`.** `chapters.json` has `status: draft | complete`. The validator only enforces 10 to 14 stops, region spread and `checked` sources on `complete` chapters, so set it when a chapter is finished.
- **`debate` field.** A stop may carry a one-sentence `debate` note, shown on the card under "What's in question".
- **Scale strip.** It is a horizontal bar under the map (and a large one on the landing page), not a vertical rail.
- **Labels** are drawn on the canvas in screen space, with overlap skipping. There are no HTML labels.
- **Draft map layers.** `content/human/map/paleo.geojson`, `hominins.geojson`, `dispersal.geojson`, `cities.geojson` and `routes.geojson` are hand-drawn seeds. Milestone 2 replaces `paleo` with the De Groeve and ice-sheet data (needs `brew install gdal`) and extends the others.
- **Polity slices** exist only for 3000 to 1200 BCE. Extend `YEARS` in `scripts/human/fetch-polities.mjs`.
- **Phone layout.** Below 760 px the top bar scrolls away inside Human Story so the map can stick to the top of the screen.
- **Nav.** With seven items, the nav hides its emoji icons between 761 and 1180 px.

Known rough edges left for milestone 2: map labels can still crowd each other near a highlighted place; the Sahul route stops short of Australia; images are not used yet (the card supports them); the chart component has only been used for world population.

### Friday run handoff (2026-11-13)

The scheduled night-1 job (2:15 AM Fri) failed to start: an API authentication error (403) ended it after a few seconds, with no work done. The Friday usage check-in ran the same units instead, on Opus, with up to three agents in separate worktrees, merged into `human-story`. **Committed locally only: not pushed.**

- **Map data:** polity slices now run 3000 BCE to 2000 CE (every 100 years from 1 CE to 1800, plus 1850, 1900, 1914, 1950, 2000). Total `public/data/human` is 2.8 MB, under the 4 MB budget.
- **Chapters drafted:** 1 (12 stops, 4 deep dives), 3 (14, 5), 5 (14, 5), 6 (14, 5), 7 (14, 4). All stay `draft`: `complete` needs every stop `checked`, which only the verifier pass sets. Content now has 80 stops and 235 sources; every DOI was checked against Crossref.
- **src/ change:** about 25 lines in `src/human/map/engine.ts` so the new `farming` layer (`content/human/map/farming.geojson`) draws.
- **Merges:** sources, cities and routes were merged by id. Tikal appeared in chapters 5 and 6 with different spans and now runs 600 BCE to 950 CE.
- **Choices where the plan was unclear:**
  - Chapter 1: Jebel Irhoud and Olorgesailie are older than the chapter's start, so they sit at -298000 and their `dateNote` gives the true ages. Pinnacle Point was added. No early dispersal lines were drawn, since they would show in later chapters too.
  - Chapter 3: millet and rice, maize and Mehrgarh stops were added for regional balance. "Pottery, weaving, beer and bread" is folded in, and Newgrange is left out because no dated source opened. The farming map stop is set at -2500.
  - Chapter 5: coinage is folded into Persia; Athens, Greek science and Alexandria are one stop; Roman law was dropped (no source opened).
  - Chapter 6: universities were dropped, and movable type and Gutenberg are folded into chinese-inventions.
  - Chapter 7: Russia crossing Siberia was dropped (no source opened), and the circumnavigation is folded into atlantic-crossing. The intro wording was changed so it doesn't clash with chapter 6's Norse and Polynesian stops.
- **For the verifier (weaker sourcing):**
  - Chapter 3: the -7000 start of the farming spread lines and the span for domestic forms.
  - Chapter 7: Met essays, the Pitt Tokugawa page and Parker 2008 were read only through search results. The Cajamarca date is given as 1532 to 1533.
  - Chapter 1: Florisbad's age rests on a university news page.
  - Many UNESCO, Met and Britannica pages blocked automated fetching.
- **Map gaps found:** the engine draws no `highlight.polities`, and the projection can't rotate, so the Polynesia stop uses the world view. *(Both fixed in the map polish below.)*
- **Not looked at in the browser:** chapters 1, 5, 6 and 7's map states.
- **Still to do (section 9 order):** chapters 8 and 9, finishing chapters 2 and 4, then the verifier pass.
- **Usage at handoff:** weekly 54%, 5-hour window 86%.

### Map polish (2026-11-13, Fable)

- **Named states stand out.** A stop's `map.highlight.polities` (names as they appear in the Cliopatria slice, case ignored) are drawn stronger with a light outline and always labelled; every other state steps back.
- **Fewer state names.** Beyond the highlighted ones, a map labels at most the seven largest states that are wide enough on screen (`MAX_POLITY_LABELS` in `engine.ts`).
- **Farming centres** have a stronger fill, and a fixed-size marker when the region is only a few pixels wide.
- **Pacific-centred maps.** A map state may set `centerLon` (a longitude) to put that meridian in the middle. The map cuts to it instead of gliding, because every layer is re-projected. Used by `polynesian-voyagers` (`centerLon: -160`). Region views (`REGION_BOX`) assume the default; use `{ center, zoom }` with `centerLon`.

Still owed from the spot check, for the verifier pass: chapter 5 lists Kush after the Silk Roads and Gupta before the Roman plagues; `zheng-he` and `around-africa` rest on one web source each; "Babur defeated the Lodi sultan by 1527" should say 1526; chapter 7 has no stop on an African kingdom.

### Charts for chapters 8 and 9 (2026-11-13, Fable)

Chapters 8 and 9 are told partly in numbers. The pattern is built and has three example stops in `content/human/stops/09-modern-world.json` (`two-to-eight-billion`, `living-longer`, `carbon-dioxide`). Copy their shape.

- **Two ways to show a chart.**
  - A stop with `"kind": "chart"` puts its chart in the sticky panel, over the map, while its card is being read. Use it when the numbers are the story (population, life expectancy, emissions).
  - Any other kind of stop may carry a `chart` too. It gets a small chart inside its card and the map stays. Use it when the place is the story and one line of numbers supports it.
  - Events with a place (the world wars, partition, the Moon landing) stay ordinary map stops. On a chart they appear as `marks`.
- **The `chart` field:** `{ "series": [ids], "from": year, "to": year, "title": "...", "marks": [{ "year", "yearEnd", "label" }], "note": "...", "log": false }`. The stop's `year` to `yearEnd` is what the lines are drawn solid up to; `from` and `to` set the axis.
- **Rules the validator enforces:** one to four series; all series in one chart share a unit (there is no second axis, so two measures means two stops); at most five marks, each label 26 characters or fewer; the stop must list every series' source in its `sources`.
- **Adding a series:** add an entry to `SERIES` in `scripts/human/fetch-series.mjs` (grapher slug, entity, column, label, unit, format, source id), add the source to `content/human/sources.json`, run `node scripts/human/fetch-series.mjs`, then `node scripts/human/build-human.mjs`. Write the blurb's figures from the fetched file, not from memory.
- **Formats:** `people`, `years`, `percent`, `tonnes`, `number`. A new kind of unit needs a case in `fmtValue` in `src/human/charts/TimeChart.tsx`.
- **Colours** are fixed in order (`CHART_COLORS`: amber, blue, red, violet) and passed the colour-blind checks on this background. The first series in a stop always gets amber, so keep the same order when two stops chart the same regions.
- **Licences.** Life expectancy starts at 1950 (UN estimates; the terms of the older Riley figures were not confirmed). CO₂ ends at 2024. Energy use is not fetched yet: only the Smil portion is cleared, so confirm the Energy Institute terms first. Check each new series' underlying sources on its Our World in Data page before fetching.
- **Series worth fetching for chapter 8 and 9** (not yet done): share of people living in cities, child mortality, literacy, share in extreme poverty, GDP per person (Maddison), primary energy use, number of democracies, internet users.
- **On a phone** the chart panel is short: the names at the ends of the lines and the standing readout are dropped, and the legend carries the names.

### Stop order (2026-11-13, Fable)

**Rule: within a chapter, stops run in order of the year they start (`year`). Scrolling down never moves time backward.** The validator now fails the build if a stop starts before the one above it.

- A stop that covers a span goes where it starts, even if most of what it describes comes later. Kush and Aksum (750 BCE to 350 CE) sits before Persia; a chart stop for 1950 to 2024 sits at 1950, before later events. Read such a stop as "from here on".
- Stops that start in the same year stay in the order the file gives, so the story order decides ties.
- Why not story order: the date readout, the generations count and the marker on the time strip all follow the active stop. With story order they jumped backward five times in the drafted chapters, which reads as a bug.
- If a stop reads badly where its start year puts it, change what it covers (split it, or narrow its span with a `dateNote`), not the rule. Narrowing a span is a research decision, so it belongs to the content pass.
- `map.year` is free: a span stop may show the map of any year it covers.

Applied on the same day: five stops moved (`first-pictures` in chapter 2, `farming-worldwide` and `cost-of-farming` in chapter 3, `kush-and-aksum`, `silk-roads-monsoon` and `plagues-and-falls` in chapter 5). No text was changed. This settles the chapter 5 order noted under the map polish.

### Fact-check pass (2026-11-13, Fable)

This replaces the one-paragraph "Verification" rule in section 7. The aim is that a stop marked `checked` has had every factual statement traced to a source by someone who did not write it.

**Who checks.** A fresh session that did not write the chapter. It works from the packet only, so it cannot lean on the writer's reasoning:

```bash
node scripts/human/verify-pack.mjs <chapter-id>
```

The packet has each stop's words (blurb, notes, deep dive), its dates, its source list and a `hash`. The checker does not read the handoff notes, the writer's transcript or other chapters first.

**What the checker does for each stop.**

1. Lists the claims: every date, number, name, place, "first / oldest / largest", and every statement that one thing caused another. At least 3 from the blurb and, for a deep dive, at least 4 (aim for one per paragraph).
2. For each claim, opens one of the stop's listed sources and finds the passage that supports it. A source counts only if it was opened and read in this pass. A search-result snippet does not count. For a paper, the abstract is enough only when the claim is in the abstract.
3. Gives a verdict: `supported`, `unsupported` (the source does not say it), `contradicted` (the source says otherwise), or `unreachable` (could not open the source).
4. Writes the record (below) with where in the source the support is: a section or page, or a quote of at most 15 words.

**What happens to a claim that fails.** The checker makes the smallest change that makes the stop true, then checks the new wording:

- wrong number, date or name: correct it from the source;
- stronger than the source ("the first", "caused"): soften it to what the source says;
- source could not be opened: find another source that can be opened and add it, or cut the sentence;
- sources disagree: set `confidence` to `debated` and say what is in question in `debate`.

It does not rewrite for style, add new material, or change a stop's scope. If a stop needs more than that, it leaves the stop unchecked with the failing verdicts in the record, which is the to-do list for the next content pass.

**The record.** One file per chapter, `content/human/checks/<chapter-id>.json`:

```json
{ "stops": { "mansa-musa": {
  "hash": "d84d8c91e7c6", "date": "2026-11-15",
  "claims": [
    { "in": "blurb", "text": "In 1324 Mansa Musa passed through Cairo on pilgrimage", "verdict": "supported",
      "source": "source-id", "evidence": "Section 'The hajj': gives 1324 and the stay in Cairo" }
  ] } } }
```

When every claim is `supported`, the checker sets the stop's `checked` to the record's date. When all stops in a chapter are checked, it sets the chapter's `status` to `complete`.

**What the validator enforces** for a stop with `checked` (`scripts/human/lib-check.mjs`): a record exists; its `hash` matches the stop's current words, so any later edit voids the check; dates agree; enough claims; every verdict is `supported`; every claim names one of the stop's sources and says where; every source the stop lists supports at least one claim (otherwise drop the source).

**Links.** Before and after a fact-check pass, run:

```bash
node scripts/human/check-links.mjs
```

It opens every source, image page and "learn more" link, and compares each DOI's Crossref record (first author, year, title) with our citation. "Blocked" means the site refuses scripts (UNESCO, Britannica and the Met all do): the checker opens those in a browser. First run, 2026-11-13: 386 links, 345 fine, 37 blocked, and three real problems, all fixed (a Wikipedia link to a page that does not exist, a shortened paper title, two Met links pointing at Spanish and German pages).

**Progress.** `node scripts/human/verify-pack.mjs --status` lists, per chapter, how many stops are checked, which have changed since their check, and which are flagged.

**Audit.** After a chapter is checked, Fable or Dan reads the records for two stops picked at random and opens the sources. If either fails, the chapter is checked again.

**Trial run (2026-11-13).** Fable checked `mansa-musa` to test the process; its record is the model to copy. Sixteen claims: fourteen held, one was reworded ("ruled by the Mamluk sultans" was true but in no listed source), and one is flagged, so the stop is not yet `checked`: the deep dive says the entourage numbers are "hard to verify", while its only source for them repeats them as fact. It needs a source that questions them. The trial added three rules:

- A source that only backs the picture gets a claim with `"in": "map"` or `"in": "chart"` saying what the picture shows.
- A gloss of an everyday term (what a hajj is, which modern country a place is in) is not a claim.
- A sentence that only says how sure we can be is not a claim. But a statement that something is doubted or debated is one: a source must show the doubt.

**Order.** Chapter by chapter, weakest sourcing first: 7, 5, 3, 1, 6, then 2, 4, 8, 9 once written. One chapter is one unit of work; commit after each.

### Arc review: stops to add, merge or move (2026-11-13, Fable)

A read of all nine chapters as one story, after 83 stops. This is the work list for the next content pass. Every date below is a pointer, not a fact: the writer confirms it from a source. The 10 to 14 stop limit stays.

**What works and should not change.** Chapters 1, 3 and 6 are balanced and well paced. Africa is present in every chapter. The "how we know" habit is consistent. Threads already run across chapters without being forced: the Sahara (chapters 1 and 3), sea crossings (Sahul, Polynesia, Zheng He, the Cape), pandemics (Rome, Justinian, the Black Death, the Great Dying), numbers and writing (bookkeeping, the alphabet, zero twice, algebra, printing).

**The three biggest gaps, in order.**

1. **China disappears for 8,000 years.** Between millet and rice (chapter 3) and Qin (221 BCE) there is no East Asian stop. Chapter 4 needs Shang China and the oracle bones.
2. **Chapter 7 is Europe's chapter.** Ten of its 14 stops are tagged Europe, and Africa appears only through the slave trade. It needs a stop on African states in their own right.
3. **Christianity has no stop**, and Buddhism's spread is two half-sentences. The plan listed "Christianity and Buddhism spread" for chapter 5 and it was lost.

**Chapter 2 (6 stops; add 5).**

- Add **dogs**, the first domesticated animal. It hands off to chapter 3.
- Add **the giant animals vanish** (megafauna extinctions). It is the first worldwide mark people left on nature, and chapter 9's carbon stop answers it.
- Add **the first pottery** (China and Japan, made by foragers). It corrects the idea that pots came with farming.
- Add **the Natufians**: settled villages before farming. Göbekli Tepe opens chapter 3 straight after.
- Add **the Younger Dryas and the start of the Holocene** as the closing stop.
- Fold needles and clothing into `ice-age-peak`, and the last Neanderthals into `meeting-the-relatives` (already there). Leave Sunghir out unless a stop is short.

**Chapter 4 (6 stops; add 7).**

- Add **Shang China and the oracle bones**.
- Add **the first empire and the first written laws** (Sargon, Ur-Nammu, Hammurabi) as one stop.
- Add **Enheduanna and Gilgamesh**: the first author we can name.
- Add **steppe herders and the Indo-European languages**. It follows `horse-and-wheel` and is a strong ancient-DNA story.
- Add **bronze, tin and the Uluburun ship** as one stop. It shows the trade web whose failure `bronze-age-collapse` then describes.
- Add **Kerma and Nubia**. `kush-and-aksum` picks it up in chapter 5.
- Add **the Lapita voyagers**. `polynesian-voyagers` picks it up in chapter 6.
- If a slot is left: **the Olmec**, if a sourced start date falls before 1200 BCE. Otherwise name them in `teotihuacan-maya`.
- Leave Babylonian mathematics and the alphabet out of this chapter. Chapter 5 has the alphabet.

**Chapter 5 (14 stops; one swap).**

- Replace `ashoka` with a wider stop, **faiths that crossed borders**, starting at Ashoka's edicts and running to about 400 CE: Buddhism to Sri Lanka, Central Asia and China; Christianity through the Roman world, Armenia and Aksum. Ashoka's remorse and edicts open it. It gets the deep dive Ashoka did not have.
- `fire-and-cooking` in chapter 1 and `kush-and-aksum` here show their start date but mostly describe other times. Each needs a `dateNote` saying so.

**Chapter 7 (14 stops; one merge, one addition).**

- Merge `around-africa` and `atlantic-crossing` into one stop, **sea routes join the oceans** (1488 to 1522). They are the same kind of event six years apart, and the chapter has four more stops on what followed in the Americas.
- Add **Songhai, Benin and Kongo** (about 1464 to 1591): states that traded with, resisted and corresponded with Europeans. It goes before `atlantic-slave-trade`.
- Fix from the spot check: Babur's victory over the Lodi sultan was in 1526.

**Chapter 8 (not written). A proposed 14.** Chart stops marked (chart).

1. Coal and steam in Britain
2. Burning buried sunshine (chart: `co2-world`, 1750 to 1914)
3. The Atlantic revolutions: North America, France, Latin America
4. Haiti and the long end of slavery (one stop: the Haitian Revolution through abolition in Brazil, 1888)
5. Vaccination, germs and clean water
6. The first billion people (chart: `world-population`, 1500 to 1914)
7. Railways, steamships and the telegraph (map with routes)
8. The Opium Wars and the Taiping war
9. Fifty million people on the move (mass migration; map)
10. Darwin. This stop links to the Tree of Life area of the app: it is where the two halves of Deep Roots meet.
11. The Meiji Restoration
12. Empire: the Raj and the Scramble for Africa (map; polity slices 1850, 1900 and 1914 exist, and an 1880 slice would show the change best). Its deep dive covers the famines in India and the Congo Free State.
13. Electricity, the telephone and flight
14. Votes for women and schools for all (small chart: literacy, if the series' licence is clear)

**Chapter 9 (3 chart stops exist). A proposed 14.**

1. The First World War, with the 1918 influenza in its deep dive (map: 1914 slice)
2. The Russian Revolution and the Great Depression
3. `two-to-eight-billion` (exists). Give it a deep dive on fertiliser and the Green Revolution: how eight billion are fed.
4. The Second World War and the Holocaust (deep dive)
5. The atomic bomb and the Cold War (one stop, 1945 to 1991)
6. Empires end: the United Nations, partition in India, decolonisation (map: 1950 and 2000 slices)
7. China: revolution, famine and reform
8. `living-longer` (exists). Antibiotics, vaccines and the end of smallpox belong in its deep dive.
9. `carbon-dioxide` (exists)
10. Into space
11. Fewer people in extreme poverty, more who can read (chart)
12. Computers and the internet (chart: share of people online)
13. A world of cities (chart: share living in cities; the halfway point came about 2007)
14. Eight billion: a short closing stop at 2022 that points back to the time strip on the landing page.

Because stops run in start-date order, a chart stop's `year` should be the turning point it describes (2007 for cities, about 1990 for the internet), not the first year on its axis. The axis is set by `chart.from`.

**Smaller notes.**

- Chapter 7 has three stops that start in 1492. That is correct, and they read well in the present order.
- Deep dives sit at about a third of stops everywhere except chapters 2, 4 and 9. Each new batch should bring those up.
- South Asia and the Americas have the fewest stops overall (15 and 23 of 83). The additions above add two for East Asia, one for the Pacific and three for Africa; when a choice is otherwise even, prefer South Asia or the Americas.

### Content pass 1 (2026-11-13, Opus)

Worked from the arc review above. Both chapters stay `draft` until the fact-check pass.

- **Chapter 4 (6 → 13 stops):** added `steppe-herders` (deep dive), `kerma`, `sargon-and-enheduanna` (deep dive), `hammurabi-laws`, `lapita-voyagers`, `uluburun`, `shang-oracle-bones`. Kerma was added to the cities layer.
- **Chapter 2 (6 → 11 stops):** added `giant-animals-vanish`, `first-dogs`, `first-pottery`, `ice-age-ends`, `natufians`.
- **Left out, and why:** Ur-Namma's laws and Gilgamesh (no source could be opened; the British Museum and Penn Museum refuse scripts); the Olmec (outside chapter 4's dates); the Natufian stop says nothing about permanent villages, because its one source describes a single building. Sunghir and needles were not added.
- **Choices:** Sargon and Enheduanna are one stop, since one source covers both and her post was his policy. `steppe-herders` starts at 3000 BCE (widest extent), with a `dateNote` giving 3300 BCE. `giant-animals-vanish` sits at 50,000 years ago with a `dateNote`, because the extinctions have no single date.
- **Sources:** 21 added; every new DOI matches Crossref. All claims were written from abstracts or full text read in this session (Europe PMC, open journal pages, Archaeology Magazine, ETCSL, the Louvre, Yale Avalon).
- **For the fact-check pass:** `kerma`, `uluburun` and `shang-oracle-bones` each rest on one source. `first-dogs` is `debated` (one genetic study's inference).
- **Display quirk (for Fable):** a span from before 10,000 BCE to after it reads "about 20,000 years ago to 9,800 BCE" (`first-pottery`). The readout should use one style for both ends.
- **Still to do from the arc review:** chapters 8 and 9, the chapter 5 swap (faiths that crossed borders), the chapter 7 merge and the Songhai, Benin and Kongo stop, then the fact-check pass. Deep dives: chapter 2 has 1 of 11, chapter 4 has 3 of 13.

### Content pass 2: chapter 8 (2026-11-14, Opus)

Chapter 8 is drafted: 13 stops, 1 deep dive (`vaccines-and-germs`), 15 new sources. It stays `draft` until the fact-check pass.

- **Stops, in order:** `buried-sunshine` (chart, CO₂ 1750 to 1914), `atlantic-revolutions`, `haitian-revolution`, `vaccines-and-germs`, `first-billion` (chart, population 1700 to 1914), `learning-to-read`, `opium-and-taiping`, `mass-migration`, `meiji-japan`, `darwin-origin`, `steamships`, `scramble-for-africa`, `first-flight`.
- **Changes from the arc review's list of 14:** "Coal and steam" and "Burning buried sunshine" are one chart stop (one source covers both). Electricity and the telephone, votes for women, and the abolition of slavery after Haiti (Britain 1833, Brazil 1888) were left out: every source page tried for them refused scripts (Smithsonian, UK Parliament, NZ History, the Brazilian government). Railways and the telegraph are not covered; `steamships` carries that theme.
- **Map-only claims:** `scramble-for-africa` rests on the Cliopatria slices (independent African states in 1850; only Ethiopia and Liberia in 1914). Its record in the fact-check pass should use `"in": "map"` claims.
- **For the fact-check pass:** most stops rest on one source. `haitian-revolution` uses a museum-network page that says Louverture "led" the 1791 uprising; historians usually say he rose to lead it soon after, so the blurb says "their leader". `opium-and-taiping` gives the death toll as "over 20 million" from one paper; other estimates run higher.
- **Deep dives:** chapter 8 needs about three more. `haitian-revolution`, `scramble-for-africa` and `darwin-origin` are the best candidates once each has a second source.
- **Next:** chapter 9 (11 stops to add to the 3 chart stops, from the arc review's list), the chapter 5 swap, the chapter 7 merge and the Songhai, Benin and Kongo stop, then the fact-check pass.

### Content pass 3: chapter 9 (2026-11-15, Fable)

The run was asked to work on Opus. A session cannot change its own model (the switch tool refuses it), so this pass ran on Fable 5.2 and its commits are signed that way. The keep-awake tool was not available either. Units a, b and c are finished, and part of d. Content now has 119 stops, 40 deep dives, 329 sources and 9 chart series. Every chapter stays `draft`.

- **Chapter 9 (3 → 14 stops, 5 deep dives).** In order: `first-world-war` (deep dive, with the 1918 influenza), `revolution-and-depression`, `two-to-eight-billion` (now with a deep dive on fertiliser and the Green Revolution), `second-world-war` (deep dive on the Holocaust), `bomb-and-cold-war`, `empires-end`, `china-revolution-famine-reform` (deep dive), `living-longer` (now with a deep dive on antibiotics, vaccines and smallpox), `carbon-dioxide`, `into-space`, `the-web-and-the-internet` (chart), `less-poverty-more-reading` (chart), `world-of-cities` (chart), `eight-billion`.
- **Chapter 7 (still 14 stops).** `around-africa` and `atlantic-crossing` are merged into `sea-routes-join-the-oceans` (1488 to 1522), written only from the two old stops' sources. `songhai-benin-kongo` (1468 to 1591) is new and sits before `atlantic-slave-trade`. Babur's defeat of Ibrahim Lodi is dated 1526 from a V&A page. Benin City and Mbanza Kongo were added to the cities layer.
- **Chapter 5 (still 14 stops).** `ashoka` is replaced by `faiths-cross-borders` (262 BCE to 395 CE) with a deep dive. `kush-and-aksum` and `fire-and-cooking` (chapter 1) have `dateNote`s saying which part of their span they mostly describe.
- **Extra deep dives (unit d).** `haitian-revolution` and `darwin-origin` in chapter 8, each with a second source, and `first-dogs`, `reaching-sahul`, `meeting-the-relatives` and `first-pictures` in chapter 2 (the last two written from their papers' abstracts only). Chapter 8 now has 3 of 13, chapter 2 has 5 of 11.
- **New chart series** (in `scripts/human/fetch-series.mjs`; all three are percentages and share the unit "% of people"):
  - `internet-world`: grapher `share-of-individuals-using-the-internet`. ITU figures through the World Bank's World Development Indicators (CC BY 4.0). World totals start in 2005.
  - `urban-world`: grapher `share-of-population-urban`. UN World Urbanization Prospects 2025 (CC BY 3.0 IGO).
  - `extreme-poverty-world`: grapher `share-of-population-in-extreme-poverty`. World Bank Poverty and Inequality Platform (CC BY 4.0), at $3 a day in 2021 prices. Kept from 1990 to 2024, because later years are projections.
  - Not added: a literacy series. Its recent figures come from the UNESCO Institute for Statistics under a share-alike licence, and the older figures jump between sources (41.9% in 1940, 36.0% in 1950). The stop gives two literacy figures in words from the OWID article instead, and its chart shows poverty only.
- **Choices where the plan was unclear.**
  - Stop order follows start years, so the web stop (1989) comes before the poverty stop (1990), the other way round from the arc review's list.
  - `revolution-and-depression` ends in 1933 (Hitler takes power). It and `first-world-war` show the 1914 map; there is no slice between 1914 and 1950. `second-world-war` shows modern borders with four place labels for the same reason.
  - `empires-end` covers 1945 to 1960 and shows the 1950 map; `eight-billion` shows the 2000 map, so the two can be compared. The partition of India has one sentence, not a stop of its own.
  - The Cold War is one stop with the bomb, as planned. It names no crises (Berlin, Korea, Cuba, Vietnam).
  - `the-web-and-the-internet` covers the web and the share of people online. It says nothing about computers before 1989 or about ARPANET: the Internet Society's history page refuses scripts.
  - `songhai-benin-kongo` starts in 1468, the date its source gives for Sunni Ali taking Timbuktu and Gao (the arc review said "about 1464").
  - `faiths-cross-borders` leaves out Armenia and Aksum: no source for either conversion could be opened in this run (UNESCO, the Met, Encyclopaedia Iranica and the Oxford encyclopedias all refuse scripts). `kush-and-aksum` still carries Ezana's conversion.
  - `world-of-cities` keeps 2007 as its year but says in the blurb that the date depends on the definition of "urban", as OWID's article explains.
- **Left out, and why.** A deep dive for `scramble-for-africa` (no second source opened; the State Department has no page on the Berlin Conference). Deep dives for chapter 4 (budget). Gagarin's exact date: the NASA page read gives only "April 1961". The word "genocide" and its origin, the Nuremberg trials by name, and Armenia's conversion were all left out for want of an opened source.
- **For the fact-check pass (weaker sourcing).**
  - `songhai-benin-kongo`: the Songhai dates rest on South African History Online, an educational site, and on a Library of Congress exhibition page. The Kongo sentence rests on one paper's abstract (Heywood 2009). Benin rests on one paper about the metal of the Benin Bronzes.
  - `second-world-war`: the range "55 to 65 million" joins two museum pages (USHMM: 55 million; National Army Museum: over 65 million). Neither gives a range itself.
  - `china-revolution-famine-reform`: the famine's cause and the reform dates rest on one author (Smil 1999). The stop is `debated` for the death toll.
  - `empires-end`: partition rests on the abstract of one demographic paper about the Punjab. "With great loss of life" is a summary of it, not a quotation.
  - `first-world-war` and both of its deep-dive halves lean on one museum encyclopedia (USHMM) for the war itself. The 1914-1918-online encyclopedia would be the better source, but it sits behind a bot check.
  - `bomb-and-cold-war`: "over 60,000 warheads by 1986" is the world total from OWID, not the two superpowers' alone.
  - `haitian-revolution`: the two sources disagree on whether Louverture led the 1791 rising or was one of its leaders; the deep dive says so.
  - `darwin-origin`: the blurb's "booksellers had already ordered more than that" matches Freeman; the deep dive explains the common mistake that every copy sold on the first day.
  - `faiths-cross-borders`: the Ashoka material comes from one translator's edition (Dhammika 1994). The old stop's sources (`met-mauryan`, `columbia-asoka-edicts`, `unesco-sanchi`, `yelle-2022`) are no longer cited by any stop.
  - Several State Department "Milestones" pages are used. The site marks the series as retired and no longer maintained.
- **Not looked at in the browser.** Starting the preview server needs an approval nobody was there to give. Every new map state and the three new charts pass the validator but have not been seen. Worth a look: the zoom on `first-world-war`, `songhai-benin-kongo` and `faiths-cross-borders`, the labels on `second-world-war`, and the internet chart, whose line starts 20 years into its axis.
- **Checks.** `build-human.mjs`, `npm run build` and `check-links.mjs --dois` passed before every commit; all 183 DOI and link checks were fine on the last run. No changes under `src/`.
- **Next.** The fact-check pass, in the order given above (7, 5, 3, 1, 6, then 2, 4, 8, 9). After it, the remaining deep dives (chapter 4, `scramble-for-africa`) and a look at the new maps.
- **Usage at handoff:** 5-hour window 81% at the last reading, weekly (all models) 61%.

### Map and chart fixes (2026-12-05, Opus)

- Border slices for 1925 and 1938 were added (`fetch-polities.mjs`). `revolution-and-depression` now shows the 1925 map (Soviet Union, Weimar Republic, United States) and `second-world-war` the 1938 map (Nazi Germany and the Empire of Japan highlighted). Map data is now 3.1 MB.
- `TimeChart` takes its axis from `chart.from` and `chart.to` when they reach past the data, so the internet chart's 1989 and 1993 marks now show. Its title no longer says "2005 to 2025".
- A span that starts before 10,000 BCE reads in "years ago" at both ends ("about 20,000 to 11,800 years ago").
- Looked at in the browser: every chapter 9 map and chart, `songhai-benin-kongo`, `faiths-cross-borders`, `empires-end`. No console errors.

### Fact-check pass: chapter 7 (2026-12-05, Opus)

10 of 14 stops are `checked`; records are in `content/human/checks/one-world.json`, including records for the four that are not.

- **Fixed while checking:** `tokugawa-and-qing` no longer gives 1603 (no openable source; it now says Ieyasu won at Sekigahara in 1600 and founded the shogunate, from Columbia's Asia for Educators, which replaces the Pittsburgh page that refuses every visitor). `met-qing-courtiers` dropped (it supported nothing). `great-dying`: "some 56 million people" removed (the Koch abstract gives 90 percent of 60.5 million and 55.8 million *hectares*; the number had been confused); "half or more" of the CO₂ drop is now "about half to two-thirds" (47–67 percent). `atlantic-slave-trade`: the 9-to-20-percent mortality range and an unsourced caution about Nunn were cut; the 12 percent now reads as the database sample. `potosi-silver`: the claim that the mita expanded an older Andean draft was replaced by what Lane says (Toledo transformed Potosí), and an unsourced hedge was cut.
- **Not checked, and what each needs:**
  - `columbian-exchange` and `great-dying` rest on Nunn & Qian (2010), whose full text could not be opened (Cloudflare on aeaweb.org; a firewall on Harvard's repository). Either a person downloads the PDF, or the claims move to other sources. `columbian-exchange` also says the galleons sailed "each year from 1565", which no listed source says.
  - `printing-and-reformation`: Luther's 1517 theses rest only on the Pitts exhibit, which has moved (URL updated) and could not be opened. Needs another source for the date.
  - `fall-of-aztec-and-inca`: the AHA page is behind a bot check, and the Mariners' Museum page puts Cajamarca in November 1531, not 1532. Needs a better source for both halves.
- **Method notes for the next chapters.** The browser pane reads pages that refuse scripts (the Met, the University of London Press reader, the SlaveVoyages estimates table), using in-page text search so only the relevant passages are returned. OpenAlex (`api.openalex.org/works/doi:<doi>`) gives abstracts that Crossref lacks for paywalled papers (Nunn 2008, Dittmar 2011, Dell 2010, Koch 2019, and most of Parker 2008). Sites behind a Cloudflare or OUP bot check (aeaweb.org PDFs, academic.oup.com, historians.org) cannot be opened, and the checker must not try to get past them.
- **Process note.** The protocol asks for a session that did not write the chapter. This session did not write chapter 7 but had read the handoff notes, which list where its sourcing is weak.
- **Cost.** This chapter, plus the map and chart fixes above, took about 40 percent of a 5-hour window and 5 percent of the weekly limit.

### Fact-check pass: chapter 5 (2026-12-07, Opus)

All 14 stops are `checked`, so the chapter's `status` is now `complete`. Records are in `content/human/checks/empires-and-ideas.json`.

- **Fixed while checking:**
  - Wrong against the source: `persian-empire` put Salamis and Plataea in 480 and 479 (the Met essay gives 479 for Salamis), so it now says the defeats came after Xerxes invaded in 480. `plagues-and-falls` said recent estimates of Antonine mortality were 10–20 percent; Harper gives 10–30 for recent estimates (10–20 is only his own). `age-of-ideas` said Confucius came from Lu (the SEP says he was born in Zou and served in Lu), translated ren as kindness (SEP: benevolence), put the Buddha's death "around 400" (SEP: 405), started the period at 600 BCE (Baumard: 500), and called the middle path one between pleasure and self-denial (the SEP describes a path between two views). `teotihuacan-maya` said many compounds had been excavated (the Met says about thirty of 2,000 or more).
  - Stronger than the source, now softened: "Indus valley" (Met: northwestern India), Lydian coins "shortly before" Cyrus (about a century), "within about a decade", "a larger language tree" (Koile used a new migration model with about as many languages), herders and "married into", ancient DNA "scarce", the Bantu expansion as one of history's largest movements (now Africa's), Kush iron "on a large scale", Eratosthenes using "shadows", Cleisthenes giving the council "more say", Gupta "monasteries" and Aryabhata "near the capital", Teotihuacan's "grand plan" (the Met says a master plan is debated), the Long Count "inherited from the Gulf Coast", ships "back within a year", Pliny's figure as a "moral complaint", and the Silk Roads linking these lands "for the first time".
  - Unsourced, cut or replaced: Swahili/Zulu/Shona/Kikongo; Kashgar, Samarkand and Parthia in the Silk Roads text; horses carried east by merchants (the Han seized them by conquest); "simpler paper existed earlier"; "women and enslaved people had none" (now "most adults, many of them enslaved, had no say", from a new `britannica-democracy` source); "billions" of believers (now that Christianity and Islam grew partly from these traditions, from Baumard); the claims about Herodotus's army sizes and modern balancing of Greek sources; the reason Teotihuacan population estimates differ; the debate over Teotihuacan's power over the Maya. `roman-empire` had no source for 27 BCE; `met-roman-empire` was added, and "circled the Mediterranean" became "from Britain to Egypt and Syria" (EurekAlert).
  - The chapter intro was softened to match: "Great empires rose" instead of "larger than anything before them", no "billions", and Bantu speakers spread "across central, eastern and southern Africa" instead of "half a continent".
- **Method notes.** Curl opened the Met and UNESCO pages this time (it did not for chapter 7). Britannica, Macquarie and PMC article pages refused scripts and were read in the browser pane. Europe PMC's full-text XML often timed out; the PMC page in the browser worked instead. Mullins 2018 is read from its open preprint (osf.io/r9czx). Two PDFs (Harper 2016, the Bakhshālī response) needed tricks: Harper's text layer is shifted by 29 characters and decodes cleanly; the Bakhshālī PDF opens in the journal's pdf.js viewer, whose text can be read in-page. The University of Alberta journal showed a bot-check page that cleared on its own; nothing was bypassed.
- **Cost.** About 50 percent of a 5-hour window; the weekly limit stood at 59 percent at the end (the starting figure was not noted).

### Fact-check pass: chapter 3 (2026-12-14 to 15, Opus)

13 of 14 stops are `checked`; records are in `content/human/checks/settling-down.json`, including one for `copper-smelting`, which is not checked.

- **Fixed while checking:**
  - Unsupported, cut or replaced: `jericho-catalhoyuk` gave a wall 3.6 m high, a tower 8.2 m high with 22 steps and 1,000 tonnes, building dates of 8300 to 7800 BCE, population estimates of 3,000–4,000 (Kenyon) and 400–900 (Bar-Yosef), and the tower-inside-the-wall argument. All of it rested on Bar-Yosef 1986, which cannot be opened. The stop now says walls and a tower "more than 8 metres high" around 8300 BCE, with Kenyon's fortification view, Bar-Yosef's flood barriers, and a communal or ritual reading. These come from two new sources, `wang-jericho-2023` (open, Scientific Reports, which gives "over 8.5 m") and `unesco-jericho`; `bar-yosef-1986` was dropped from the stop. Çatalhöyük's "town, proto-city or very large village" now cites UNESCO and Larsen's "protocity". `goebekli-tepe`: near Şanlıurfa (now the Germuş mountains, as UNESCO and Dietrich say), "radiocarbon dates place the oldest enclosures before the first domesticated crops" (now: no domesticates found, plant remains all wild), the newspapers' "first temple", Banning's comparison with Çatalhöyük, and the excavators' reply were all cut or replaced. `farming-worldwide`: the closing claim that each region's own crops shaped the rest of history was cut, along with the list of crops that "still feed the world" (now sorghum and millet, from Winchell). `farmers-into-europe`: "Not every researcher is convinced" was cut.
  - Wrong against the source: bananas in mounds at Kuk "by about 5000 BCE" (Denham: 6950–6440 cal BP, so 5000 to 4500 BCE); the Jiahu drink "by about 7000 BCE" (McGovern: the seventh millennium BCE; the earliest subperiod is 7000–6600); "mostly gazelle" (Dietrich: gazelle, aurochs and wild ass); the Chad desert "by about 700 BCE" (Kröpelin: 2700 cal BP, now 750 BCE); eastern North America "long thought" to have borrowed its crops (Smith: only recently questioned).
  - Stronger than the source, now softened: Mehrgarh's "oldest known dentistry" and title "the first dentists" (Coppa says an early tradition; older dental work has since been reported elsewhere), "at the foot of the hills" and "humped cattle"; "Farming in the Americas began with squash" (now "one of the first crops"); "at about the time their neighbours began cultivating wild cereals" (now the region where wheat was later domesticated); the earliest farmers "had no contact with the others" (now: regions far apart and cut off, Larson); Bar-Yosef's wall "built in stages against floods and mudflows"; Botai and the first wagons "at about the same time" (Bakker says only that Europe and Mesopotamia were contemporary, so the date note now names Funnel Beaker and Late Uruk); the Kohler hedge and the "clearest case" of migration.
  - `farming-worldwide` now also lists `zeder-2008`, for wheat and goats in southwest Asia.
  - The chapter intro was softened to match: farming began "independently of one another" instead of "with no contact between them", and "Farming let populations grow fast" instead of "fed far more people from the same land".
- **Not checked, and what it needs:** `copper-smelting` rests on Radivojević et al. 2010 for the Belovode slag, its date of about 5000 BCE, native copper beads, Balkan cast tools and the multiple-invention view. ScienceDirect refuses the browser pane, and the UCL Discovery copy has been removed. It needs an openable source (Radivojević's later open papers in Starinar, or the 2021 Belovode chapter), or a person to download the paper. The Roberts claims are supported.
- **Method notes.** PMC article pages open with curl when fetched one at a time; a burst of parallel requests brought up a reCAPTCHA page, which cleared after a pause. Nothing was bypassed. Europe PMC's REST API returned 500 errors or timed out, so PubMed's E-utilities (`esearch` by DOI, then `efetch` with `rettype=abstract`) gave the Mummert, Coppa and Bocquet-Appel abstracts. UNESCO pages show "Just a moment" to curl but open in the browser pane. Cambridge's open PDFs (Dietrich 2012, Walker 2020) download with curl. Bar-Yosef 1986 (journals.uchicago.edu) is behind a Cloudflare check that did not clear, and was not pursued. deMenocal 2000's abstract comes from Caltech's repository record. A short Python script that runs each replacement only when the old text occurs exactly once kept the edits safe.
- **Cost.** Weekly usage was 72 percent at the start (2026-12-14) and 79 percent when the checking and edits were done that night. It read 99 percent at the end, after a break on 2026-12-15 in which other sessions also ran, so the chapter itself cost about 8 percent of the weekly limit. The 5-hour window went from 37 to 92 percent during the checking.

### D2: open threads in chapters 3 and 5 closed (2026-12-26, Opus)

Chapter 3 is now `complete` (14 of 14), and chapter 5 stays `complete` under new hashes.

- **`copper-smelting`** rests on Radivojević 2015 (Cambridge Archaeological Journal, open), which replaces the 2010 paper nobody could open, and on the Roberts abstract. The claims about hammered beads and about metal as far-travelling prized goods were cut: no source that opens says them. The stop now says "among the earliest evidence", since Radivojević calls the slag the earliest recorded and Roberts puts the invention earlier, in southwest Asia.
- **`persian-empire`**: "When Cyrus took Babylon, he ended the exile" is now "After Cyrus took Babylon, he allowed the Judeans held captive there to go home and to rebuild their temple in Jerusalem", from Dandamayev's article in Encyclopædia Iranica. "Many returned" was cut.
- **`teotihuacan-maya`**: the city is "about 50 kilometres northeast of where Mexico City stands today" (UNESCO); "fire destroyed much of the city centre" is now burned buildings and smashed sculptures in the ceremonial centre (Buckley 2023, Radiocarbon). Under "What's debated" there is one new sentence: a 2025 study of six burned buildings dates their last fires to about 400 to 500 CE.
- Claims in these stops that weren't reworded keep their earlier evidence. The Met and Macquarie pages behind some of them don't open from the cloud, so they were not read again.
- **Sources removed** because nothing uses them: `bar-yosef-1986`, `met-mauryan`, `columbia-asoka-edicts`, `unesco-sanchi`, `yelle-2022`, `met-qing-courtiers`, `pitt-tokugawa`, `radivojevic-2010`. **Kept although no stop cites them:** six that map layers cite (`sutikna-2016`, `hublin-2020`, `pitulko-2004`, `degroeve-2022`, `dalton-2023`, `hughes-2016`), `reba-2016` (the city data, CC BY) and `wang-2023` (the 27-year generation).

**Audit of chapter 5.** The chapter 5 wordings above were listed in the cruise queue. For the audit, stops were drawn at random (skipping the two just edited and any whose sources don't open from the cloud), and the sources of `bantu-expansion` (16 claims, 4 sources) and `faiths-cross-borders` (14 claims, 6 sources) were opened again. Both pass: every key date, number and quotation is in the source named. It was done by a session that had not checked those stops. Stops that rest only on the Met or Britannica could not be audited from here.

### D3: the five flagged stops (2026-12-26, Opus)

All five are `checked`. Chapter 7 is `complete` (14 of 14), and `mansa-musa` is the first checked stop of chapter 6.

- **Nunn & Qian 2010 opens after all**: Harvard's repository serves the published PDF to a plain request at `dash.harvard.edu/server/api/core/bitstreams/7312037d-1804-6bd4-e053-0100007fdf3b/content`. `columbian-exchange` and `great-dying` were checked against it.
- **`columbian-exchange`**: wheat and rice are no longer listed among crops sent to the Americas (the paper names sugar, coffee, soybeans, oranges and bananas). "Each year from 1565" is now Manila's founding in 1571. The claim about top potato consumers was replaced by the paper's cassava and Lesotho examples. The potato's effect now shows both published estimates, an eighth (2010) and a quarter (the authors' 2011 paper).
- **`great-dying`**: the American Historical Association page was dropped. Epidemic waves now rest on Acuña-Soto 2002 (open), and the smallpox in Tenochtitlan on an EBSCO article. The dispute over the cause of the 1545 epidemic was added in two sentences, because the two papers cited disagree.
- **`printing-and-reformation`**: 31 October 1517 now rests on UNESCO's page for the Luther memorials, and the subject of the theses on the theses themselves (Project Wittenberg).
- **`fall-of-aztec-and-inca`**: the Mariners' Museum page (which has 1531) was dropped. Covey (University of Texas) gives 16 November 1532; EBSCO's article gives the ransom, the execution on 26 July 1533 and Cusco on 15 November 1533. EBSCO misprints the day of the capture as 16 May, so it isn't used for that. "Above all Tlaxcala, a long-time enemy of the Mexica" was cut back to what National Geographic says.
- **`mansa-musa`**: the entourage numbers are now shown as disagreeing: 8,000 and 12,000 in one modern account, 60,000 and 500 in another. Isaac Samuel's survey of the medieval accounts, which quotes them one by one, supports the doubt. It is a history newsletter, not a journal: the weakest source in the stop.
- **Second reader.** A separate agent, given only the packets and the sources, then checked all five stops and found eleven claims stronger than their sources. All were confirmed and fixed. The main ones: American regrowth alone does not explain half to two-thirds of the CO₂ drop (Koch adds land use elsewhere and carbon feedbacks); the 15 million for central Mexico is one estimate among several, from 2 to 52 million; the potato estimates don't differ for the reason the draft gave; and Inca resistance went on until 1572. Worth doing for every chapter.
- Koch 2019 opens in full at eprints.whiterose.ac.uk/154711.

### D5a: chapter 1, first six stops (2026-12-26, Opus)

`jebel-irhoud`, `middle-stone-age`, `not-alone`, `across-africa`, `early-ventures` and `by-the-sea` are `checked`; records are in `content/human/checks/becoming-human.json`.

- **Wrong against the source:** `early-ventures` dated the African genes in Neanderthals to 270,000 to 100,000 years ago; Posth gives 460,000 to 219,000.
- **Stronger than the source, now softened:** teeth "much like ours" at Jebel Irhoud (Hublin calls them very large); *Homo erectus* "lasted until" (now "the last known"); "many researchers" for the Africa-wide view (now "some"); the Florisbad date (Bergström says it needs confirming); shellfish as "the oldest known use" (now the oldest when reported in 2007); early groups that "died out or been absorbed" (Bergström: no detectable ancestry beyond southwest Asia, less clear within it).
- **Unsourced, cut or replaced:** the account of twentieth-century research in East Africa; obsidian from up to 90 kilometres away (now 25 to 50, from the Brooks abstract); "no DNA has been recovered from the fossils".
- **Chapter intro:** "most of our species" instead of "everyone", and "nothing" instead of "almost nothing" was written down.
- **Sources:** `utah-olorgesailie-2018` was dropped because EurekAlert now refuses every request; `kqed-olorgesailie-2018`, `uw-pinnacle-point-2007` and `hershkovitz-response-2018` were added.
- A second reader, given only the packet and the sources, found seven problems left in the corrected text; all were confirmed and fixed. Fourteen of the papers were read as abstracts only.

### D5b: chapter 1, last six stops (2026-12-26, Opus)

`beads-and-ochre`, `language`, `green-sahara`, `fire-and-cooking`, `panga-ya-saidi` and `toba` are `checked`, so chapter 1 is `complete` (12 of 12). No date or measurement was contradicted by its source, but many sentences were stronger than theirs.

- **`beads-and-ochre`**: the Bizmoune holes are "partly natural", so the shells are no longer all "pierced". The deep dive now says the 142,000 years come from uranium dating and that a second method gave younger, unexplained dates. Engraved ochre: two pieces plus thirteen more, not thirteen. The "burst after 50,000 years ago" was in no source that opened; it is now "after about 40,000 years ago" and only about patterns (Henshilwood 2009).
- **`language`**: the 135,000 years is the middle of fifteen widely spread estimates, give or take 20,000. Cut: "late twentieth century", "that much is certain", and the date of the first writing (not in any listed source).
- **`fire-and-cooking`**: the sentences on bat droppings and on sharp-edged bone were cut, because the full text of Berna 2012 is behind a check page; a University of Toronto page (`toronto-wonderwerk-2012`) and Marin-Monfort 2026 carry the rest. The unheated stone tools compare with the million-year-old layer, not the deeper one. The Barnham pyrite came from other parts of the site than the reddened patch. Wrangham's view is now as MacDonald 2021 gives it.
- **`panga-ya-saidi`**: *Homo naledi* remains are 241,000 to 335,000 years old (the note had "more than 236,000"). `griffith-naledi-2023` was replaced by `phys-naledi-2023`, the same critique on Phys.org, because EurekAlert refuses requests. Of the critique itself only the title could be read.
- **`toba`**: "nearly wiped out our species" and "people went on living … in India" were softened. Petraglia shows continuity of stone tools, not who made them.
- **Chapter intro:** "these 230,000 years" instead of "two hundred thousand".
- **Audit of D5a:** `early-ventures` and `middle-stone-age` were drawn at random and their sources opened again, except `grun-2005`, read for this item anyway. Both pass.
- A second reader, given only the packet and the sources, found ten problems in the corrected text; nine were fixed. The tenth, the intro's "that is where most of our species lived", has no source of its own and was left as D5a settled it. Fourteen papers were read as abstracts only.

### D6a: chapter 6, first seven stops (2026-12-26, Opus)

`plague-of-justinian`, `rise-of-islam`, `maya-and-cahokia`, `house-of-wisdom`, `chinese-inventions`, `swahili-and-great-zimbabwe` and `norse-in-newfoundland` are `checked`. With `mansa-musa`, 8 of 14 stops of chapter 6 are done; D6b has the other six.

- **Wrong against the source:** `plague-of-justinian` listed Austria among the countries with plague DNA. Keller's one Austrian site was tested and came back negative (Table 1: 0 of 3).
- **A source has gone:** the AAAS page on Shen Kuo answers 404 at every address tried. A preprint by Sparavigna (Politecnico di Torino) and MacTutor's page on Shen Kua replace it. Neither gives 1088 for his book, so the stop now says "by 1095", the year he died, and its shown dates end in 1095. That Bi Sheng's type is described in Shen Kuo's book, and that the type was set in a frame, were cut. The Gutenberg sentence is now the BnF's "78 years before".
- **Stronger than the source, now softened:** the caliphs ruling from Persia to Spain "within eighty years" (now about a century); the Maya and Cahokia links to climate ("may have"); how long the Norse stayed ("perhaps"); the three-to-thirteen-year range, which is really one estimate from each saga; the Persian share, which is of the Asian ancestry only.
- **`chinese-inventions`** now mentions the older lodestone spoon and the floating pointers of 1044, because its new source describes them.
- **Great Zimbabwe:** "a few thousand at any one time" is now "about 2,000 at most at its busiest" (Chirikure's table: 1,148 to 2,009).
- A second reader found twelve points in the corrected text. Eleven were fixed. The twelfth, that the Maya abstract doesn't name Mexico, was left as a gloss of where a place is.
- **Not covered:** Kennett 2012 was read only as an abstract. The chapter intro's lines about the last empty islands and the American cities belong to stops in D6b, which should check them.

### D6b: chapter 6, last six stops (2026-12-26, Opus)

`chola-srivijaya-angkor`, `polynesian-voyagers`, `mongol-empire`, `tenochtitlan-and-cusco`, `black-death` and `zheng-he` are `checked`, so chapter 6 is `complete` (14 of 14). No date or number was contradicted by its source, except that the Mongol empire had split by 1260, not 1300 (the map still shows 1300, when the four parts were in place).

- **In no listed source, now fixed:** that the kingdoms around the Bay of Bengal "grew rich" on the trade (now only Srivijaya, from an EBSCO article); that chinampas were farmland (a NASA page); the start of Inca expansion (Yale's own report on the Machu Picchu dates). "Chinese records" about Srivijaya is one book, written two centuries after the raid, and the stop says so.
- **`polynesian-voyagers`**: the genetic dates don't match the radiocarbon ones everywhere. They put Rarotonga at about 830 and the Marquesas earlier too, and the stop now says so.
- **`black-death`**: plague DNA came from three of the seven people tested. The nearest living strains are mostly from marmots. Green dates the burst of lineages to the thirteenth century, not "around 1200", and blames armies, not trade. Her full article opens as a course copy (`docs/source-access.md`), so it is no longer read as an abstract.
- **`zheng-he`**: court factions had objected all along; the draft had them turn against the voyages at the end.
- **Chapter intro:** the American cities no longer rose "with no knowledge of the other half of the world", since the chapter itself has the Norse and the Polynesians reaching the Americas. The key number on the Black Death is now for the regions it struck, not the hardest-hit ones.
- **Audit of D6a:** `swahili-and-great-zimbabwe` and `maya-and-cahokia` were drawn at random and their sources opened again. Both pass.
- A second reader, given only the packet and the sources, found four overstatements in the corrected text. All were fixed.
- **Not covered:** Burger 2021 and Kennett 2012 were read only as abstracts, and Kulke 2009 only as the publisher's summary. `mongol-empire` rests partly on other pages of the Columbia site than the three it links to; the records name them.

### D7a: chapter 2, first six stops (2026-12-26, Opus)

`main-dispersal`, `giant-animals-vanish`, `first-pictures`, `meeting-the-relatives`, `reaching-sahul` and `ice-age-peak` are `checked`; records are in `content/human/checks/across-the-world.json`. D7b has the other five.

- **Wrong against the source:** the hunting scene at Leang Bulu' Sipong 4 is at least 48,000 years old, not 50,200 (that is the measured age, not the minimum). The dates shown for `giant-animals-vanish` ended at 10,000 BCE, before the North American losses its text counts; they now run to 8000 BCE.
- **Overtaken by newer finds:** a hand stencil on Muna, off Sulawesi, was dated in 2026 to at least 67,800 years, so `first-pictures` and `reaching-sahul` now mention it. A nearly complete skull from Harbin was linked to the Denisovans in 2025, so they are no longer known only from fragments.
- **In no listed source, cut or replaced:** a founding group "only in the thousands" (Bergström says a bottleneck, without a number); that people lived through the ice age on every continent they had reached; the comparison of Sahul with the Americas and the remote Pacific; "mammoth" for the ivory flutes. The 125 metres and the land bridges rested on an abstract that gives neither; they now have a USGS, a National Park Service and a National Geographic page.
- **Stronger than the source, now softened:** the link to climate is seen only in Eurasia; the 177 species include some lost from one continent only; Neanderthal DNA is 2 to 3%; the excavators of Madjedbebe do accept that some objects sank.
- **Chapter intro:** one wording changed ("ours was the only human species left"). Taming the wolf and the arrival in the Americas belong to stops in D7b, which should check those lines.
- A second reader, given only the packet and the sources, found seven problems in the corrected text. All were fixed. It also asked for a note that the date shown for `reaching-sahul` is the later estimate; that is under "What's in question", because cards of debated stops don't show their date note.
- **Read as abstracts only:** Higham 2014, Chen 2019, Clarkson 2017, Clark 2009, Conard 2009 and Fu 2025.

### D7b: chapter 2, last five stops (2026-12-26, Opus)

`first-dogs`, `into-the-americas`, `first-pottery`, `ice-age-ends` and `natufians` are `checked`, so chapter 2 is `complete`.

- **Overtaken by newer work:** a 2026 paper in Science argues that Monte Verde is 8,200 to 4,200 years old, not 14,500; the excavators and other specialists reject it, and its authors have replied. The stop used that date as proof of an early arrival. It now gives both sides, and the map label says "perhaps". White Sands has a third set of dates (2025). Dogs are now confirmed by DNA at 15,800 years ago in Türkiye and 14,300 in Britain (2026), so Bonn-Oberkassel is no longer called the oldest accepted dog.
- **Against a listed source:** people came "probably" down the Pacific coast. Potter 2018 leans towards the inland route and says neither can be ruled out. The route is now left open.
- **In no listed source, cut:** 15,000 kilometres from Alaska to Monte Verde, 15,000 years of separation "with no knowledge of each other", and the Holocene as the epoch of all farming and written history.
- **Stronger than the source, now softened:** dogs "travelled with" the first Americans; "bread" (the paper says bread-like); farming "at least 4,000 years" later, which also clashed with chapter 3's start date; the Natufian dates belong to one site and end 11,600 years ago.
- **Pottery:** the paper with doubts about the oldest dates (Kuzmin 2015) is now cited in the date note.
- **Chapter intro:** "ours was the only human species left" was in no source; it now says that the Neanderthals were gone.
- **Audit of D7a:** `giant-animals-vanish` and `meeting-the-relatives` were re-opened against their sources and both pass.
- A second reader, given only the packet and the sources, found eight points and a doubt about the intro. All were acted on.
- **Read as abstracts only:** Pigati 2023, Holliday 2025, Surovell 2026, Wu 2012 and Kuzmin 2015.

### D8a: chapter 4, first six stops (2026-12-26, Opus)

`uruk`, `writing-begins`, `steppe-herders`, `indus-cities`, `caral` and `great-pyramid` are `checked`; records are in `content/human/checks/first-cities.json`. D8b has the other seven.

- **Against its sources:** the Great Pyramid was dated to about 2560 BCE. No source that opens gives that year, and all of them point earlier (2589 to 2504 for the three pyramids; Khufu's burial in 2605), so it is now about 2600 BCE. Caral's 2600 to 2000 BCE is only the range of the first study's dates; people lived there from about 3000, so the stop says "flourished" and the date note explains.
- **Resting on a book nobody could open:** `uruk` cited only Algaze 2008. It now rests on Woods 2015 (*Visible Language*, free from the University of Chicago), Ur 2014 and Kelley 2024. "Most of whom did not grow their own food" was in none of them and was cut.
- **In no listed source, cut or replaced:** beer and cloth on the first tablets; laws, contracts, astronomy and medicine as results of writing; Harappa's street plan; "no contact with any other city-builders" at Caral, which is now Ruth Shady's argument, in her name.
- **Stronger than the source, now softened:** that writing in China and Mesoamerica "is agreed" to be separate (the "best candidates"); that the Indus cities emptied "probably as" the monsoon weakened (now "at a time when"); three-quarters steppe ancestry in "central Europe" (the Corded Ware people of Germany).
- **Chapter intro:** cities no longer "appeared separately" in five places, since Shady contrasts Peru with regions that were in touch with each other. The rest of the intro (law, mathematics, taxes, bronze, the collapse) belongs to stops in D8b, which should check it.
- A second reader, given only the packet and the sources, found seven problems in the corrected text. All were fixed.
- **Read as abstracts only:** Algaze 2008, Tallet 2014, Dehasque 2024, Shady 2001, Heggarty 2023 and Green 2021.

### D8b: chapter 4, last seven stops (2026-12-27, Opus)

`kerma`, `sargon-and-enheduanna`, `hammurabi-laws`, `lapita-voyagers`, `uluburun`, `shang-oracle-bones` and `bronze-age-collapse` are `checked`, so the chapter is `complete`.

- **Shown as settled, but disputed:** where the Uluburun tin came from. The stop gave one 2022 study's answer (Turkey, Uzbekistan, Tajikistan) as fact. A 2023 reply (Berger and colleagues) says the data cannot settle it and points to south-west England. The stop is now `debated`, and the map marks all three places with a question mark.
- **Same problem:** Enheduanna as the certain author of her poems. All copies are centuries later, and some scholars think later writers shaped them. The stop is now `debated` and says "if they are hers".
- **Smaller fixes:** Lapita's makers left the Bismarck Archipelago one to three centuries later (not "two or three"), and the DNA comes from four people; oracle bones were mostly the royal family's, and farmers are not said to have sold them until 1899.
- **Chapter intro:** mathematics and taxes as inventions of the first cities, and "the first international system", were in none of the stops' sources. Both were reworded.
- A second reader, given only the packet and the sources, found six problems in the corrected text, among them a quote of Hammurabi's taken from the wrong passage. All were fixed.
- **Audit of D8a:** `steppe-herders` and `caral` were picked at random and their sources re-opened. Both pass.
- **Read as abstracts only:** Denham 2012, Knapp and Manning 2016, Hinzen 2018. Millek 2023 only as the publisher's sample.

### Fact-check pass: chapter 8, first half (2026-12-27, cruise run D9a)

Seven of 13 stops checked: `buried-sunshine`, `atlantic-revolutions`, `haitian-revolution`, `vaccines-and-germs`, `first-billion`, `learning-to-read`, `opium-and-taiping`. Records in `content/human/checks/age-of-industry.json`. The other six are for D9b, which must be another run and also re-opens two of these.

- **Wrong against the source:** world literacy did not "more than double" in the 19th century (Our World in Data's text says so, but its own chart goes from 12 to 21 percent); the first billion is uncertain by decades, not "several years" (Census Bureau table: 813 million to 1.1 billion in 1800); Jenner did not name "vaccination" (Richard Dunning did); Koch did not discover the anthrax bacterium but proved what it does; the first Opium War began in 1839, not 1840.
- **Replaced:** `riedel-2005` opens nowhere, so the vaccines deep dive now rests on Jenner's own text, a Royal Society review and the WHO. Figures only Riedel gave were cut: 400,000 deaths a year, a third of survivors blind, no volunteers in London. His claim that the horse origin of cowpox was disproved gave way to newer work that leaves it open.
- **Added because leaving it out misled:** the abolition of slavery in Saint-Domingue in 1793 and by France in 1794, the violence before 1804, and that neither declaration of rights ended slavery.
- **Chapter intro:** rewritten without railways, factories, telegraphs and life expectancy, which no stop covers. D9b should check its lines on steamships, uneven gains and industrial powers against the second half.
- A second reader, given only the packet and the sources, found eleven points; nearly all led to a change. `wrigley-2013` and `blevins-2010` were read as abstracts only.

### D9b: chapter 8, last six stops (2026-12-27, Opus)

`mass-migration`, `meiji-japan`, `darwin-origin`, `steamships`, `scramble-for-africa` and `first-flight` are `checked`, so the chapter is `complete`.

- **Wrong in the source itself:** the Smithsonian page gives Wilbur's 852 feet as 255.6 metres; it is 260. The stop now gives feet first, with our own conversion. Its title says "successful aeroplane flight", as the page does.
- **Misleading:** Darwin and Wallace did not "make a joint announcement". Darwin's friends arranged it, and neither was there (Wallace was in the Malay Archipelago). The "nearly open border" was not open to Chinese labourers, barred from 1882. The Meiji emperor did not rule directly, and only the richest one percent could vote for the parliament.
- **`scramble-for-africa`:** the order to shoot the Herero was withdrawn for strategic reasons, after the Nama had joined the war, not before. The two British death tolls count different groups, so they are no longer presented as a gap; the larger one is said to be thought exaggerated. The events are "often called" the first genocide of the 20th century (two sources), not one historian's conclusion. European powers had "claimed" the continent by 1914 rather than "ruled" it.
- **Chapter intro:** "industrial powers took control of much of the world" is now "European powers took control of India and almost all of Africa", which the last stop supports.
- **Map:** `first-flight` had none, so it kept the map of Africa from the stop before. It now shows the United States.
- A second reader, given only the packet and the sources, found ten points; eight led to a change. One was about lines of the intro that rest on D9a's stops, and one was optional.
- **Audit of D9a:** `haitian-revolution` and `first-billion` were picked at random and their sources re-opened. Both pass.
- **Read as abstracts only:** Pascali 2017 and Michalopoulos and Papaioannou 2016.

### D10a: chapter 9, first seven stops (2026-12-27, Opus)

`first-world-war`, `revolution-and-depression`, `two-to-eight-billion`, `second-world-war`, `bomb-and-cold-war`, `empires-end` and `china-revolution-famine-reform` are `checked`; records are in `content/human/checks/modern-world.json`. D10b has the other seven, must be another run, and re-opens two of these.

- **Against its source:** the First World War's military losses are not "known fairly well": the museum page calls them estimates. The armistice ended the fighting on the western front, not everywhere.
- **Too weak a source:** "great loss of life" at the Partition of India rested on the abstract of a paper on the Punjab. It is now "between 200,000 and two million people", from a historian's overview (`ansari-2017`); the Punjab paper stays in the date note.
- **Out of date:** Yad Vashem has the names of five million victims (November 2025), not 4.7 million. Its own FAQ page still gives the old number, so the new one is cited to NBC News.
- **Stronger than the source, now softened:** farmers "for all of history" and fertiliser "on sale from 1910"; the Green Revolution itself blamed for harm its source puts down to subsidies; communes "dissolved" in 1979 (that is when it began); three dozen new states "independent" by 1960 (some were self-governing). Most of the chapter's people did not "move to cities": more than half now live there.
- **Added because leaving it out misled:** Serb victims of the Nazis' allies, shootings and starvation in the line on how the Holocaust was carried out, the Soviet entry into the war against Japan, and a note that the population figures before 1950 are smooth and cannot show the wars.
- **Chapter intro:** "electricity and computers" and "told mostly in charts" (it is 6 of 14 stops) were cut. D10b should check its words on vaccines, the internet and cities against the second half.
- A second reader, given only the packet and the sources, found 17 points: six to fix and eleven optional. All but one were used in some form. The exception was "healthy" young adults, which is the source's own word.
- **Read as abstracts only:** Johnson and Mueller 2002, and Hill 2008.

### D10b: chapter 9, last seven stops (2026-12-27, Opus)

`living-longer`, `carbon-dioxide`, `into-space`, `the-web-and-the-internet`, `less-poverty-more-reading`, `world-of-cities` and `eight-billion` are `checked`, so the chapter is `complete`, and with it all 119 stops in nine chapters. No number, date or name in the seven blurbs was wrong; every figure was recomputed from the current Our World in Data files.

- **Out of date:** "no new class of antibiotic has been discovered since the 1970s" came from a 2010 review. It is now dated, with the WHO's 2024 count beside it (13 new antibiotics since mid-2017, two of a new chemical class).
- **Stronger than the source, now softened:** "most kinds of antibiotic in use today" date from the 1950s to 1970s; fewer child deaths as "much of the rise" and "a large part" of longer lives (the source stresses gains at every age); smallpox killing people "for at least 3,000 years" (it is believed to be that old). Salvarsan was found in 1909, by Ehrlich's laboratory and not by him alone.
- **Misleading by omission:** vaccination's 40 percent share of the fall in infant deaths is the largest single contribution, which the text now says. The carbon dioxide figures now say they cover fossil fuels and industry. The 2024 poverty figure is called an estimate. "Our species is about 300,000 years old" is now about the oldest known fossils.
- **Claims with no source in the stop:** that carbon dioxide traps heat (`noaa-co2-2025` added) and what the 1989 proposal said (`berners-lee-1989` added).
- **Citation:** `owid-life-expectancy` now names all four of its sources.
- **Chapter intro:** its lines on cities, vaccines, fertiliser and the internet hold.
- A second reader, given only the packet and the sources, found nine points; six led to a change. Not used: moving the carbon dioxide figures to 2025 (our series stops at 2024), and two notes the chart already prints below itself.
- **Audit of D10a:** `second-world-war` and `china-revolution-famine-reform` were picked at random and their sources re-opened. Both pass.

### D11a: pictures for chapters 1 to 3 (2026-12-27, Opus)

Eighteen stops now have a picture, six in each chapter. Each shows the actual object, site or bones: figures cut from open-access papers (CC BY 4.0, 14), National Park Service photos (2), an ice core from the U.S. National Ice Core Laboratory and an 1880 photograph from the Wellcome Collection (public domain, 4 in all). The licence was read in each paper's own licence statement or on the picture's page.

- **Hash:** `stopHash` in `lib-check.mjs` doesn't include the image, so adding one doesn't void a check.
- **New `caption` field.** The card had only a credit line, and a picture of seven stones means nothing without a word on what they are. Captions say only what the picture's own source says. `width` and `height` are stored too, so the cards don't jump while pictures load and links to a stop land where they should.
- **The build now fails** if a picture has no caption, is not a lossy WebP, is over 200 KB or 1,600 px wide, or has the wrong size written down.
- **Height limit:** 380 px, 250 px on phones, so the text stays in view.
- **Ice core:** NASA's page credits the laboratory but names no licence. The laboratory's staff were U.S. Geological Survey employees, and Wikimedia Commons lists the neighbouring section of the same core (GISP2, 1,837 metres) as public domain for that reason.
- **Tried and left out:** Jericho's tower, Lake Toba and a Mehrgarh figurine (the files are on Wikimedia Commons, which refuses downloads from here), the *Homo sapiens* skull from Jebel Irhoud and the Olorgesailie hand axes (share-alike licences), and the Jōmon pots (only drawings). How to find pictures from the cloud is at the end of `docs/source-access.md`.

### D11b: pictures for chapters 4 to 6 (2026-12-27, Opus)

Twenty more stops have a picture: six in chapter 4, seven each in chapters 5 and 6. Eleven are from the Cleveland Museum of Art and three from the Art Institute of Chicago (CC0, read in each object's record), one from the Wellcome Collection (CC BY 4.0) and five from open papers (CC BY 4.0, read in each paper's licence statement).

- **Captions** say only what the object's record or the figure's own caption says.
- **An object of the kind, not the very one in the text:** the bull seal (`uruk`) and the tablet (`writing-begins`) come from Mesopotamia, but their records don't name Uruk. The tablet is a medical one and has no date in its record, which the caption says.
- **`black-death`** shows two of the tombstones the stop is about. The writing on one was traced in black by the researchers; the caption says so.
- **`polynesian-voyagers`** shows a 3D model made from drone photos of the real quarry, not a drawing; the caption says so.
- **Tried and left out:** Hammurabi's pillar and a Roman road (Library of Congress: its record pages stopped answering, so the rights couldn't be read), Kerma, Lapita and Caral (no openly licensed photo found), the Uluburun ingots (the open paper shows tin from other wrecks), and a jade teapot from Great Zimbabwe (the paper gives no date for it).

### D11c: pictures for chapters 7 to 9 (2026-12-27, Opus)

Eighteen more stops have a picture: six in chapter 7, seven in chapter 8 and five in chapter 9, which makes 56 of 119. Six are from the Cleveland Museum of Art, three from the Art Institute of Chicago (both CC0), four from the Wellcome Collection (three public domain, one CC BY 4.0), four from NASA and one from the National Park Service (public domain).

- **Captions** say only what the picture's record says, or what can be read in the picture. That the bars on John Snow's map mark deaths comes from his own book (Project Gutenberg 72894).
- **Pictures by people of the time**, called what they are: Akbar's elephant hunt was painted for him some 40 years later, the screen in `tokugawa-and-qing` shows Portuguese merchants before they were shut out, and `meiji-japan` has a Japanese print of Perry.
- **`first-world-war`** shows wounded soldiers being treated, from a page printed at the time. Nothing graphic can be seen.
- **Tried and left out:** a 1750 engraving of a Potosí mine and lithographs of an opium factory (artists' impressions), and Wedgwood's anti-slavery medallion (the stop doesn't cover abolition). No good free picture turned up for the Great Dying, Haiti, the Scramble for Africa, the Second World War, the end of empires, China or the web.

### H1: terrain (2026-12-27, Opus)

- **What draws it:** `src/human/map/relief.ts` asks `relief.worker.ts` for the shading, which turns Natural Earth's grey relief (longitude and latitude) into Equal Earth and into see-through light and shadow. The sums are in `reliefMath.ts`; `npm run test:map` checks them against d3.
- **Where it sits:** over the land fill and under everything else, because the shading is transparent wherever the ground is flat. State fills are see-through, so mountains still show inside an empire.
- **Sizes:** the 2048 file (75 KB) loads after the land. The 4096 file (338 KB) loads only on a map at least 600 px wide, once zoomed in far enough to need it. Each comes with halved copies, so a zoomed-out map doesn't sparkle. Results are kept for the visit, one per size and middle longitude.
- **Without it:** a browser that can't draw off the main thread, or a failed download, leaves the flat map as it was.
- **Land** is now cut into separate pieces, and pieces off screen are skipped.
- **Tuning the look:** the two ceilings and curves in `tint()`, and the gain in the worker.

### H2: rivers, lakes and coast (2026-12-27, Opus)

- **Rivers and lakes** come from `rivers.json` and `lakes.json` (Natural Earth). `build-human.mjs` drops canals, reservoirs and unnamed lakes, because the maps go back 12,000 years. They load after the map. The closer the view, the more rivers show; a lake shows once it is a few pixels wide.
- **Named rivers:** a stop's `map.highlight.rivers` lists ids from `content/human/map/river-names.json`. Those rivers are drawn at every zoom, stronger, on top of states, with their name at the first free spot in `at`. The validator checks the ids. 20 stops use it.
- **Ice-age views:** no rivers or lakes on a map with the `paleo` layer or a year before 10,000 BCE (`RIVERS_FROM`), and the soft coast also follows the land the low seas exposed.
- **Rivers have today's courses**, also on old maps. The sources page should say so (D12).
- **The soft coast** is painted once per middle longitude into two pictures, for the world view and close up, so it costs nothing while panning.
- **Antarctica** is left out until the view is zoomed in more than twice, and the world view is centred on the lived-in latitudes.
- **Large pictures are cut into tiles** (`ReliefLevel` in `reliefMath.ts`). With one 4096 px image plus the coast picture, Chrome stalled for 120 ms on every frame at 4x slowdown.

### H3: labels (2026-12-27, Opus)

- **How it works:** `src/human/map/labels.ts`. Labels are asked for in order of importance: the stop's highlighted places, its own labels, its highlighted states, farming, other humans and routes, named rivers, other states, other cities. Each takes the first free spot, gets smaller if it must, and is left out if nothing fits.
- **Never covered:** other labels, the highlighted places, and the panels over the map (`setCovered` in the engine). Dots and route lines are avoided when a spot close by allows it.
- **State names** go inside the state, else hang a little over its edges. A highlighted state gets a third try beside it, with a thin line to it. Other states go without a name. Names stay on the largest visible part; `HOMES` in the engine sets the homeland for Britain and the Ottomans.
- **One name for one thing:** a name already on the map isn't written again, also in another spelling (Cusco, Cuzco). Two labels of one stop may share a name, like the two ice sheets.
- **Names don't curve.** The line beside small states does that job and is easier to read.
- **The check:** `npm run build && npm run check:labels` opens every stop's map at 1440 and 375 px and reads what was painted. Before: 42 and 133 pairs of touching labels, 67 and 108 labels on a highlighted place. After: none. `--all` lists names that were left out, `--shots <folder>` saves every map.

### H4: 300,000 years at one scale (2026-12-27, Opus)

- **Where:** `#/human/to-scale` (`src/human/LongScroll.tsx`), opened by a button under the strip on the landing page. The landing page keeps its short strip, so the nine chapters aren't 30 screens down.
- **The scale:** the line is `SCREENS * 100svh` tall, one screen for every 10,000 years, so 30 screens on any device. Every mark sits at its stop's `year`. Nothing is moved to make room.
- **What's on it:** stops that are both `major` and `checked`, except `not-alone`, which spans all of chapter 1. Titles and dates come from the stops; there is no new claim. Where names would touch, the less important one is left out and its mark stays (`placeLabels` and `FIRST`).
- **The marker** is the ring in the middle of the screen, with its date in the bar at the bottom. "Skip to farming" jumps there and moves the keyboard too. Nothing glides, so reduced motion is the same page.
- **Back** from a stop returns to that stop on the line (`?at=`). This turned up a bug in `Chapter.tsx`: a late scroll could write the chapter's address over the page the reader was going back to. Fixed.
- **The check:** `npm run build && npm run check:scale` measures every mark against its date in the content files at 1440, 1024 and 375 px and with reduced motion.

### H5: every map looked at (2026-12-27, Opus)

What was found and fixed is in `docs/qa/2026-12-27-maps.md`. New rules in the engine: a view moves until no panel covers a highlighted place, and the ring always has a name. New rule in the validator: a highlighted place must exist in the map's year. A map's `year` may differ from the stop's `year`, and should be the moment that shows what the text is about.

### B1 to B4: bugs in the Tree of Life part (2026-12-27, Opus)

- **B1:** `scripts/inat-match.mjs` takes an iNaturalist entry only if its name is the species' own or stands in the short list `OTHER_NAMES`. No match means no photo, and the build prints those species. `npm run check:photos` compares all of `species.json` with iNaturalist (needs the network); `--fix` repairs what differs without rebuilding the tree.
- **B2 and B3:** `_` in an address means "nothing picked" (`NONE` in `Relate.tsx`), on Relate and on Build a Tree.
- **B4:** a split without a published range has `hi` 0. The quiz and the pop-up now leave the range out, as Relate and Explore did.
- **The check:** `npm run build && npm run check:tree` clicks through B2 to B4 at 1440 and 375 px. It found all three on the build from before the fixes.

### D12: release, part 1 (2026-12-27, Opus)

- **Sources and method** is `#/human/sources` (`src/human/Sources.tsx`), linked from the landing page and the footer. Its lists come from `sources.json`, which the build now writes with the chapters each source stands behind, the sources of the hand-drawn map layers, the picture credits and the number of checked statements. A new source, picture or layer shows up there by itself.
- **City dots** are our own list, without the populations of Reba and others that section 6 planned, so that data set isn't credited.
- **Dates** have three figures, not the two planned in section 4, so a card never disagrees with its text. Years BCE have no comma below 10,000.
- **Addresses:** scrolling writes the address without telling the router, so `Chapter` also gets `visit`, which changes with every real change of address.
- **The species tree** loads only outside Human Story (`App.tsx`).
- **The check:** `npm run build && npm run check:chapters`. What it covers and found is in `docs/qa/2026-12-27-release.md`.
