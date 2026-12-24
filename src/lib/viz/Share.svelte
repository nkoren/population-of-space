<script lang="ts">
  /**
   * Shares of each year, on a choice of three measures. Every category stacked to 100%, or one of
   * them on its own from zero. Suborbital flights are left out of counts of people unless asked for.
   */
  import type { Lens } from '$lib/data/lens';
  import { DAY } from '$lib/data/load';
  import { T0, orbital, still, yearOf } from '$lib/data/time';
  import type { Dataset, Stay } from '$lib/data/types';
  import { fmtDays, fmtInt, fmtPct } from '$lib/format';
  import Key from './Key.svelte';
  import Swipe from './Swipe.svelte';

  interface Props {
    ds: Dataset;
    stays: Stay[];
    lens: Lens;
    /** Category shown on its own; null stacks them all. */
    focus?: string | null;
    /** Leave out the legend when the focus is the point of the figure. */
    legend?: boolean;
    from?: number;
    to?: number;
    measure?: 'time' | 'seats' | 'debut';
  }
  let { ds, stays, lens, focus = $bindable(null), legend = true, from = T0, to, measure = $bindable('time') }: Props = $props();
  let choice = $state<boolean | null>(null);
  const suborbital = $derived(choice ?? measure === 'time');
  const Y0 = $derived(yearOf(from));
  const Y1 = $derived(yearOf((to ?? ds.dataEnd) - 1));
  const n = $derived(Y1 - Y0 + 1);
  const cats = $derived(lens.cats);
  const present = $derived.by(() => {
    const keys = new Set(stays.map(lens.key));
    return { ...lens, cats: lens.cats.filter((c) => keys.has(c.key)) };
  });

  const days = (v: number) => (v === 0 ? '0 days' : fmtDays(v));
  /** For each measure, one row per year with an amount for each category. */
  const tables = $derived.by(() => {
    const blank = () => Array.from({ length: n }, () => new Array<number>(cats.length).fill(0));
    const [time, seats, debut] = [blank(), blank(), blank()];
    const been = new Set<string>();
    for (const s of stays) {
      const count = choice || orbital(s);
      const debuts = count && !been.has(s.person.id);
      if (count) been.add(s.person.id);
      const k = lens.rank(lens.key(s));
      const y = yearOf(s.start) - Y0;
      if (y >= 0 && y < n) {
        if (count) seats[y][k]++;
        if (debuts) debut[y][k]++;
      }
      if (choice === false && !count) continue;
      for (let i = Math.max(0, y); i <= Math.min(n - 1, yearOf(s.end) - Y0); i++) {
        const o = Math.min(s.end, Date.UTC(Y0 + i + 1, 0, 1)) - Math.max(s.start, Date.UTC(Y0 + i, 0, 1));
        if (o > 0) time[i][k] += o / DAY;
      }
    }
    return { time, seats, debut };
  });
  const MEASURES = [
    { id: 'time', label: 'Time in space', fmt: days },
    { id: 'seats', label: 'Seats flown', fmt: fmtInt },
    { id: 'debut', label: 'First-time flyers', fmt: fmtInt },
  ] as const;
  const m = $derived(MEASURES.find((q) => q.id === measure)!);
  const rows = $derived(tables[measure]);
  const sum = (r: number[]) => r.reduce((a, b) => a + b, 0);
  const one = $derived(focus === null ? -1 : lens.rank(focus));
  const share = (r: number[], k: number) => (sum(r) > 0 ? r[k] / sum(r) : null);
  const totals = $derived(cats.map((_, k) => rows.reduce((a, r) => a + r[k], 0)));
  const all = $derived(one < 0 ? 0 : totals[one] / Math.max(1e-9, sum(totals)));
  // One category keeps the same axis for every measure, so switching compares like with like.
  const TOP = $derived(one < 0 ? 1 : Math.max(0.1, Math.ceil(Math.max(0, ...Object.values(tables).flatMap((t) => t.map((r) => share(r, one) ?? 0))) * 10 - 1e-6) / 10));

  const H = 300;
  const L = 40;
  const yOf = $derived((v: number) => H - (v / TOP) * (H - 14));
  const levels = $derived(Array.from({ length: Math.round(TOP * 10) + 1 }, (_, i) => i / 10).filter((_, i, a) => a.length < 8 || i % 2 === 0));
  let hover = $state<number | null>(null);
  let lit = $state<string | null>(null);
  const bars = $derived(
    rows.map((r) => {
      const t = sum(r);
      let at = 0;
      return r.map((v, k) => {
        const s = t ? v / t : 0;
        const top = one < 0 ? at + s : s;
        at += s;
        return one < 0 ? { y: yOf(top), h: Math.max(0, s * (H - 14) - (s > 0.012 ? 1 : 0)) } : k === one ? { y: yOf(s), h: (s / TOP) * (H - 14) } : { y: H, h: 0 };
      });
    }),
  );
  function find(e: PointerEvent, w: number) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left - L) / (w - L)) * n);
    hover = i >= 0 && i < n ? i : null;
  }
  function onkey(e: KeyboardEvent) {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    hover = Math.max(0, Math.min(n - 1, (hover ?? (d > 0 ? -1 : n)) + d));
  }
  const label = $derived(one < 0 ? `Shares of ${m.label.toLowerCase()} by year, ${lens.label.toLowerCase()}.` : `${cats[one].label}, share of ${m.label.toLowerCase()} by year. ${fmtPct(all)} over all years.`);
