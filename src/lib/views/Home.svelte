<script lang="ts">
  /**
   * The front page: who is in space this second, how that number got here, and the ways in to the
   * rest. One lens, chosen in either of its places, colours the whole page.
   */
  import TimeChart from '$lib/charts/TimeChart.svelte';
  import { ageCohort } from '$lib/data/dimensions';
  import { aggregate, headline } from '$lib/data/engine';
  import { lensFor } from '$lib/data/lens';
  import { ageAt } from '$lib/data/people';
  import type { Backdrop as Photo } from '$lib/data/story';
  import { T0, orbital } from '$lib/data/time';
  import type { Dataset, Stay } from '$lib/data/types';
  import { VIEWS } from '$lib/explorer';
  import { fmtClock, fmtDate, fmtInt, fmtPct } from '$lib/format';
  import { router } from '$lib/router.svelte';
  import { CUTS, STORIES } from '$lib/stories';
  import Backdrop from '$lib/viz/Backdrop.svelte';
  import Flag from '$lib/viz/Flag.svelte';
  import Globe from '$lib/viz/Globe.svelte';
  import Key from '$lib/viz/Key.svelte';
  import Presence from '$lib/viz/Presence.svelte';

  let { ds }: { ds: Dataset } = $props();
  // svelte-ignore state_referenced_locally
  const data = ds;
  const h = headline(data);
  const up = h.inSpaceNow;

  // Display only: the crew list was taken at load, and holds until the next launch or landing.
  let now = $state(Date.now());
  $effect(() => {
    if (!up.length) return;
    const id = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(id);
  });
  const asOf = $derived(up.length ? Math.max(data.dataEnd, now) : data.dataEnd);
  const pad = (n: number) => String(n).padStart(2, '0');
  const aloft = (s: Stay) => {
    const t = Math.max(0, Math.floor((asOf - s.start) / 1000));
    return `${Math.floor(t / 86400)}d ${pad(Math.floor(t / 3600) % 24)}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`;
  };
  const place = (s: Stay) => (s.up.destination === 'iss' ? 'ISS' : (data.destById.get(s.up.destination)?.name ?? s.up.destination));
  const nation = (c: string) => data.nationByCode.get(c)?.name ?? c;

  // ---- the lens
  const LENSES = ['nationality', 'sex', 'age', 'destination'];
  let by = $state('nationality');
  const lens = $derived(lensFor(data, by));
  let lit = $state<string | null>(null);
  const counts = $derived.by(() => {
    const n = new Map<string, number>();
    for (const s of up) n.set(lens.key(s), (n.get(lens.key(s)) ?? 0) + 1);
    return n;
  });
  const crew = $derived([...up].sort((a, b) => lens.rank(lens.key(a)) - lens.rank(lens.key(b)) || a.start - b.start));

  // ---- year by year
  const population = $derived(aggregate(data, { metric: 'population', dimension: lens, resolution: 'year', from: T0, to: data.dataEnd }));
  let innerWidth = $state(1440);
  const narrow = $derived(innerWidth < 900);

  // ---- a figure for each story
  // Counts of people and nations are of those who have been to orbit or beyond.
  const flown = data.personStats.filter((p) => p.stays.some(orbital));
  const nations = lensFor(data, 'nationality').order as string[];
  const flags = [...new Set(data.stays.filter(orbital).map((s) => s.person.nationality[0]))];
  const women = flown.filter((p) => p.person.sex === 'F').length;
  const sexes = lensFor(data, 'sex');
  const share = (() => {
    const a = aggregate(data, { metric: 'population', dimension: sexes, resolution: 'year', from: T0, to: data.dataEnd });
    const f = a.series.find((s) => s.key === 'F');
    return a.x.map((_, i) => (a.total[i] && f ? f.values[i] / a.total[i] : 0));
  })();
  const ages = data.stays.flatMap((s) => (s.age === null ? [] : [Math.floor(s.age)]));
  const [young, old] = [Math.min(...ages), Math.max(...ages)];
  const byAge = Array.from({ length: old - young + 1 }, (_, i) => ages.filter((a) => a === young + i).length);
  const cohorts = lensFor(data, 'age');

  // ---- the photograph follows the part of the page crossing mid-screen
  const PHOTOS: Photo[] = [
    { id: 'now', path: 'photos/iss-2011', credit: 'NASA · S134-E-010137 · The ISS from a departing Soyuz, 23 May 2011', pos: 'center 40%' },
    { id: 'years', path: 'photos/apollo-11-launch', credit: 'NASA · GPN-2000-000630 · Apollo 11 lifts off, 16 July 1969', pos: 'center 30%' },
    { id: 'stories', path: 'photos/mmu-1984', credit: 'NASA · S84-27031 · Bruce McCandless flying untethered, February 1984', pos: 'center' },
    { id: 'explore', path: 'women/bg-tiangong', credit: 'China Manned Space Engineering Office · Tiangong from Shenzhou 15, 2023 · CC BY 4.0', pos: 'center' },
  ];
  let part = $state('now');
  const track = (node: HTMLElement, id: string) => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (part = id), { rootMargin: '-50% 0px -49.5% 0px' });
    io.observe(node);
    return { destroy: () => io.disconnect() };
  };
