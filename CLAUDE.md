# Deep Roots: instructions for agents

An interactive guide to the tree of life (`src/views/`, dates from TimeTree) with a second area, Human Story (`src/human/`, `#/human`): the 300,000 years of our species in nine chapters. Vite, React, TypeScript, d3. Static site, live at https://daniel-beachy.github.io/time-tree-v1/. Pushing to `main` publishes it.

## Read first

- `docs/PLAN.md`: the design of Human Story. Section 7 has the content rules, "Fact-check pass" in section 10 the checking protocol. The rest of section 10 says what was built and why.
- `docs/qa/`: what was looked at before the release, and what was left as it is.
- `docs/source-access.md`: which source sites open from a script or the cloud.

## Rules

- **Never invent a fact, date or source.** Every claim in a stop must be in one of its listed sources.
- **Changing a stop's words voids its fact-check**, and the build fails. Open the source, check the new wording, then update the record in `content/human/checks/` with the new hash from `node scripts/human/verify-pack.mjs <chapter>`. Never update a hash without checking.
- **Pictures:** public domain, CC0 or CC BY only, read on the file's own page. No AI pictures.
- **Don't edit `public/data/human/`** by hand: `npm run build` writes it from `content/human/`. Commit both.
- Don't use the data sets under "Do not use" in plan section 6 (their licences don't fit).

## Checks

- Always: `npm run check:human` and `npm run build`.
- After changes on screen (build first, needs Playwright): `npm run check:chapters` (over a minute; `-- --only <chapter> --width 375` is quicker), `check:labels` after map changes, `check:scale` after changes to the long scroll or dates, `check:tree` and `check:bugs` after changes to the Tree of Life pages. Also look at 1440, 1024 and 375 px yourself.

## Things that are easy to get wrong

- Years: positive is CE, negative is BCE, and "N years ago" is stored as `2000 - N`. Format them only with `src/human/lib/time.ts`.
- Human Story updates the address while you scroll, without telling the router. A page that must react to a new address needs `visit` (see `Chapter.tsx`), not only the stop's id.
- Human Story must not load the species tree: it would nearly double its first download.
- Stops run in order of their start year; the validator enforces it.
