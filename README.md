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

`npm run build` produces a fully static site in `dist/`; `npm start` serves it (this is what
Railway should run: build command `npm run build`, start command `npm start`).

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

See `docs/DATA.md`. Short version: append a flight to `data/flights/<year>.yaml`, add any new
people to `data/people.yaml`, run `npm run validate`, fix what it tells you. The validator
simulates the entire timeline so inconsistent crew lists cannot slip through. `CLAUDE.md`
contains the same recipe phrased for an AI assistant.