</script>

<div class="top">
  <div class="seg" role="group" aria-label="Measure">
    {#each MEASURES as q (q.id)}<button class:on={measure === q.id} aria-pressed={measure === q.id} onclick={() => (measure = q.id)}>{q.label}</button>{/each}
  </div>
  <label class="check"><input type="checkbox" bind:checked={() => suborbital, (v) => (choice = v)} /> Suborbital flights</label>
  {#if legend}
    <Key lens={present} picked={focus === null ? [] : [focus]} bind:highlight={lit} onpick={(k) => (focus = focus === k ? null : k)} label="Show one on its own" />
  {/if}
</div>

<Swipe min={Math.min(760, n * 13 + L)}>
  {#snippet children(w, swiping)}
    {@const band = (w - L) / n}
    {@const bw = Math.min(26, Math.max(1.5, band - (band > 8 ? 2 : 1)))}
    {@const every = [1, 2, 5, 10].find((s) => band * s > 42) ?? 20}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="plot" class:still role="application" tabindex="0" aria-label="{label} Use the left and right arrow keys to read each year." onpointermove={(e) => find(e, w)} onpointerdown={(e) => find(e, w)} onpointerleave={() => (hover = null)} onkeydown={onkey} onblur={() => (hover = null)}>
      <svg width={w} height={H + 26} aria-hidden="true">
        {#each levels as v (v)}
          <line x1={L} x2={w} y1={yOf(v)} y2={yOf(v)} class="grid" />
          {#if !swiping}<text x={L - 8} y={yOf(v) + 4} text-anchor="end">{fmtPct(v)}</text>{/if}
        {/each}
        {#each bars as year, i (Y0 + i)}
          <g class:dim={hover !== null && hover !== i}>
            {#each year as b, k (cats[k].key)}
              <rect class="bar" class:quiet={lit !== null && one < 0 && lit !== cats[k].key} x={L + (i + 0.5) * band - bw / 2} width={bw} y={b.y} height={b.h} rx={one < 0 ? 1 : Math.min(3, bw / 3)} fill={cats[k].color} />
            {/each}
            {#if sum(rows[i]) === 0}<circle cx={L + (i + 0.5) * band} cy={H - 3} r="1.4" fill="rgba(242,244,248,0.4)" />{/if}
          </g>
        {/each}
        {#if one >= 0}
          <line x1={L} x2={w} y1={yOf(all)} y2={yOf(all)} class="ref" />
          <text class="reflabel" x={L + 5 * band} y={yOf(all) - 7}>All years: {fmtPct(all)}</text>
        {/if}
        {#each Array.from({ length: n }, (_, i) => Y0 + i).filter((y) => y % every === 0) as y (y)}
          <text x={L + (y - Y0 + 0.5) * band} y={H + 19} text-anchor="middle">{y}</text>
        {/each}
      </svg>
      {#if hover !== null && rows[hover]}
        {@const r = rows[hover]}
        {@const x = L + (hover + 0.5) * band}
        <div class="tooltip-box tip" style:left={x > w / 2 ? 'auto' : `${x + 14}px`} style:right={x > w / 2 ? `${w - x + 14}px` : 'auto'}>
          <b>{Y0 + hover}</b>{#if sum(r) === 0}&ensp;No flights{/if}
          {#each cats as c, k (c.key)}
            {#if r[k] > 0 || (one >= 0 && k === one && sum(r) > 0)}
              <div class="row" class:strong={k === one}><i style:background={c.color}></i>{c.label}<span>{m.fmt(r[k])}</span><b>{fmtPct(r[k] / sum(r))}</b></div>
            {/if}
          {/each}
        </div>
      {/if}
    </div>
  {/snippet}
  {#snippet over()}{#each levels as v (v)}<span class="held" style:top="{yOf(v)}px">{fmtPct(v)}</span>{/each}{/snippet}
</Swipe>

<style>
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 29px;
    margin-bottom: 18px;
  }
  .plot {
    position: relative;
    touch-action: pan-x pan-y;
  }
  .plot:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 6px;
    border-radius: 4px;
  }
  svg {
    display: block;
  }
  .grid {
    stroke: var(--chart-grid);
  }
  text {
    fill: var(--ink-2);
    font-family: var(--font-mono);
    font-size: 11px;
  }
  .bar {
    transition: y 0.6s cubic-bezier(0.3, 0.8, 0.3, 1), height 0.6s cubic-bezier(0.3, 0.8, 0.3, 1), opacity 0.15s;
  }
  .still .bar {
    transition: none;
  }
  g {
    transition: opacity 0.15s;
  }
  g.dim {
    opacity: 0.45;
  }
  .bar.quiet {
    opacity: 0.22;
  }
  .ref {
    stroke: var(--ink-2);
    stroke-width: 1.5;
    stroke-dasharray: 6 4;
  }
  .reflabel {
    fill: var(--ink);
    paint-order: stroke;
    stroke: #0a0d18;
    stroke-width: 4;
  }
  .tip {
    position: absolute;
    top: 0;
    z-index: 2;
    min-width: 190px;
    white-space: nowrap;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .row.strong {
    color: var(--ink);
  }
  .row i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }
  .row span {
    margin-left: auto;
    padding-left: 18px;
  }
  .row b {
    min-width: 2.6em;
    text-align: right;
  }
</style>
