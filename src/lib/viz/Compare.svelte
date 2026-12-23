<script lang="ts">
  /**
   * One row per category (every nation gets its own): when any of them were in orbit, or how they
   * divide by a second lens, beside people, seats and time. Click a heading to sort.
   */
  import { flip } from 'svelte/animate';
  import { cubicInOut } from 'svelte/easing';
  import { lensFor, type Lens } from '$lib/data/lens';
  import { DAY } from '$lib/data/load';
  import { T0, orbital, spans, still, yearOf } from '$lib/data/time';
  import type { Dataset, Stay } from '$lib/data/types';
  import { fmtDate, fmtDays, fmtInt, fmtPct } from '$lib/format';
  import Flag from './Flag.svelte';

  type Sort = 'name' | 'first' | 'share' | 'people' | 'seats' | 'days';
  interface Props {
    ds: Dataset;
    stays: Stay[];
    lens: Lens;
    /** Lens ids offered for dividing each row. */
    splits?: string[];
    split?: string;
    /** Category of the split whose share leads each row. */
    focus?: string | null;
    sort?: Sort;
    from?: number;
    to?: number;
    /** Rows shown before "Show all". */
    limit?: number;
    highlight?: string | null;
    onpick?: (key: string) => void;
  }
  let { ds, stays, lens, splits = [], split = $bindable('time'), focus = null, sort = $bindable('first'), from = T0, to, limit = 60, highlight = null, onpick }: Props = $props();
  const end = $derived(to ?? ds.dataEnd);
  const nations = $derived(lens.id === 'nationality');
  const by = $derived(split === 'time' ? null : lensFor(ds, split));

  const order = $derived(by ? [...by.cats].sort((a, b) => Number(b.key === focus) - Number(a.key === focus)) : []);

  const rows = $derived.by(() => {
    const groups = new Map<string, Stay[]>();
    for (const s of stays) {
      const k = nations ? lens.raw(s) : lens.key(s);
      (groups.get(k) ?? groups.set(k, []).get(k)!).push(s);
    }
    return [...groups].map(([key, mine]) => {
      const days = mine.reduce((a, s) => a + s.days, 0);
      const parts = new Map<string, number>();
      if (by) for (const s of mine) parts.set(by.key(s), (parts.get(by.key(s)) ?? 0) + s.days);
      return {
        key,
        label: nations ? (ds.nationByCode.get(key)?.name ?? key) : lens.cat(key).label,
        color: lens.cat(nations ? lens.key(mine[0]) : key).color,
        first: mine.reduce((a, s) => (s.start < a.start ? s : a)),
        people: new Set(mine.map((s) => s.person.id)).size,
        seats: mine.length,
        days,
        up: mine.some((s) => s.ongoing),
        on: by ? [] : spans(mine.filter(orbital), end).filter((s) => s.on && s.to > from),
        hops: by ? [] : mine.filter((s) => !orbital(s)).map((s) => s.start),
        parts: by ? order.flatMap((c) => (parts.get(c.key) ? [{ c, share: parts.get(c.key)! / days, days: parts.get(c.key)! }] : [])) : [],
        share: focus ? (parts.get(focus) ?? 0) / days : 0,
      };
    });
  });
  type Row = (typeof rows)[number];
  let up = $state(false);
  const sorted = $derived.by(() => {
    const natural = sort === 'name' || sort === 'first' ? 1 : -1;
    const dir = up ? -natural : natural;
    const val = (r: Row) => (sort === 'first' ? (nations ? r.first.start : lens.rank(r.key)) : sort === 'name' ? 0 : r[sort]);
    return [...rows].sort((a, b) => dir * (sort === 'name' ? a.label.localeCompare(b.label) : val(a) - val(b)) || b.days - a.days);
  });
  let all = $state(false);
  let wide = $state(1000);
  const narrow = $derived(wide < 760);
  const cap = $derived(narrow ? Math.min(14, limit) : limit);
  const list = $derived(all ? sorted : sorted.slice(0, cap));
  const sortBy = (s: Sort) => {
    up = sort === s ? !up : false;
    sort = s;
  };
  const arrow = (s: Sort) => (sort === s ? ((s === 'name' || s === 'first') !== up ? ' ↑' : ' ↓') : '');

  const pos = $derived((t: number) => ((Math.max(from, t) - from) / (end - from)) * 1000);
  const path = (r: Row) =>
    r.on.map((s) => `M${pos(s.from).toFixed(1)} 0h${Math.max(1.6, pos(s.to) - pos(s.from)).toFixed(1)}v1h-${Math.max(1.6, pos(s.to) - pos(s.from)).toFixed(1)}z`).join('');
  const years = $derived.by(() => {
    const step = [2, 5, 10, 20].find((s) => (end - from) / DAY / 365 / s < 8) ?? 20;
    const out: number[] = [];
    for (let y = Math.ceil(yearOf(from) / step) * step; Date.UTC(y, 0, 1) < end; y += step) if (Date.UTC(y, 0, 1) >= from) out.push(y);
    return out;
  });
  const pct = (v: number) => (v > 0 && v < 0.005 ? '<1%' : fmtPct(v));
