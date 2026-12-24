# The Population of Space

A data explorer for the human presence in space, mission by mission and person by person,
since Vostok 1.

- **Explorer**: one set of controls over seven views (over time, in orbit on any date, people, ages,
  map, missions, side by side), each divided by sex, nationality, age, location (ISS, Tiangong, Mir,
  the Moon…), launch nation, sector, experience or birth decade. Any view can be filtered, linked to
  and downloaded as CSV.
- **Stories**: women, nations and generations in space.

## Run it

```
npm install
npm run dev          # http://localhost:5174
```

`npm run build` produces a fully static site in `dist/`; `npm start` serves it. The live site,
populationofspace.com, is hosted on Cloudflare (`wrangler.jsonc`) and updates on every push to `main`.

## Layout

```
data/                YAML source of truth (people, flights per year, lookups) — see docs/DATA.md
scripts/             build-data.ts (validate + compile), build-images.mjs, build-land.mjs,
                     import-xlsx.py (one-off migration)
src/lib/data/        types, loader, aggregation engine, breakdowns and lenses, curated story moments
src/lib/viz/         the figures shared by every page
src/lib/charts/      TimeChart.svelte — the animated stacked/line/share chart
src/lib/views/       Home, Explorer, About, and stories/
public/data/         dataset.json (generated, gitignored)
public/img/          original photographs and flags, and the WebP files the pages load
```

## Extending the data

The source data is plain YAML under `data/`: one file of people, one file of flights per year, and
small lookup tables for nations, destinations and launch sites. To add a mission:

1. Append the flight to `data/flights/<year>.yaml`.
2. Add any new people to `data/people.yaml`.
3. Run `npm run validate` and fix what it tells you.

The validator simulates the whole timeline and refuses anything inconsistent: someone launching while
already in space, a landing without a launch, an unknown person. That makes it a task an AI assistant
can do reliably from a Wikipedia page.

`docs/DATA.md` has the schema and the step-by-step recipe; `CLAUDE.md` has the same recipe phrased for
an AI assistant.
