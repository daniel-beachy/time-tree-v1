# Bugs found by a second hunt (Z1, 2026-12-28)

Worst first. Every one was reproduced in headless Chromium on a build of `human-story` (the same code as the live site), with other sites' answers replaced by saved or delayed ones where it says "slow" or "failing". A separate subagent then tried to disprove each one; none fell, and its corrections are in. Item Z2, by another run, reproduced each one again on the old build and fixed them all the same day; each Status line says how. `npm run check:bugs` has a check for every one, and each check failed on the old build.

Paths are under `src/`. "Live species" are the ones fetched from TimeTree on demand, such as `Lophophorus impejanus` (Himalayan monal).

## Major

### 1. The dates under the timeline on Relate are printed on top of each other
On every comparison, in the default "Stretched" view. At 1440 px "500k ya", "200k ya", "100k ya" and "now" overlap at the right-hand end; at 375 px every date overlaps the next, and the axis can't be read. The tree drawings already leave out dates that would touch.

Where: `components/TimeStrip.tsx`, the `x.ticks()` loop. `DatedTree.tsx` has the filter it lacks.

Status: fixed. Every tick keeps its mark, but only the dates that fit are printed.

### 2. Labels are cut off in many guided tour steps; on a wide screen the highlighted date too
In the tree beside the text at 1440 px, the highlighted fork's label runs off the left edge in 8 of the 22 steps and loses the date, which comes first: `#/tours/dinosaurs/2` should say "243 Mya · Crocodiles & birds (and dinosaurs)" and starts at "es & birds". (Narrower screens leave the group's name out, so the date fits.) Long species names run off the right edge. Measured with the real font, 13 steps have some label cut off at 1440 px, 7 at 1024 px and 7 at 375 px, a few by only 2 to 10 px ("Social amoeba (slime" on `#/tours/microbes/3`). Build a Tree has the same with long names.

Where: `components/DatedTree.tsx`: the right margin is fixed (`labelW`, 270 or 130 px) whatever the names, and the fork label always goes to the left of the fork.

Status: fixed. Long names go on two lines, or the scientific name under the common one. A fork's group name goes to the right of the fork where the left has no room.

### 3. Choosing another pair at the bottom of Relate leaves the visitor at the bottom
"Random pair", the species under "Who else descends from this ancestor?" and "Compare those two" replace the whole page, but it stays scrolled down. The new headline is about 2,500 px above the screen after "Random pair" at 375 px, about 1,300 px at 1440 px, and it looks as if little happened.

Where: `App.tsx` scrolls to the top only when `route.view` changes.

Status: fixed. The three controls scroll to the top; Back still returns to the old place.

### 4. A slow answer replaces what the visitor chose after it
Three pages look species up and use whichever answer comes last. With a slow TimeTree, open the first address, choose the other thing before it finishes, and wait:
- Build a Tree: `#/build?ids=9606,Lophophorus%20impejanus`, then press Primates. The address says primates, but the tree turns into human and monal.
- Deep Time: `#/time/Lophophorus%20impejanus`, then pick the common octopus. The address says octopus, the page shows the monal's history.
- Quiz: `#/quiz?with=Lophophorus%20impejanus`, then focus on the octopus. The questions are about the monal.

Same cause, smaller effect:
- Search box: type "himalayan monal", then "octopus" while the first search is slow. The monal is added to the octopus results.
- Species box, on every page that has one: pick a live species, then another before the first has loaded. On `#/relate/9606/9685`, monal and then octopus: the address goes to the octopus and then jumps to the monal.
- Tree of Life: choose the human, then the octopus, while Wikipedia is slow. The octopus panel ends up with the text about humans.

Where: the effects in `views/Build.tsx`, `views/DeepTime.tsx`, `views/Quiz.tsx`, `components/SpeciesPicker.tsx` (`searchInat` and `choose`) and `SidePanel` in `views/Explore.tsx`. None ignores an answer that is out of date; the address effect in `views/Relate.tsx` does it right.

Status: fixed, on all the pages listed. A late answer is ignored if something else was chosen. On Build a Tree quick edits no longer undo each other either. A pick also no longer pulls the visitor back to a page they left.

