# The Population of Space

A static data-explorer website tracking the human presence in space, mission by mission and
person by person, since 1961. Think "Our World in Data" for people in orbit.

## Stack

- Vite + Svelte 5 (runes) + TypeScript. No SSR, no Next.js.
- Figures are hand-rolled SVG and canvas with d3 helpers, no chart library. `src/lib/viz/` holds the
  kit every page is built from (globe, timeline, map, dots, flows, pyramid and so on; each file opens
  with a comment saying what it draws). `src/lib/charts/TimeChart.svelte` is the stacked/line/share
  chart and animates between any two aggregates.
- Every figure takes the stays to show and a *lens* (`src/lib/data/lens.ts`): one breakdown with a
  fixed list of categories and colours. A colour always means the same category, whatever the page,
  filter or dates. Nine nations have a colour; the rest are "Other nations".
- All aggregation happens client-side in `src/lib/data/engine.ts` from ~1.5k "stays" (one
  person's continuous stint in space). Adding a breakdown = adding an entry to
  `src/lib/data/dimensions.ts`, and it appears in every explorer view and in the filters; adding a
  measure = extending `METRICS` in `engine.ts`.
- The explorer (`src/lib/views/Explorer.svelte`) is one set of controls over seven views, listed in
  `src/lib/explorer.ts`. Lens, filters and years carry over from view to view. The old `/people` and
  `/missions` addresses open its views of the same name.
- Totals of people leave out suborbital flights until the reader ticks the box; totals of time, and views of
  one date, include them. In the explorer the default is `suborbital` in `Explorer.svelte` (`heads` on a
  metric says it counts people), and `sub=0`/`sub=1` in the address records the reader's own choice. The map,
  people and missions figures take every stay plus a `suborbital` flag, and keep room for the hidden dots, so
  that ticking the box moves nobody else (`src/lib/viz/pack.ts`).
- The globe (`src/lib/viz/Globe.svelte`) shows one date, `t`, and smears people along their orbits by how
  fast that date moves, so it takes everyone who may be shown, not only those up on the day. Views move
  their date with `Travel` (`src/lib/viz/travel.svelte.ts`): it gathers and loses speed along an S-curve
  and never goes faster than four years a second (`TOP` in `run.ts`), except when played at 4×. Playback
  speeds are in `speed.svelte.ts`; the reader's choice holds across pages.
- The three stories (women, nations, generations) live in `src/lib/views/stories/` and share the
  frame `Story.svelte`. Their moments and photographs are curated in `src/lib/data/women.ts`,
  `nations.ts` and `generations.ts`; everything else on the pages is computed from the dataset. When
  a mission update adds a notable first, add it to the story it belongs to (in launch order).
- Source data is YAML under `data/`; `scripts/build-data.ts` validates it and writes
  `public/data/dataset.json` (gitignored, rebuilt on `npm run dev` / `npm run build`; the dev server
  also watches `data/**` and rebuilds on change, see `watchData` in `vite.config.ts`).
- Production: populationofspace.com is a static-assets Worker on Cloudflare (`wrangler.jsonc`), built
  and deployed by Cloudflare on every push to `main`. `public/_headers` and `public/.assetsignore`
  are for it. GitHub Pages also publishes `main`, at nkoren.github.io/population-of-space. Elsewhere,
  `npm run build` then `npm start` (sirv serving `dist/`, SPA fallback) does the same job.

## Commands

```
npm run dev        # rebuild data + Vite dev server on :5174
npm run validate   # check data only (exit 1 with a list of problems)
npm run data       # validate + write public/data/dataset.json
npm run build      # data + production build into dist/
npm run check      # svelte-check
npx tsx scripts/engine-smoke.ts   # numeric sanity check of the engine
node scripts/build-images.mjs     # WebP photographs and the flag sprite; after adding a flag or photo
node scripts/build-land.mjs       # the dotted map; after adding a nation
```

## Extending the dataset (the main recurring task)

Read `docs/DATA.md` first; it defines the schema and semantics. Then:

1. `npm run validate` → note the "data complete through" date.
2. Find all crewed launches after that date. Good sources: Wikipedia "List of human
   spaceflights" (by year) and each mission's article infobox (UTC times, crew, operator).
   Also check whether any flight currently recorded with `landing: null` has since landed.
3. Append flights to `data/flights/<year>.yaml` in launch order, and new people to the end of
   `data/people.yaml`. Look up existing people with `grep -i "<surname>" data/people.yaml`
   before creating a record; ids must be reused, never duplicated.
4. `npm run validate`, fix anything it reports, repeat. A first person from a new country also needs
   a flag and a place on the map; the validator says so (see "Nations and destinations" in
   `docs/DATA.md`).
5. Report what was added, and anything uncertain (missing birth dates, approximate times), in
   `note` fields and in your summary. Never invent a birth date or a landing time.

Conventions that trip people up:
- Station crew who ride down on a different vehicle belong in that vehicle's `crew_down`.
- `sector` is the operator: NASA crew rotations on Crew Dragon are `government`; Axiom,
  Inspiration4, Polaris, Blue Origin are `commercial`.
- Space starts at the 100 km Kármán line. Virgin Galactic flights and the aborted
  Soyuz MS-10 peak below it and are NOT recorded; New Shepard flights cross it and are.
- An orbital flight that didn't go to a station needs its `inclination`; a suborbital one needs a
  `launch_site`. The globe draws both.
- Times are UTC, quoted strings, `YYYY-MM-DDTHH:MM:SSZ`.

## Code conventions

- Svelte 5 runes (`$state`, `$derived`, `$props`), no legacy stores.
- Keep the engine pure; UI state lives in the views. Explorer state is mirrored to the URL
  query string so views are shareable. Old parameters keep working (`old` in `Explorer.svelte`).
- Respect `still` from `src/lib/data/time.ts` (readers who prefer reduced motion) in anything that moves.
- Wide figures go inside `Swipe.svelte`, which scrolls them sideways on phones instead of squeezing them.
- Pages load the WebP files, never the original JPGs in `public/img/`. Every photograph shown is
  credited on its page.
- Prefer editing the YAML over adding special cases in code.