</script>

<svelte:window bind:innerWidth />

{#snippet lenses()}
  <div class="seg" role="group" aria-label="Colour by">
    {#each LENSES as id (id)}<button class:on={by === id} aria-pressed={by === id} onclick={() => (by = id)}>{lensFor(ds, id).short}</button>{/each}
  </div>
{/snippet}

<Backdrop photos={PHOTOS} current={part} dim={part !== 'now'} credited={false} />

<div class="home">
  <header class="container hero" use:track={'now'}>
    <div class="lead">
      <p class="kicker">As of {fmtClock(new Date(asOf))}</p>
      <h1><span class="big">{up.length}</span> {up.length === 1 ? 'person is' : 'people are'} in space right now.</h1>
      <p class="lede">
        Since Yuri Gagarin’s 108-minute flight in 1961, {fmtInt(flown.length)} people from {flags.length} countries have reached orbit, and spent more than {fmtInt(Math.floor(h.totalPersonDays / 365.25))} person-years living and working in space. This site uses demographic data to explore the stories and forces shaping our expansion in space.
      </p>
      <a class="btn primary large" href={router.href('explore')}>Open the explorer <span aria-hidden="true">→</span></a>
    </div>
    <div class="sky">
      <div class="globe"><Globe {ds} stays={up} t={data.dataEnd} {lens} flags={by === 'nationality'} highlight={lit} centred size={1.08} /></div>
      <div class="under">
        {@render lenses()}
        <Key {lens} {counts} bind:highlight={lit} onpick={(k) => router.go('explore', { view: 'orbit', by, f: `${by}.${k}` })} label="In space now. Select one to open it in the explorer." />
      </div>
    </div>
    <ul class="crew" aria-label="In space now">
      {#each crew as s (s.person.id)}
        {@const age = ageAt(s.person, asOf)}
        <li class:dim={lit !== null && lit !== lens.key(s)}>
          <Flag code={s.person.nationality[0]} w={innerWidth > 1340 || narrow ? 33 : 24} />
          <div>
            <b>{#if s.person.wiki}<a href={s.person.wiki} target="_blank" rel="noopener">{s.person.name}</a>{:else}{s.person.name}{/if}</b>
            <span><i style:background={lens.cat(lens.key(s)).color}></i>{place(s)}{age === null ? '' : `, ${Math.floor(age)}`}</span>
            <span class="aloft">{aloft(s)}</span>
          </div>
        </li>
      {/each}
    </ul>
  </header>

  <section class="container" use:track={'years'}>
    <h2>The population of space</h2>
    <div class="presence">
      <Presence {ds} title="Time since orbit was last empty" rows={[{ key: 'all', label: 'Someone', some: 'someone', none: 'nobody', one: 'one person', color: '#f0c674', stays: ds.stays }]} />
    </div>
    <div class="bar">
      <p class="lede">Average number of people in space, by year. The most at once: <b>{h.peak.count}</b>, on {fmtDate(new Date(h.peak.t))}.</p>
      {@render lenses()}
    </div>
    <Key {lens} bind:highlight={lit} onpick={(k) => router.go('explore', { by, f: `${by}.${k}` })} label="Categories. Select one to open it in the explorer." />
    <div class="chart"><TimeChart agg={population} unit="people" height={narrow ? 300 : 340} min={narrow ? 900 : 0} highlight={lit} /></div>
    <a class="more" href={router.href('explore', { by })}>Open this chart in the explorer <span aria-hidden="true">→</span></a>
  </section>

  <section class="container" use:track={'stories'}>
    <h2>Stories</h2>
    <div class="stories">
      {#each STORIES as s (s.id)}
        <a class="story" href={router.href(s.route)}>
          <img src={s.image} alt={s.alt} loading="lazy" decoding="async" />
          <div class="text">
            {#if s.id === 'women'}
              <p class="figure"><b>{fmtInt(women)}</b> of {fmtInt(flown.length)} people who have reached orbit</p>
              <svg class="mini" viewBox="0 0 {share.length} 1" preserveAspectRatio="none" role="img" aria-label="Women’s share of time in space, 1961 to today. Highest: {fmtPct(Math.max(...share))}.">
                {#each share as v, i (i)}
                  <rect x={i + 0.1} width="0.8" y="0" height={1 - v} fill={sexes.cat('M').color} opacity="0.32" />
                  <rect x={i + 0.1} width="0.8" y={1 - v} height={v} fill={sexes.cat('F').color} />
                {/each}
              </svg>
            {:else if s.id === 'nations'}
              <p class="figure"><b>{flags.length}</b> nations have reached orbit, {new Set(up.map((q) => q.person.nationality[0])).size} in space now</p>
              <div class="mini flags" aria-hidden="true">{#each flags as c (c)}<Flag code={c} />{/each}</div>
            {:else}
              <p class="figure"><b>{young} to {old}</b> years old at launch</p>
              <svg class="mini" viewBox="0 0 {byAge.length} {Math.max(...byAge)}" preserveAspectRatio="none" role="img" aria-label="Seats by age at launch, from {young} to {old}.">
                {#each byAge as n, i (i)}<rect x={i + 0.1} width="0.8" y={Math.max(...byAge) - (n ? Math.max(n, 1.5) : 0)} height={n ? Math.max(n, 1.5) : 0} fill={cohorts.cat(ageCohort(young + i)).color} />{/each}
              </svg>
            {/if}
            <h3>{s.title}</h3>
            <p>{s.blurb}</p>
          </div>
        </a>
      {/each}
    </div>
  </section>

  <section class="container" use:track={'explore'}>
    <h2>Explore the data</h2>
    <div class="views">
      {#each VIEWS as v (v.id)}
        <a href={router.href('explore', { view: v.id, by })}>
          <svg width="30" height="30" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={v.icon} /></svg>
          <h3>{v.label}</h3>
          <p>{v.blurb}</p>
        </a>
      {/each}
    </div>
    <div class="cuts scroll-x">
      {#each CUTS as c (c.id)}
        <a href={router.href('explore', c.params)}>
          <img src={c.image} alt={c.alt} loading="lazy" decoding="async" />
          <h3>{c.title}</h3>
          <p>{c.blurb}</p>
        </a>
      {/each}
    </div>
    <details>
      <summary>Photographs</summary>
      <ul>
        {#each PHOTOS as p (p.id)}<li>{p.credit}</li>{/each}
        {#each [...STORIES, ...CUTS] as c (c.id)}<li>{c.alt}: {c.credit}</li>{/each}
      </ul>
    </details>
  </section>
</div>

<style>
  .home {
    position: relative;
    z-index: 1;
  }
  section {
    padding-top: clamp(90px, 14vh, 150px);
  }
  section:last-child {
    padding-bottom: 80px;
  }
  section > h2 {
    margin-bottom: 22px;
    font-size: clamp(2.2rem, 4.4vw, 3.4rem);
  }
  .lede {
    color: var(--ink-2);
  }
  .lede b {
    color: var(--ink);
    font-weight: 600;
  }

  /* ---- now */
  .hero {
    min-height: 100vh;
    min-height: 100svh;
    display: grid;
    grid-template: 'lead sky' 1fr 'crew crew' auto / minmax(0, 560px) minmax(0, 1fr);
    gap: 24px 40px;
    padding-top: 84px;
    padding-bottom: 40px;
  }
  .lead {
    grid-area: lead;
    align-self: center;
  }
  .kicker {
    margin: 0 0 18px;
    font-variant-numeric: tabular-nums;
  }
  h1 {
    margin: 0 0 18px;
    font-size: clamp(2.6rem, 4.3vw, 3.9rem);
    line-height: 1.02;
    text-wrap: balance;
  }
  .big {
    display: block;
    margin-bottom: 4px;
    font-size: clamp(8.5rem, 15vw, 13.5rem);
    line-height: 0.82;
    color: var(--gold);
    text-shadow: 0 0 70px rgba(240, 198, 116, 0.35);
  }
  .lead .lede {
    max-width: 520px;
    margin-bottom: 22px;
    font-size: 1.02rem;
  }
  .sky {
    grid-area: sky;
    display: flex;
    flex-direction: column;
    min-height: 480px;
  }
  .globe {
    position: relative;
    flex: 1;
  }
  .under {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px 26px;
  }
  .crew {
    grid-area: crew;
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 0 24px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .crew li {
    display: flex;
    gap: 12px;
    padding: 11px 0 10px;
    border-top: 1px solid var(--line-strong);
    transition: opacity 0.2s;
  }
  .crew li.dim {
    opacity: 0.35;
  }
  .crew li > div {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0 8px;
    line-height: 1.4;
  }
  .crew b {
    grid-column: 1 / -1;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .crew a {
    color: var(--ink);
  }
  .crew a:hover {
    color: var(--gold);
  }
  .crew span {
    font-size: 0.82rem;
    white-space: nowrap;
    color: var(--ink-2);
  }
  .crew i {
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 6px;
    border-radius: 50%;
  }
  .crew .aloft {
    font-family: var(--font-mono);
    font-size: 0.78rem;
    line-height: 1.55;
    font-variant-numeric: tabular-nums;
  }
  .crew :global(.flag) {
    margin-top: 3px;
  }

  /* ---- year by year */
  .presence {
    margin-bottom: 64px;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 24px;
    margin-bottom: 6px;
  }
  .bar .lede {
    margin: 0;
  }
  .chart {
    margin: 12px 0 14px;
  }

  /* ---- stories */
  .stories {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 18px;
  }
  .story {
    position: relative;
    display: flex;
    align-items: flex-end;
    height: 520px;
    overflow: hidden;
    border: 1px solid var(--line-strong);
    border-radius: 18px;
    background: #0a0d18;
    color: var(--ink);
    transition: border-color 0.2s;
  }
  .story img {
    position: absolute;
    inset: 0 0 auto;
    width: 100%;
    height: 78%;
    object-fit: cover;
    object-position: 50% 22%;
    transition: scale 0.6s cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  .story::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(8, 11, 22, 0) 22%, rgba(8, 11, 22, 0.82) 52%, #080b16 74%);
  }
  .story:hover,
  .story:focus-visible {
    border-color: var(--gold);
    color: var(--ink);
  }
  .story:hover img {
    scale: 1.04;
  }
  .text {
    position: relative;
    z-index: 1;
    width: 100%;
    padding: 22px 24px;
  }
  .text h3 {
    margin: 18px 0 3px;
    font-size: 2rem;
  }
  .text p {
    margin: 0;
    color: var(--ink-2);
  }
  .figure b {
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 3.6rem;
    line-height: 1;
    color: var(--ink);
  }
  .figure b {
    margin-right: 0.12em;
  }
  .mini {
    display: block;
    width: 100%;
    height: 72px;
    margin-top: 10px;
  }
  .flags {
    display: grid;
    grid-template-columns: repeat(13, 1fr);
    align-content: space-between;
    gap: 4px;
    height: auto;
    min-height: 72px;
  }
  .flags :global(.flag) {
    width: 100% !important;
    height: auto !important;
    aspect-ratio: 3 / 2;
  }

  /* ---- ways in to the explorer */
  .views {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    border-top: 1px solid var(--line-strong);
    border-bottom: 1px solid var(--line-strong);
  }
  .views a {
    padding: 22px 16px 20px;
    border-left: 1px solid var(--line);
    color: var(--ink);
    transition: background 0.2s;
  }
  .views a:first-child {
    border-left: 0;
  }
  .views a:hover {
    background: var(--bg-muted);
  }
  .views svg {
    display: block;
    margin-bottom: 14px;
    color: var(--gold);
  }
  .views h3,
  .cuts h3 {
    margin: 0 0 3px;
    font-size: 1.4rem;
  }
  .views p,
  .cuts p {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.4;
    color: var(--ink-2);
  }
  .cuts {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 16px;
    margin-top: 34px;
  }
  .cuts a {
    color: var(--ink);
  }
  .cuts img {
    display: block;
    width: 100%;
    height: 128px;
    margin-bottom: 11px;
    border-radius: 10px;
    object-fit: cover;
    object-position: 50% 30%;
    opacity: 0.86;
    transition: opacity 0.2s;
  }
  .cuts a:hover img {
    opacity: 1;
  }
  .cuts a:hover h3 {
    color: var(--gold);
  }
  a:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 3px;
  }
  details {
    margin-top: 44px;
    font-size: 0.86rem;
    color: var(--ink-2);
  }
  summary {
    cursor: pointer;
  }
  details ul {
    margin: 8px 0 0;
    padding-left: 18px;
  }

  @media (max-width: 1340px) {
    .crew {
      column-gap: 16px;
    }
    .crew li {
      gap: 9px;
    }
    .crew .aloft {
      font-size: 0.72rem;
    }
  }
  @media (max-width: 1240px) {
    .crew {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .views {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .views a {
      border-bottom: 1px solid var(--line);
    }
    .views a:nth-child(5) {
      border-left: 0;
    }
    .cuts {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  @media (max-width: 899px) {
    .hero {
      min-height: 0;
      grid-template: 'lead' auto 'sky' auto 'crew' auto / minmax(0, 1fr);
      gap: 10px;
      padding-top: 78px;
    }
    .kicker {
      margin-bottom: 14px;
      font-size: 0.68rem;
      letter-spacing: 0.1em;
    }
    .big {
      font-size: clamp(7rem, 36vw, 10rem);
    }
    .sky {
      min-height: 0;
    }
    .globe {
      flex: none;
      height: min(330px, 86vw);
      margin: 0 calc(-1 * var(--gutter));
    }
    .under {
      display: grid;
      justify-content: stretch;
      gap: 6px;
    }
    .crew {
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      margin-top: 8px;
    }
    .presence {
      margin-bottom: 44px;
    }
    .stories {
      grid-template-columns: minmax(0, 1fr);
    }
    .story {
      height: 460px;
    }
    .cuts {
      display: flex;
      margin-right: calc(-1 * var(--gutter));
      margin-left: calc(-1 * var(--gutter));
      padding: 0 var(--gutter);
    }
    .cuts a {
      flex: 0 0 210px;
    }
  }
  @media (max-width: 620px) {
    .views {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .views a:nth-child(odd) {
      border-left: 0;
      padding-left: 0;
    }
    .views a:first-child {
      grid-column: 1 / -1;
    }
    .views a:nth-child(even) {
      border-left: 0;
      padding-left: 0;
    }
  }
</style>