### 5. Groups with one species open an empty tree with a wrong date
On Relate, the groups along the two family lines link to the tree of life. For a group with a single species in the collection (1,012 of the named ones, though not every one is linked) the page is empty but for one dot with its name running off the bottom, and says "Center = 1 million years ago", which is made up. The panel beside it says "1 species in our collection, all descended from one ancestor that lived 34.3 million years ago". See `#/relate/9606/5341` and press "Agaricus": `#/explore/5485`.

Where: `clampFocus` in `views/Explore.tsx` sends a species to its nearest fork, but not a chain that leads to one species. `rootAge = root.age || 1` makes the date.

Status: fixed. The page shows the nearest fork, with the one species chosen and its panel open.

### 6. A failed or unknown species is explained wrongly, or not at all
- Quiz: `#/quiz?with=Nonsense%20beast`, or a live species while TimeTree is failing, says "Couldn't make a question with these settings. Try enabling more question types", and no choice of question types helps. While a live species is still loading it says the same.
- Build a Tree: with TimeTree failing, `#/build?ids=9606,9685,Lophophorus%20impejanus` draws two species and doesn't mention the third. The next change also drops it from the address.
- Relate: from human and cat, go to `#/relate/9606/Nonsense%20beast`. The error shows, with the old human and cat result still under it. An unknown number, `#/relate/9606/99999999`, shows an empty box and the usual suggestions, as if nothing had been asked. Opened directly, a bad name empties both boxes, the human's too.

Where: `views/Quiz.tsx` (no `catch`, and no loading state), `views/Build.tsx` (`catch(() => null)`), `views/Relate.tsx` (`a` and `b` are kept on an error).

Status: fixed on the three pages, and on Deep Time, which showed the human's history without a word. Build a Tree names what is missing, keeps it in the address, and offers "Try again" and "Leave out".

## Minor

### 7. Human Story on a phone: the "whole story, to scale" panel opens partly off the screen
Scroll into a chapter on a phone and press the thin coloured bar under the map. The panel opens upwards from it and its Close button is above the top of the screen (99 px above at 375 x 812, 54 px at 412 x 915), with the heading. At 375 x 667 chapters 1 to 3 are hidden too. Pressing the bar again closes it; Escape or a tap elsewhere doesn't. A phone held sideways has it too (70 px above at 844 x 390). Fine on tablets and computers.

Where: `.hs-scale-pop` in `human/human.css` (`bottom: calc(100% + 10px)`, no limit from the room above it) and `human/ScaleStrip.tsx`.

Status: fixed. On a phone the panel lies along the bottom of the screen; elsewhere it is never taller than its room and scrolls. Escape and a tap elsewhere close it.

### 8. "Human" in a tree leads to human compared with human
In Build a Tree, and in tour steps with no highlighted pair (`#/tours/mammals/1`), each name links to a comparison with the human. The human's own link is `#/relate/9606/9606`: "That's the same species twice". The first preset has a human in it.

Where: the leaf link in `components/DatedTree.tsx`, `focus ? … : '9606'`.

Status: fixed. The human's name leads to a comparison with the first other species in the tree.

### 9. "Searching…" never ends
In any species box, type something that matches nothing ("qwertyzz"), or search with the network off. It says "Searching…" for ever. Any typo does it.

Where: the empty state in `components/SpeciesPicker.tsx` doesn't know whether a search is running, finished or failed.

Status: fixed. It says when nothing was found, when the search can't be reached or refuses, and when the species is in the tree already.

