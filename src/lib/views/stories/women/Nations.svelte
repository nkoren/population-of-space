<script lang="ts">
  /** Each nation's women: how many have flown, and their share of the nation's time in space. */
  import { flip } from 'svelte/animate';
  import { cubicInOut } from 'svelte/easing';
  import type { Dataset } from '$lib/data/types';
  import { fmtInt, fmtDays, fmtPct } from '$lib/format';
  import { img } from '$lib/eras';
  import { router } from '$lib/router.svelte';

  let { ds }: { ds: Dataset } = $props();

  const SORTS = [
    { id: 'share', label: 'Share of time' },
    { id: 'people', label: 'Women flown' },
    { id: 'days', label: 'Women’s time' },
  ] as const;
  let sort = $state<(typeof SORTS)[number]['id']>('share');
  let suborbital = $state(false);
  let everyone = $state(false);

  const rows = $derived.by(() => {
    const acc = new Map<string, { f: number; m: number; women: Set<string>; people: Set<string> }>();
    for (const s of ds.stays) {
      if (!suborbital && s.up.destination === 'suborbital') continue;
      const k = s.person.nationality[0];
      const e = acc.get(k) ?? acc.set(k, { f: 0, m: 0, women: new Set(), people: new Set() }).get(k)!;
      e.people.add(s.person.id);
      if (s.person.sex === 'F') {
        e.f += s.days;
        e.women.add(s.person.id);
      } else e.m += s.days;
    }
    const out = [...acc].map(([code, e]) => ({
      code,
      name: ds.nationByCode.get(code)?.name ?? code,
      share: e.f / (e.f + e.m),
      women: e.women.size,
      people: e.people.size,
      days: e.f,
    }));
    const by = { share: (r: (typeof out)[number]) => r.share, people: (r: (typeof out)[number]) => r.women, days: (r: (typeof out)[number]) => r.days }[sort];
    return out.sort((a, b) => by(b) - by(a) || b.days - a.days || b.people - a.people);
  });
  const some = $derived(rows.filter((r) => r.women > 0));
  const list = $derived(everyone ? rows : some);
  const pct = (v: number) => (v > 0 && v < 0.005 ? '<1%' : fmtPct(v));
  const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

<div class="controls">
  <div class="seg" role="group" aria-label="Sort by">
    {#each SORTS as s (s.id)}<button class:on={sort === s.id} aria-pressed={sort === s.id} onclick={() => (sort = s.id)}>{s.label}</button>{/each}
  </div>
  <label class="check"><input type="checkbox" bind:checked={suborbital} /> Include suborbital flights</label>
</div>

<div class="table" role="table" aria-label="Women in space by nationality">
  <div class="row head" role="row">
    <span role="columnheader" class="n">Nationality</span>
    <span role="columnheader">Share of the nation’s time in space</span>
    <span role="columnheader" class="r">Women flown</span>
    <span role="columnheader" class="r t">Women’s time</span>
  </div>
  {#each list as r (r.code)}
    <a class="row" role="row" href={router.href('explore', { m: 'population', by: 'sex', c: 'stacked', fd: 'nationality', fv: r.code })} animate:flip={{ duration: still ? 0 : 600, easing: cubicInOut }}>
      <span role="cell" class="n"><img src={img(`flags/${r.code.toLowerCase()}.svg`)} alt="" width="24" height="16" loading="lazy" />{r.name}</span>
      <span role="cell" class="m"><span class="track"><span class="fill" style:width="{r.share * 100}%"></span></span><b>{pct(r.share)}</b></span>
      <span role="cell" class="r"><b>{fmtInt(r.women)}</b> of {fmtInt(r.people)}</span>
      <span role="cell" class="r t">{r.days ? fmtDays(r.days) : '–'}</span>
    </a>
  {/each}
</div>
<button class="btn more" onclick={() => (everyone = !everyone)}>{everyone ? 'Show only nations whose women have flown' : `Show all ${rows.length} nations`}</button>

<style>
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 20px;
    margin-bottom: 12px;
  }
  .check {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 0.9rem;
    color: var(--ink-2);
    cursor: pointer;
  }
  .check input {
    width: 17px;
    height: 17px;
    margin: 0;
    accent-color: var(--accent);
  }
  .row {
    display: grid;
    grid-template-columns: 190px minmax(0, 1fr) 110px 110px;
    gap: 20px;
    align-items: center;
    min-height: 42px;
    padding: 0 8px;
    border-top: 1px solid var(--line);
    border-radius: 4px;
    color: var(--ink-2);
    font-size: 0.92rem;
  }
  a.row:hover {
    background: var(--bg-muted);
    color: var(--ink-2);
  }
  .head {
    border: 0;
    min-height: 32px;
    font-size: 0.8rem;
  }
  .n {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--ink);
  }
  .head .n {
    color: inherit;
  }
  .n img {
    flex: none;
    object-fit: cover;
    border-radius: 2px;
  }
  .m {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .m b {
    width: 3.2em;
    text-align: right;
  }
  b {
    color: var(--ink);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .track {
    flex: 1;
    height: 10px;
    border-radius: 5px;
    background: rgba(255, 93, 162, 0.15);
    overflow: hidden;
  }
  .fill {
    display: block;
    height: 100%;
    border-radius: 0 4px 4px 0;
    background: #ff5da2;
    transition: width 0.6s;
  }
  .r {
    text-align: right;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .more {
    margin-top: 16px;
  }
  @media (max-width: 700px) {
    .row {
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 4px 12px;
      padding: 9px 2px;
    }
    .m {
      grid-column: 1 / -1;
      grid-row: 2;
    }
    .t,
    .head {
      display: none;
    }
  }
</style>