</script>

{#if splits.length}
  <div class="seg views" role="group" aria-label="Show">
    <button class:on={split === 'time'} aria-pressed={split === 'time'} onclick={() => (split = 'time')}>Through time</button>
    {#each splits.filter((s) => s !== lens.id) as s (s)}
      <button class:on={split === s} aria-pressed={split === s} onclick={() => (split = s)}>By {s === 'birthDecade' ? 'birth decade' : lensFor(ds, s).short.toLowerCase()}</button>
    {/each}
  </div>
{/if}
{#if by}
  <ul class="legend">
    {#each order.filter((c) => rows.some((r) => r.parts.some((p) => p.c === c))) as c (c.key)}<li><i style:background={c.color}></i>{c.label}</li>{/each}
  </ul>
{/if}

<div class="compare" class:narrow class:split={!!by} role="table" aria-label="Comparison by {lens.label.toLowerCase()}" bind:clientWidth={wide}>
  <div class="row head" role="row">
    <span role="columnheader" class="n"><button onclick={() => sortBy('name')}>{lens.short}{arrow('name')}</button></span>
    {#if !by}<span role="columnheader" class="who"><button onclick={() => sortBy('first')}>First{arrow('first')}</button></span>{/if}
    <span role="columnheader" class="m">
      {#if by && !focus}{by.label}{/if}
      {#if by && focus}<button onclick={() => sortBy('share')}>{by.cat(focus).label}, share of time{arrow('share')}</button>{/if}
      {#if !by}<span class="years" aria-hidden="true">{#each years as y (y)}<i style:left="{pos(Date.UTC(y, 0, 1)) / 10}%">{y}</i>{/each}</span>{/if}
    </span>
    <span role="columnheader" class="r"><button onclick={() => sortBy('people')}>People{arrow('people')}</button></span>
    <span role="columnheader" class="r s"><button onclick={() => sortBy('seats')}>Seats{arrow('seats')}</button></span>
    <span role="columnheader" class="r"><button onclick={() => sortBy('days')}>Time in space{arrow('days')}</button></span>
  </div>
  {#each list as r (r.key)}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <div class="row" role="row" class:dim={highlight !== null && highlight !== (nations ? lens.key(r.first) : r.key)} class:pick={!!onpick} style:--c={r.color} onclick={() => onpick?.(r.key)} animate:flip={{ duration: still ? 0 : 600, easing: cubicInOut }}>
      <span role="cell" class="n">
        {#if nations}<Flag code={r.key} w={24} />{:else}<i class="dot"></i>{/if}
        {#if onpick}<button onclick={(e) => (e.stopPropagation(), onpick(r.key))}>{r.label}</button>{:else}{r.label}{/if}
        {#if r.up}<em title="In space now"></em>{/if}
      </span>
      {#if by}
        <span role="cell" class="m bar">
          {#if focus}<b class="pct">{pct(r.share)}</b>{/if}
          {#each r.parts as p (p.c.key)}
            <span class="part" style:width="{p.share * 100}%" style:background={p.c.color} title="{p.c.label}: {pct(p.share)}, {fmtDays(p.days)}"></span>
          {/each}
        </span>
      {:else}
        <span role="cell" class="who" title="{r.first.up.name}, {fmtDate(new Date(r.first.start))}">{r.first.person.name}, {yearOf(r.first.start)}</span>
        <span role="cell" class="m strip">
          <svg viewBox="0 0 1000 1" preserveAspectRatio="none" aria-hidden="true">
            <rect x={pos(r.first.start)} width={1000 - pos(r.first.start)} height="1" fill="rgba(255,255,255,0.055)" />
            <path d={path(r)} fill={r.color} />
          </svg>
          {#each r.hops as h, i (i)}{#if h >= from}<i class="hop" style:left="{pos(h) / 10}%"></i>{/if}{/each}
        </span>
      {/if}
      <span role="cell" class="r">{fmtInt(r.people)}</span>
      <span role="cell" class="r s">{fmtInt(r.seats)}</span>
      <span role="cell" class="r">{fmtDays(r.days)}</span>
    </div>
  {/each}
</div>
{#if sorted.length > cap}<button class="btn more" onclick={() => (all = !all)}>{all ? `Show the first ${cap}` : `Show all ${sorted.length}`}</button>{/if}

<style>
  .views {
    margin-bottom: 14px;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin: 0 0 10px;
    padding: 0;
    list-style: none;
    font-size: 0.84rem;
    color: var(--ink-2);
  }
  .legend i,
  .dot {
    display: inline-block;
    flex: none;
    width: 10px;
    height: 10px;
    margin-right: 7px;
    border-radius: 50%;
    background: var(--c);
  }
  .row {
    display: grid;
    grid-template-columns: 180px 218px minmax(0, 1fr) 56px 56px 104px;
    gap: 18px;
    align-items: center;
    min-height: 30px;
    padding: 0 6px;
    border-radius: 5px;
    font-size: 0.88rem;
    transition: opacity 0.2s;
  }
  .split .row {
    grid-template-columns: 190px minmax(0, 1fr) 56px 56px 104px;
  }
  .row.pick {
    cursor: pointer;
  }
  .row:not(.head):hover {
    background: var(--bg-muted);
  }
  .row.dim {
    opacity: 0.3;
  }
  .head {
    position: sticky;
    top: 0;
    z-index: 2;
    min-height: 40px;
    border-radius: 0;
    background: linear-gradient(180deg, rgba(8, 11, 20, 0.96) 80%, rgba(8, 11, 20, 0));
    color: var(--ink-2);
    font-size: 0.8rem;
  }
  button {
    padding: 0;
    border: 0;
    background: none;
    text-align: inherit;
  }
  .views button {
    padding: 0 13px;
  }
  .head button:hover,
  .n button:hover {
    color: var(--gold);
  }
  .more {
    margin-top: 14px;
    padding: 0 14px;
    border: 1px solid var(--line-strong);
  }
  .n {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .n button {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .n .dot {
    margin: 0;
  }
  .n em {
    flex: none;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    box-shadow: 0 0 0 2px var(--gold);
  }
  .m {
    position: relative;
    height: 100%;
    display: flex;
    align-items: center;
  }
  .years {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .years i {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    font-family: var(--font-mono);
    font-style: normal;
    font-size: 0.72rem;
  }
  .head .m {
    gap: 18px;
  }
  .strip svg {
    width: 100%;
    height: 13px;
    border-radius: 2px;
  }
  .hop {
    position: absolute;
    width: 5px;
    height: 5px;
    margin-left: -2.5px;
    border-radius: 50%;
    box-shadow: 0 0 0 1.4px var(--c);
  }
  .who {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ink-2);
  }
  .bar {
    gap: 2px;
  }
  .pct {
    flex: none;
    width: 3.2em;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .part {
    height: 13px;
    min-width: 2px;
    border-radius: 2px;
    transition: width 0.6s;
  }
  .r {
    text-align: right;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .narrow .row,
  .narrow.split .row {
    grid-template-columns: minmax(0, 1fr) 46px 92px;
    gap: 3px 10px;
    padding: 8px 0;
  }
  .narrow .m {
    grid-column: 1 / -1;
    grid-row: 2;
    height: 15px;
  }
  .narrow .who {
    grid-column: 1 / -1;
    grid-row: 3;
    font-size: 0.8rem;
  }
  .narrow .s,
  .narrow .head .who {
    display: none;
  }
  .narrow .head {
    padding: 6px 0 2px;
  }
  @media (max-width: 760px) {
    .views {
      max-width: 100%;
      flex-wrap: nowrap;
      overflow-x: auto;
      scrollbar-width: none;
    }
  }
</style>