### 10. Splits of 233 to 252 million years are said to be "in the age of dinosaurs"
`#/relate/9031/8496`, chicken and American alligator, is one of the suggested pairs: 243 million years. One line says that both lineages have since lived through "First dinosaurs" (233 million in the site's own list), the next that "their common ancestor lived in the age of dinosaurs". 204 of the 95,266 pairs.

Where: `eraContext` in `views/Relate.tsx`: `age >= 252` should follow the `dinos` event.

Status: fixed. The line follows the site's own date for the first dinosaurs.

### 11. "Based on 0 studies"
Human and *E. coli*, `#/relate/9606/562`, says "4.25 billion years ago, based on 0 studies · why a range?" with no range. American robin and European robin, `#/relate/9188/37610`, has a range from 0 studies. Seven forks have no studies of their own, one of them the root, so it shows on 10,897 of the 95,266 pairs. Also: Relate gives orca and dolphin "Likely between 0k ya and 15.1 Mya" (`#/relate/9733/9739`), where the published lower end is 0.

Where: the `.ci` line in `views/Relate.tsx`, and the "likely" line of `SidePanel` in `views/Explore.tsx` (`#/explore?sel=1442`: "0 studies").

Status: fixed. With no studies it says that none are listed for the split itself, and a range that starts at 0 says 0.

### 12. "Likely between 10 Mya and 11.9 Mya" under "6.7 million years ago"
Rhesus macaque and olive baboon, `#/relate/9544/9555`. On 30 forks the date is more than 5% outside its own range, because TimeTree moves dates to fit the tree. The About page and the closed "For scientists" panel say so; the line the visitor reads doesn't, nor does the quiz answer ("The best estimate is … (95% range …)"). The numbers are right; the sentence is what misleads.

Where: the `.ci` line in `views/Relate.tsx`, `WhenView` in `views/Quiz.tsx`. The same range is shown by `SidePanel` in `views/Explore.tsx` and the pop-up in `components/DatedTree.tsx`.

Status: fixed in the four places. Where the date is outside its range, the text says that TimeTree moved it to fit the rest of its tree.

### 13. Dialogs let the keyboard out
- Explainers ("why a range?"): opening one leaves the focus on the page behind. From the first one on Relate, Tab passes the Close button and goes on through the page behind the dialog.
- "Go deeper" in Human Story: open it and press Shift+Tab. The focus goes to a link behind the drawer. (Tab forwards is held inside.)
- Species box: Tab past the last result and the list stays open over the page, where Escape no longer closes it.
- Species box: press the down arrow before the live results arrive, and none of them is highlighted, so Enter does nothing until you press the arrow again.

Where: `ExplainModal` in `components/Explain.tsx`; the Tab handler in `human/DeepDive.tsx`, which doesn't count the drawer itself, where the focus starts; `components/SpeciesPicker.tsx` (nothing closes the list when the focus leaves; `Math.min(h + 1, options.length - 1)` gives -1).

Status: fixed, all four. Both dialogs now share `lib/dialog.ts`.

### 14. Tours take over Alt + Left, the browser's Back key
On `#/tours/whales/3`, Alt + Left also goes to step 2 as a new page, so the browser's own Back should then return to step 3, and the key seem to do nothing. (Headless Chromium has no Back key: only the extra page was seen.) The arrow keys also change the step behind an open explainer, which closes it.

Where: the `onKey` handler in `views/Tours.tsx` doesn't look at `altKey`, `ctrlKey`, `metaKey` or an open dialog.

Status: fixed.

### 15. Labels overlap in "Two family lines"
At 375 px, the names at the bottom: "Asian elephant" and "West Indian manatee" (`#/relate/9783/9778`, a suggested pair) run through each other by 43 px, and chicken and American alligator by 10 px; there an event label also runs over "Crocodilians".

At 1440 px, on `#/relate/9606/5341`, two pairs of event labels are printed over each other: "The Great Dying" with "First dinosaurs", and "Cambrian explosion" with "Plants move onto land".

Where: the `lp-leaf` texts and the `clash` test, which never compares events with each other, in `components/LineagePath.tsx`.

Status: fixed. Names keep to their own half; event labels go above or below their line, or shrink to the icon.

### 16. A lost connection takes down the page, or can't be recovered from
- Open the site, lose the connection, open a section for the first time (Home and Relate are always there): the page reloads itself and the browser's own error page appears. The About page says that everything "works offline once loaded".
- If the tree data fails to load once, "Couldn't load data" stays when the network is back, also after a visit to Human Story. Only a reload helps, and nothing says so.
- "For scientists" shows a spinner without end if `studies.json` fails. Closing and opening it again would help, but nothing says so.

Where: `vite:preloadError` in `main.tsx` reloads without checking the connection; `loadTree` in `lib/data.ts` keeps a failed promise; `components/ExpertPanel.tsx` has no `catch`; the sentence is in `views/About.tsx`.

Status: fixed. Without a connection the page stays and says so. The tree data and the studies have "Try again". The About sentence now says that opened pages keep working offline.

## Small

### 17. An address with a stray % gives a blank page
`#/relate/50%/9606` opens as an empty page, without even the header; so does any section. `#/explore/1.5` says "Something went wrong".

Where: `decodeURIComponent` in `parse()`, `lib/router.ts`; `clampFocus` in `views/Explore.tsx` accepts fractions.

Status: fixed, both.

### 18. Human Story: a chart stop is a blank panel if the chart data doesn't load
With `data/human/series.json` failing, `#/human/modern-world/living-longer` covers the map with an empty panel, and nothing says why.

Where: `loadSeries().catch(() => {})` in `human/Chapter.tsx`; the panel turns on whether or not there is anything to draw.

Status: fixed. The panel says that the data didn't load and has "Try again".

### 19. Names lose their capital in the middle of a sentence
Deep Time and the quiz say "the old World swallowtail", "the himalayan Monal lineage" and, for a live species that comes without a common name, "the rosa canina lineage" (seen with iNaturalist failing; normally that one has a name). Open each with `#/time/`.

Where: `lcName` in `lib/format.ts`: its list of proper names covers the collection but for "Old World", and can't cover live species. The quiz and Home use it too.

Status: fixed. Names from the live data are left as they come, since they can start with a place or a genus.

### 20. An exported tree has the credit line over the dates
Build a Tree, SVG or PNG: "Deep Roots · divergence times from…" runs through "500 Mya" on the axis, and through three dates at 375 px.

Where: `svgString` in `views/Build.tsx` puts the credit in the row of the axis dates.

Status: fixed. The credit has its own row under the dates.

### 21. The tree of life loses your zoom when the window changes height
Zoom in on `#/explore`, then make the window 50 px lower: it goes back to the whole tree. The same at 375 and 1440 px.

Where: the zoom effect in `views/Explore.tsx` starts over on every new `height`.

Status: fixed. The zoom stays, around the same spot.

### 22. In "For scientists", the "adjusted" label can run off the chart
`#/relate/30538/9844` (alpaca and llama) and `#/relate/176014/13146`: the label starts just inside the right edge, so you see "adj" and no number. At 1440 px it happens on at least 8 forks whose date is above every estimate; on a phone, probably on more.

Where: `Histogram` in `components/ExpertPanel.tsx`.

Status: fixed. The label goes to the left of its line where it has no room on the right.

### 23. Human Story: "Reset view" stays when there is nothing to reset
Zoom the map in any chapter, then change the window's size. The map goes back to the stop's own view and the button stays.

Where: `resize` in `human/map/engine.ts` sets the view and leaves `userMoved` on.

Status: fixed.

### 24. "Random pair" can pick the same species twice
One time in about 250. Reproduced with a fixed random number: "That's the same species twice".

Where: the button at the end of `views/Relate.tsx`.

Status: fixed.

### 25. "On this timeline's true scale" is wrong on a phone
Deep Time says that 300,000 years take up "less than half a pixel". On the linear scale it is 0.34 px at 1440 px and 0.77 px at 375 px, where the timeline is longer.

Where: the Human Story box in `views/DeepTime.tsx`.

Status: fixed. It says "about a pixel at most": measured 0.34 px at 1440, 0.77 at 375 and 1.01 at 320.

## Found while fixing (Z2)

A second reader went over the fixes and found two new faults and some gaps in them, all fixed before release. These older ones were not on the list, and are fixed too:

- The dates of two forks could be printed on top of each other in a tree (`#/tours/fish-to-you/6`). The older fork keeps its date; the other shows it on hover.
- The last step of a tour scrolled sideways on a phone (`#/tours/dinosaurs/3`).
- On a phone, the names in a small tree of life ran off both sides (`#/explore/5485`).

## Looked at, and no bug found

- Tour texts against the dates in the data; all 95,266 pairs for a missing date; leftover markup in the deep dives; dates, generations and people alive on all 119 stops.
- Human Story: Back to a stop and between chapters, links to a stop with slow data, unknown chapters and stops, a chapter that failed once, reduced motion.
- Not checked: whether each group's Wikipedia text is about the right thing (Wikipedia refused requests from the cloud), a real phone, Safari, Firefox.
