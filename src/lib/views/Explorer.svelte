<script lang="ts">
  /**
   * The explorer: seven views of one selection. The lens (how people are divided and coloured), the
   * filters, the years and the suborbital switch are shared by every view and mirrored to the
   * address bar, so any state can be linked to. A view's code is fetched when it is first opened.
   */
  import TimeChart, { type ChartMode } from '$lib/charts/TimeChart.svelte';
  import { DIMENSIONS, dimensionById } from '$lib/data/dimensions';
  import { METRICS, aggregate, metricById, type MetricId, type Resolution } from '$lib/data/engine';
  import { filterText, lensFor, matcher, parseFilter, type Filter } from '$lib/data/lens';
  import type { Backdrop as Photo, Moment } from '$lib/data/story';
  import { orbital, still, yearOf } from '$lib/data/time';
  import type { Dataset } from '$lib/data/types';
  import { ERAS } from '$lib/eras';
  import { VIEWS, type ViewId } from '$lib/explorer';
  import { fmtDate, fmtDateTime, fmtDays, fmtInt, fmtMonth, fmtPct, fmtValue, fmtYear, fmtYears } from '$lib/format';
  import { untrack } from 'svelte';
  import { router, type Route } from '$lib/router.svelte';
  import Backdrop from '$lib/viz/Backdrop.svelte';
  import Brush from '$lib/viz/Brush.svelte';
  import Filters from '$lib/viz/Filters.svelte';
  import Flag from '$lib/viz/Flag.svelte';
  import Key from '$lib/viz/Key.svelte';
  import type { Arrangement } from '$lib/viz/People.svelte';

  let { ds }: { ds: Dataset } = $props();
  // svelte-ignore state_referenced_locally
  const data = ds;
  const [MIN, MAX] = [1961, yearOf(data.dataEnd)];

  // ---------------------------------------------------------------- the views
  const once = <T,>(f: () => Promise<T>) => {
    let p: Promise<T> | undefined;
    return () => (p ??= f());
  };
  const LOAD = {
    orbit: once(() => import('$lib/viz/Orbit.svelte')),
    people: once(() => import('$lib/viz/People.svelte')),
    ages: once(() => import('$lib/viz/Lexis.svelte')),
    map: once(() => import('$lib/viz/WorldMap.svelte')),
    missions: once(() => import('$lib/viz/Missions.svelte')),
    compare: once(() => import('$lib/viz/Compare.svelte')),
  };
  const PHOTOS: Photo[] = [
    { id: 'time', path: 'photos/iss-2011', credit: 'NASA · S134-E-010137 · The ISS from a departing Soyuz, 23 May 2011', pos: 'center' },
    { id: 'orbit', path: 'women/bg-tiangong', credit: 'China Manned Space Engineering Office · Tiangong from Shenzhou 15, 2023 · CC BY 4.0', pos: 'center' },
    { id: 'people', path: 'photos/iss-thirteen-2009', credit: 'NASA · STS-127 and Expedition 20 crews aboard the ISS, July 2009', pos: 'center 40%' },
    { id: 'ages', path: 'photos/glenn-sts95-1998', credit: 'NASA · John Glenn aboard Discovery, STS-95, 1998', pos: 'center 25%' },
    { id: 'map', path: 'photos/mmu-1984', credit: 'NASA · S84-27031 · Bruce McCandless flying untethered, February 1984', pos: 'center' },
    { id: 'missions', path: 'photos/apollo-11-launch', credit: 'NASA · GPN-2000-000630 · Apollo 11 lifts off, 16 July 1969', pos: 'center 30%' },
    { id: 'compare', path: 'women/bg-mir', credit: 'NASA · STS071-S-072 · Atlantis docked to Mir, seen from Soyuz, 4 July 1995', pos: 'center' },
  ];

  // ---------------------------------------------------------------- state, from the address bar and back to it
  const q = router.query;
  const year = (v: string | null, or: number) => (v && Number.isFinite(+v) ? Math.max(MIN, Math.min(MAX, Math.round(+v))) : or);
  const oneOf = <T extends string>(v: string | null, list: readonly T[], or: T): T => (list.includes(v as T) ? (v as T) : or);
  // Links from before the views were brought together: a ring chart is now a comparison, and one
  // filter was spelled in two parameters.
  const old = q.get('fd') && q.get('fv') ? { [dimensionById(q.get('fd')!).id]: q.get('fv')!.split(',').filter(Boolean) } : {};

  let view = $state<ViewId>(q.get('c') === 'ring' ? 'compare' : oneOf(q.get('view'), VIEWS.map((v) => v.id), 'time'));
  let by = $state(q.get('by') ? dimensionById(q.get('by')!).id : 'nationality');
  let filter = $state.raw<Filter>({ ...old, ...parseFilter(q.get('f')) });
  let from = $state(year(q.get('from'), MIN));
  // svelte-ignore state_referenced_locally
  let to = $state(Math.max(from, year(q.get('to'), MAX)));
  /** The reader's own choice about suborbital flights; until they make one it follows what is being added up. */
  let choice = $state<boolean | null>(q.get('sub') === '0' ? false : q.get('sub') === '1' ? true : null);
  // Over time
  let metric = $state<MetricId>(metricById(q.get('m') ?? '').id);
  let res = $state<Resolution>(oneOf(q.get('r'), ['year', 'month', 'exact'], 'year'));
  let chart = $state<ChartMode>(oneOf(q.get('c'), ['stacked', 'line', 'share'], 'stacked'));
  let bands = $state(q.get('nb') !== '1');
  // The other views
  let t = $state(Date.parse(q.get('t') ?? '') || data.dataEnd);
  let table = $state(q.get('table') === '1');
  let arrangement = $state<Arrangement>(oneOf(q.get('mode'), ['first', 'days', 'age', 'group'], 'first'));
  let missions = $state<'year' | 'length'>(oneOf(q.get('mode'), ['year', 'length'], 'year'));
  let sizing = $state<'people' | 'days'>('people');
  let mean = $state(q.get('mean') === '1');
  let split = $state(q.get('split') ?? 'time');

  $effect(() => {
    const p: Record<string, string> = {};
    if (view !== 'time') p.view = view;
    p.by = by;
    const f = filterText(filter);
    if (f) p.f = f;
    if (from !== MIN) p.from = String(from);
    if (to !== MAX) p.to = String(to);
    if (choice !== null) p.sub = choice ? '1' : '0';
    if (view === 'time') {
      if (metric !== 'population') p.m = metric;
      if (res !== 'year') p.r = res;
      if (chart !== 'stacked') p.c = chart;
      if (!bands) p.nb = '1';
    }
    if (view === 'orbit' && t < data.dataEnd) p.t = new Date(t).toISOString().slice(0, 16) + 'Z';
    if (view === 'people' && arrangement !== 'first') p.mode = arrangement;
    if (view === 'missions' && missions !== 'year') p.mode = missions;
    if (view === 'ages' && mean) p.mean = '1';
    if (view === 'compare' && split !== 'time') p.split = split;
    if (table && ['time', 'people', 'missions'].includes(view)) p.table = '1';
    // While the date runs, the address waits for it to settle: browsers refuse a page that rewrites it on every frame.
    if (view !== 'orbit') return untrack(() => router.replaceQuery(p));
    const id = setTimeout(() => router.replaceQuery(p), 200);
    return () => clearTimeout(id);
  });

  // ---------------------------------------------------------------- the selection
  const lens = $derived(lensFor(data, by, filter.nationality ?? []));
  const pass = $derived(matcher(filter));
  const [a, b] = $derived([Date.UTC(from, 0, 1), Math.min(Date.UTC(to + 1, 0, 1), data.dataEnd)]);
  /** Every stay the filters keep, suborbital or not. */
  const pool = $derived(data.stays.filter(pass));
  /** Whether a value belongs to suborbital flights alone, as some nations do. */
  const hopsOnly = (dimension: string, key: string) => {
    const mine = data.stays.filter((s) => dimensionById(dimension).key(s) === key);
    return mine.length > 0 && !mine.some(orbital);
  };
  // Totals of people leave out suborbital flights; time in space, and who was up on a date, take them
  // in. So does a filter that would otherwise have nothing to show.
  const heads = $derived(view === 'time' ? metricById(metric).heads : view === 'map' ? sizing === 'people' : view !== 'orbit' && view !== 'ages');
  const wanted = $derived(!pool.some(orbital) || Object.entries(filter).some(([id, keys]) => keys.some((k) => hopsOnly(id, k))));
  const suborbital = $derived(choice ?? (!heads || wanted));
  /** Those on show, whatever the years. */
  const matched = $derived(suborbital ? pool : pool.filter(orbital));
  /** Those launched in the chosen years. */
  const chosen = $derived(matched.filter((s) => s.start >= a && s.start < b));
  /** The same with suborbital flights either way, for the views that keep room for them. */
  const cast = $derived(pool.filter((s) => s.start >= a && s.start < b));
  const people = $derived(new Set(chosen.map((s) => s.person.id)).size);
  const days = $derived(chosen.reduce((n, s) => n + s.days, 0));
  const allDays = $derived(data.stays.reduce((n, s) => n + (s.start >= a && s.start < b ? s.days : 0), 0));

  /** People in each category of the lens, counting what choosing it would add. One that only
   *  hidden suborbital flyers have stays listed, with none, so the legend keeps its shape. */
  const counts = $derived.by(() => {
    const rest = matcher({ ...filter, [by]: [] });
    const who = new Map<string, Set<string>>();
    for (const s of data.stays) {
      if (s.start < a || s.start >= b || !rest(s)) continue;
      const k = lens.key(s);
      const list = who.get(k) ?? who.set(k, new Set()).get(k)!;
      if (suborbital || orbital(s)) list.add(s.person.id);
    }
    return new Map([...who].map(([k, v]) => [k, v.size]));
  });
  let lit = $state<string | null>(null);

  function toggle(dimension: string, key: string) {
    const had = filter[dimension] ?? [];
    // With two values, choosing one replaces the other: both together would be no filter at all.
    const pair = new Set(data.stays.map(dimensionById(dimension).key)).size <= 2;
    const next = had.includes(key) ? had.filter((k) => k !== key) : pair ? [key] : [...had, key];
    if (choice === false && next.includes(key) && hopsOnly(dimension, key)) choice = null;
    filter = { ...filter, [dimension]: next };
  }
  const kept = $derived(
    Object.entries(filter).flatMap(([id, keys]) => keys.map((key) => ({ id, key, label: key === 'other' && id === 'nationality' ? 'Other nations' : dimensionById(id).labelOf(key, data) }))),
  );
  let filters: Filters;

  // ---------------------------------------------------------------- moments, for the lenses that have a story
  const TOLD: Record<string, { route: Route; title: string; moments: () => Promise<Moment[]> }> = {
    sex: { route: 'women-in-space', title: 'Women in space', moments: () => import('$lib/data/women').then((m) => m.WOMEN_IN_SPACE_MOMENTS) },
    nationality: { route: 'nations-in-space', title: 'Nations in space', moments: () => import('$lib/data/nations').then((m) => m.NATION_MOMENTS) },
    age: { route: 'generations-in-space', title: 'Generations in space', moments: () => import('$lib/data/generations').then((m) => m.GENERATION_MOMENTS) },
  };
  const story = $derived(TOLD[by]);
  let told = $state.raw<{ by: string; list: Moment[] }>({ by: '', list: [] });
  $effect(() => {
    const id = by;
    void TOLD[id]?.moments().then((list) => (told = { by: id, list }));
  });
  const marks = $derived.by(() => {
    if (told.by !== by) return [];
    // Only what the filters keep. The moments for sex are all about women.
    const flights = new Set(matched.filter((s) => by !== 'sex' || s.person.sex === 'F').map((s) => s.up.id));
    return told.list.flatMap((moment) => (flights.has(moment.flight) ? [{ t: Date.parse(data.flightById.get(moment.flight)!.launch), moment }] : []));
  });

  // ---------------------------------------------------------------- over time
  const m = $derived(metricById(metric));
  const effectiveRes = $derived<Resolution>(!m.supportsExact && res === 'exact' ? 'month' : res);
  const agg = $derived(view === 'time' ? aggregate(data, { metric, dimension: lens, resolution: effectiveRes, from: a, to: b, filter: (s) => (suborbital || orbital(s)) && pass(s) }) : null);
  const period = (i: number) => {
    const d = new Date(agg!.x[i]);
    return agg!.resolution === 'year' ? fmtYear(d) : agg!.resolution === 'month' ? fmtMonth(d) : fmtDateTime(d);
  };

  // ---------------------------------------------------------------- room for the figure
  let innerHeight = $state(900);
  let innerWidth = $state(1440);
  let head = $state(230);
  let foot = $state(120);
  const narrow = $derived(innerWidth < 900);
  /** What is left between the controls and the dock. Where that is too little, the dock scrolls with the page. */
  const room = $derived(innerHeight - 78 - head - (view === 'orbit' ? 142 : view === 'people' || view === 'missions' ? 86 : 54) - foot - 40);
  const stuck = $derived(!narrow && room >= 300);
  const height = $derived(narrow ? 330 : Math.max(stuck ? 300 : 380, Math.min(620, room)));

  const TITLES: Record<Exclude<ViewId, 'time'>, string> = $derived({
    orbit: 'Who is in space',
    people: suborbital ? 'Everyone who has flown' : 'Everyone who has reached orbit',
    ages: 'Ages in space',
    map: 'Where they come from',
    missions: suborbital ? 'Every crewed mission' : 'Every crewed mission to orbit',
    compare: 'Side by side',
  });
  const title = $derived(view === 'time' ? m.label : TITLES[view]);

  // ---------------------------------------------------------------- taking it away
  function csv() {
    const day = (v: number) => new Date(v).toISOString();
    const nation = (c: string) => data.nationByCode.get(c)?.name ?? c;
    const rows: (string | number)[][] =
      view === 'time' && agg
        ? [['period', ...agg.series.map((s) => s.label), 'total'], ...agg.x.map((_, i) => [period(i), ...agg!.series.map((s) => s.values[i].toFixed(3)), agg!.total[i].toFixed(3)])]
        : [
            ['name', 'sex', 'nationality', 'born', 'age at launch', 'flight up', 'launch', 'flight down', 'landing', 'days', 'destination', 'launched by', 'sector'],
            ...chosen.map((s) => [
              s.person.name,
              s.person.sex,
              s.person.nationality.map(nation).join('; '),
              s.person.born ?? '',
              s.age === null ? '' : s.age.toFixed(1),
              s.up.name,
              day(s.start),
              s.ongoing ? '' : (s.down?.name ?? ''),
              s.ongoing ? '' : day(s.end),
              s.days.toFixed(3),
              data.destById.get(s.up.destination)?.name ?? s.up.destination,
              nation(s.up.launch_nation),
              s.up.sector,
            ]),
          ];
    const text = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `population-of-space_${view === 'time' ? `${metric}_by-${by}_${effectiveRes}` : 'stays'}_${from}-${to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
  let copied = $state(false);
  async function copy() {
    await navigator.clipboard?.writeText(location.href);
    copied = true;
    setTimeout(() => (copied = false), 1800);
  }
  // The two rows of choices: arrow keys move along them, and on a phone they scroll to the choice.
  const LENSES = [...DIMENSIONS.slice(1), DIMENSIONS[0]];
  let tabs: HTMLElement;
  let lenses: HTMLElement;
  function centre(row: HTMLElement, smooth: boolean) {
    const el = row.querySelector<HTMLElement>('.on');
    if (el) row.scrollTo({ left: el.offsetLeft - row.offsetLeft - (row.clientWidth - el.offsetWidth) / 2, behavior: smooth && !still ? 'smooth' : 'auto' });
  }
  let opened = false;
  $effect(() => {
    void [view, by];
    centre(tabs, opened);
    centre(lenses, opened);
    opened = true;
  });
  function onArrow(e: KeyboardEvent) {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const list = [...(e.currentTarget as HTMLElement).querySelectorAll('button')];
    const next = list[(list.findIndex((b) => b.classList.contains('on')) + d + list.length) % list.length];
    next.click();
    next.focus();
  }
</script>

<svelte:window bind:innerHeight bind:innerWidth />

{#snippet wait()}<div class="wait" style:height="{height}px"></div>{/snippet}

<Backdrop photos={PHOTOS} current={view} dim credited={false} />

<div class="explorer container">
  <h1 class="visually-hidden">Explorer</h1>
  <div bind:clientHeight={head}>
    <div class="top">
      <!-- svelte-ignore a11y_interactive_supports_focus -->
      <div class="tabs scroll-x" role="tablist" aria-label="View" bind:this={tabs} onkeydown={onArrow} tabindex="-1">
        {#each VIEWS as v (v.id)}
          <button
            role="tab"
            aria-selected={view === v.id}
            tabindex={view === v.id ? 0 : -1}
            class:on={view === v.id}
            onclick={() => (view = v.id)}
            onpointerenter={() => v.id !== 'time' && void LOAD[v.id]()}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={v.icon} /></svg>{v.label}
          </button>
        {/each}
      </div>
      <div class="actions">
        <button class="btn" onclick={csv} title="Download the data on show"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M4 20h16" /></svg><span>CSV</span></button>
        <button class="btn" onclick={copy} title="Copy a link to exactly this view" aria-live="polite"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={copied ? 'm5 12.5 5 5L19.5 7' : 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5'} /></svg><span>{copied ? 'Copied' : 'Link'}</span></button>
      </div>
    </div>

    <div class="heading">
      <h2>{title}</h2>
      <dl>
        <div><dt>{people === 1 ? 'person' : 'people'}</dt><dd>{fmtInt(people)}</dd></div>
        <div><dt>{chosen.length === 1 ? 'seat' : 'seats'}</dt><dd>{fmtInt(chosen.length)}</dd></div>
        <div><dt>in space</dt><dd>{days >= 1461 ? fmtYears(days) : fmtDays(days)}</dd></div>
        {#if kept.length}<div><dt>of all time in space</dt><dd>{days > 0 && days / allDays < 0.005 ? '<1%' : fmtPct(days / Math.max(1e-9, allDays))}</dd></div>{/if}
      </dl>
    </div>

    <div class="bars">
      <div class="lens scroll-x" role="radiogroup" aria-label="Divide by" bind:this={lenses} onkeydown={onArrow} tabindex="-1">
        <span aria-hidden="true">Divide by</span>
        {#each LENSES as d (d.id)}
          <button role="radio" aria-checked={by === d.id} tabindex={by === d.id ? 0 : -1} class:on={by === d.id} title={d.hint} onclick={() => (by = d.id)}>{d.id === 'none' ? 'Nothing' : d.short}</button>
        {/each}
      </div>
      <div class="tools">
        {#if story && !kept.length}<a class="told" href={router.href(story.route)}>{story.title} <span aria-hidden="true">→</span></a>{/if}
        {#if kept.length}
          <div class="kept" role="group" aria-label="Filters in use">
            {#each kept as k (k.id + k.key)}
              <button class="chip" onclick={() => toggle(k.id, k.key)} aria-label="Remove filter: {k.label}">{#if k.id === 'nationality' && k.key.length === 2}<Flag code={k.key} w={18} />{/if}{k.label}<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="m2 2 6 6M8 2 2 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg></button>
            {/each}
          </div>
        {/if}
        <button class="btn filter" onclick={() => filters.open()}><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 4h12M4.5 8h7M6.7 12h2.6" /></svg><span>Filter</span></button>
      </div>
      <div class="legend"><Key {lens} {counts} picked={filter[by] ?? []} bind:highlight={lit} onpick={(k) => toggle(by, k)} label="Categories. Select one to keep only that, more to add them." /></div>
    </div>
  </div>

  <section class="stage" aria-label={title}>
    {#if view === 'time' && agg}
      <div class="controls">
        <div class="seg scroll-x" role="group" aria-label="Measure">
          {#each METRICS as x (x.id)}<button class:on={metric === x.id} aria-pressed={metric === x.id} title={x.hint} onclick={() => (metric = x.id)}>{x.short}</button>{/each}
        </div>
        <div class="pair scroll-x">
          <div class="seg" role="group" aria-label="Chart">
            {#each [['stacked', 'Stacked'], ['line', 'Lines'], ['share', 'Share']] as const as [id, label] (id)}<button class:on={!table && chart === id} aria-pressed={!table && chart === id} onclick={() => ((chart = id), (table = false))}>{label}</button>{/each}
            <button class:on={table} aria-pressed={table} onclick={() => (table = !table)}>Table</button>
          </div>
          <div class="seg" role="group" aria-label="Every">
            {#each [['year', 'Year'], ['month', 'Month'], ['exact', 'Event']] as const as [id, label] (id)}
              {#if id !== 'exact' || m.supportsExact}<button class:on={effectiveRes === id} aria-pressed={effectiveRes === id} onclick={() => (res = id)}>{label}</button>{/if}
            {/each}
          </div>
          {#if chart === 'line' && !table && m.id === 'population' && effectiveRes !== 'exact'}<label class="check"><input type="checkbox" bind:checked={bands} /> Lowest to highest</label>{/if}
        </div>
      </div>
      {#if table}
        <div class="table" style:height="{height}px">
          <table>
            <thead><tr><th>Period</th>{#each agg.series as s (s.key)}<th class="num">{s.label}</th>{/each}{#if agg.series.length > 1}<th class="num">Total</th>{/if}</tr></thead>
            <tbody>
              {#each agg.x as x, i (x)}
                <tr><td>{period(i)}</td>{#each agg.series as s (s.key)}<td class="num">{fmtValue(s.values[i])}</td>{/each}{#if agg.series.length > 1}<td class="num"><b>{fmtValue(agg.total[i])}</b></td>{/if}</tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <TimeChart
          {agg}
          mode={chart}
          {bands}
          {marks}
          {height}
          unit={m.unit}
          highlight={lit}
          min={narrow ? Math.min(940, (to - from + 1) * 14) : 0}
          yearBounds={[MIN, MAX]}
          onrange={narrow ? undefined : (f, u) => ([from, to] = [f, u])}
        />
      {/if}
    {:else if view === 'orbit'}
      {#await LOAD.orbit()}{@render wait()}{:then { default: Orbit }}<Orbit {ds} stays={matched} {lens} bind:t from={a} to={b} marks={marks.map((x) => x.t)} highlight={lit} height={narrow ? undefined : height} />{/await}
    {:else if view === 'people'}
      {#await LOAD.people()}{@render wait()}{:then { default: People }}<People {ds} stays={cast} {suborbital} {lens} groupBy={by === 'none' ? lensFor(ds, 'nationality') : lens} bind:mode={arrangement} bind:table highlight={lit} from={a} to={b} height={narrow ? undefined : height} />{/await}
    {:else if view === 'ages'}
      <div class="controls"><label class="check"><input type="checkbox" bind:checked={mean} /> Average age in orbit</label></div>
      {#await LOAD.ages()}{@render wait()}{:then { default: Lexis }}<Lexis {ds} stays={matched} {lens} from={a} to={b} highlight={lit} {mean} height={height + (narrow ? 60 : 10)} />{/await}
    {:else if view === 'map'}
      {#await LOAD.map()}{@render wait()}{:then { default: WorldMap }}<WorldMap {ds} stays={cast} {suborbital} bind:sizing {lens} highlight={lit} to={b} height={narrow ? undefined : height + 50} onpick={(c) => toggle('nationality', c)} />{/await}
    {:else if view === 'missions'}
      {#await LOAD.missions()}{@render wait()}{:then { default: Missions }}<Missions {ds} stays={cast} {suborbital} {lens} highlight={lit} from={a} to={b} bind:mode={missions} bind:table height={narrow ? undefined : height} />{/await}
    {:else if view === 'compare'}
      {#await LOAD.compare()}{@render wait()}{:then { default: Compare }}<Compare {ds} stays={chosen} {lens} splits={DIMENSIONS.map((d) => d.id).filter((id) => id !== 'none' && id !== by)} bind:split highlight={lit} from={a} to={b} limit={20} onpick={(k) => toggle(by, k)} />{/await}
    {/if}
  </section>

  <div class="dock" class:stuck class:flush={stuck && (view === 'compare' || (table && view !== 'time'))} bind:clientHeight={foot}>
    <Brush strip={view !== 'orbit'} {lens} stays={matched} {from} {to} min={MIN} max={MAX} highlight={lit} presets={ERAS.map((e) => ({ name: e.name, from: e.from, to: e.to ?? MAX }))} onchange={(f, u) => ([from, to] = [f, u])}>
      <label class="check"><input type="checkbox" bind:checked={() => suborbital, (v) => (choice = v)} /> Suborbital flights</label>
    </Brush>
  </div>

  <p class="foot">
    {#if story}<a href={router.href(story.route)}>{story.title}</a> tells the story behind this breakdown.{/if}
    {view === 'time' ? m.hint : view === 'orbit' ? 'Each orbit round the Earth has its real tilt. Distances are not to scale.' : 'Years are launch years.'}
    {lens.hint}
    Data through {fmtDate(new Date(ds.dataEnd))}. Photograph: {PHOTOS.find((p) => p.id === view)?.credit}.
  </p>
</div>

<Filters bind:this={filters} {ds} {filter} {suborbital} {people} onpick={toggle} onclear={() => (filter = {})} />

<style>
  .explorer {
    position: relative;
    z-index: 1;
    padding-top: 78px;
    padding-bottom: 8px;
  }
  .top,
  .heading,
  .bars {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px 24px;
  }
  .tabs {
    display: flex;
    gap: 2px;
    padding: 4px;
    border: 1px solid var(--line);
    border-radius: 13px;
    background: rgba(8, 11, 22, 0.78);
  }
  .tabs button {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 38px;
    padding: 0 15px 0 12px;
    border: 0;
    border-radius: 9px;
    background: none;
    color: var(--ink-2);
    font-size: 0.92rem;
    font-weight: 500;
  }
  .tabs button:hover {
    color: var(--ink);
    background: var(--bg-muted);
  }
  .tabs button.on {
    color: #0a0d18;
    background: var(--ink);
  }
  .actions,
  .kept {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .actions {
    flex: none;
  }
  .kept {
    justify-content: flex-end;
  }
  .bars {
    flex-wrap: wrap;
    gap: 6px 18px;
  }
  .tools {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-left: auto;
  }
  .told {
    margin-right: 10px;
    font-size: 0.88rem;
    white-space: nowrap;
  }
  .heading {
    align-items: baseline;
    flex-wrap: wrap;
    margin: 18px 0 10px;
  }
  .heading h2 {
    margin: 0;
    font-size: clamp(2rem, 3.4vw, 2.9rem);
  }
  dl {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 26px;
    margin: 0;
  }
  dl div {
    display: flex;
    flex-direction: row-reverse;
    align-items: baseline;
    gap: 7px;
  }
  dt {
    color: var(--ink-2);
    font-size: 0.86rem;
  }
  dd {
    margin: 0;
    font-family: var(--font-display);
    font-size: 1.7rem;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .lens {
    display: flex;
    align-items: center;
    gap: 2px;
    flex: 1 1 auto;
    min-width: 0;
  }
  .lens span {
    flex: none;
    margin-right: 8px;
    font-size: 0.86rem;
    color: var(--ink-2);
  }
  .lens button {
    flex: none;
    height: 34px;
    padding: 0 12px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: none;
    color: var(--ink-2);
    font-size: 0.92rem;
    font-weight: 500;
  }
  .lens button:hover {
    color: var(--ink);
  }
  .lens button.on {
    color: var(--ink);
    border-color: var(--gold);
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 32px;
    padding: 0 11px 0 12px;
    border: 0;
    border-radius: 16px;
    background: var(--ink);
    color: #0a0d18;
    font-size: 0.86rem;
    font-weight: 500;
  }
  .chip:hover {
    background: #fff;
  }
  .legend {
    flex: 1 0 100%;
    min-height: 32px;
    margin-bottom: 12px;
  }
  .pair {
    display: contents;
  }
  .stage {
    min-height: 400px;
    margin-bottom: 26px;
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
    margin-bottom: 14px;
  }
  .dock.stuck {
    position: sticky;
    bottom: 14px;
  }
  .dock {
    z-index: 4;
    padding: 10px 18px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: #080b16;
    box-shadow: 0 -12px 40px rgba(4, 6, 13, 0.5);
  }
  /* Over a list that scrolls beneath it, there is no gap for rows to show through. */
  .dock.flush {
    bottom: 0;
    border-bottom: 0;
    border-radius: var(--radius) var(--radius) 0 0;
  }
  .foot {
    max-width: 110ch;
    margin: 26px 0 0;
    font-size: 0.8rem;
    color: var(--ink-2);
  }
  button:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 1px;
  }
  @media (max-width: 899px) {
    .explorer {
      padding-top: 66px;
    }
    .top {
      gap: 8px;
    }
    .tabs {
      margin: 0 0 0 calc(-1 * var(--gutter));
      padding-left: var(--gutter);
      border-left: 0;
      border-radius: 0 13px 13px 0;
      min-width: 0;
    }
    .actions .btn,
    .filter {
      width: 40px;
      height: 40px;
      padding: 0;
      justify-content: center;
      gap: 0;
    }
    .actions span,
    .filter span {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
    .actions {
      flex-wrap: nowrap;
    }
    .heading {
      margin: 14px 0 6px;
    }
    dl {
      gap: 2px 16px;
    }
    dd {
      font-size: 1.4rem;
    }
    /* The filter button heads the row of categories, which are filters themselves. */
    .bars {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 8px 10px;
      margin-bottom: 14px;
    }
    .tools {
      display: contents;
    }
    .told {
      display: none;
    }
    .lens {
      grid-column: 1 / -1;
      margin: 0 calc(-1 * var(--gutter));
      padding: 0 var(--gutter);
    }
    .lens button {
      height: 40px;
    }
    .filter {
      grid-area: 2 / 1;
    }
    .legend {
      grid-area: 2 / 2;
      display: flex;
      align-items: center;
      margin: 0;
    }
    .legend :global(.key) {
      flex: 1;
      min-width: 0;
      margin-left: 0;
      padding-left: 0;
    }
    .kept {
      grid-column: 1 / -1;
      justify-content: flex-start;
    }
    .controls {
      gap: 8px;
    }
    .controls > .seg,
    .pair {
      margin: 0 calc(-1 * var(--gutter));
      max-width: calc(100% + 2 * var(--gutter));
    }
    .controls > .seg {
      flex-wrap: nowrap;
      width: auto;
      border-width: 0;
      border-radius: 0;
      padding: 3px var(--gutter);
      background: none;
    }
    .controls .seg button {
      height: 36px;
      padding: 0 12px;
    }
    .pair {
      display: flex;
      flex-wrap: nowrap;
      align-items: center;
      gap: 8px;
      padding: 0 var(--gutter);
    }
    .pair > :global(*) {
      flex: none;
    }
    .pair .seg {
      flex-wrap: nowrap;
    }
    .dock {
      margin: 0 calc(-0.5 * var(--gutter));
      padding: 10px 12px;
    }
  }
</style>
