<script lang="ts">
  /** Women's share of each year, on a choice of three measures. One bar per year, one fixed axis. */
  import type { Dataset } from '$lib/data/types';
  import { DAY } from '$lib/data/load';
  import { fmtDays, fmtInt, fmtPct } from '$lib/format';
  import { PINK } from './colors';

  let { ds }: { ds: Dataset } = $props();
  // svelte-ignore state_referenced_locally
  const data = ds;
  const Y0 = 1961;
  const Y1 = new Date(data.dataEnd).getUTCFullYear();

  type Row = { F: number; M: number };
  const blank = (): Row[] => Array.from({ length: Y1 - Y0 + 1 }, () => ({ F: 0, M: 0 }));
  const time = blank();
  const seats = blank();
  const debut = blank();
  for (const s of data.stays) {
    const k = s.person.sex;
    const y = new Date(s.start).getUTCFullYear();
    seats[y - Y0][k]++;
    if (s.nth === 1) debut[y - Y0][k]++;
    for (let i = y; i <= new Date(s.end).getUTCFullYear(); i++) {
      const o = Math.min(s.end, Date.UTC(i + 1, 0, 1)) - Math.max(s.start, Date.UTC(i, 0, 1));
      if (o > 0) time[i - Y0][k] += o / DAY;
    }
  }
  const days = (v: number) => (v === 0 ? '0 days' : fmtDays(v));
  const MEASURES = [
    { id: 'time', label: 'Time in space', rows: time, fmt: days },
    { id: 'seats', label: 'Seats flown', rows: seats, fmt: fmtInt },
    { id: 'debut', label: 'First-time flyers', rows: debut, fmt: fmtInt },
  ];
  let which = $state(0);
  const m = $derived(MEASURES[which]);
  const share = (r: Row) => (r.F + r.M > 0 ? r.F / (r.F + r.M) : null);
  const all = $derived(share(m.rows.reduce((a, r) => ({ F: a.F + r.F, M: a.M + r.M }), { F: 0, M: 0 })) ?? 0);
  // The same axis for every measure, so switching compares like with like.
  const TOP = Math.ceil(Math.max(...MEASURES.flatMap((q) => q.rows.map((r) => share(r) ?? 0))) * 10) / 10;

  let w = $state(800);
  const H = 300;
  const L = 40;
  const band = $derived((w - L) / (Y1 - Y0 + 1));
  const yOf = (v: number) => H - (v / TOP) * (H - 14);
  let hover = $state<number | null>(null);
  const every = $derived(w < 600 ? 20 : 10);
  function find(e: PointerEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const i = Math.floor((e.clientX - r.left - L) / band);
    hover = i >= 0 && i <= Y1 - Y0 ? i : null;
  }
  function onkey(e: KeyboardEvent) {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    hover = Math.max(0, Math.min(Y1 - Y0, (hover ?? (d > 0 ? -1 : Y1 - Y0 + 1)) + d));
  }
  const tip = $derived(hover === null ? null : { year: Y0 + hover, r: m.rows[hover], s: share(m.rows[hover]), x: L + (hover + 0.5) * band });
</script>

<div class="seg" role="group" aria-label="Measure">
  {#each MEASURES as q, i (q.id)}<button class:on={which === i} aria-pressed={which === i} onclick={() => (which = i)}>{q.label}</button>{/each}
</div>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  class="plot"
  bind:clientWidth={w}
  role="application"
  tabindex="0"
  aria-label="Women's share of {m.label.toLowerCase()} by year. {fmtPct(all)} over all years. Use the left and right arrow keys to read each year."
  onpointermove={find}
  onpointerdown={find}
  onpointerleave={() => (hover = null)}
  onkeydown={onkey}
  onblur={() => (hover = null)}
>
  <svg width={w} height={H + 26} aria-hidden="true">
    {#each [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].filter((v) => v <= TOP + 0.001) as v (v)}
      <line x1={L} x2={w} y1={yOf(v)} y2={yOf(v)} class="grid" />
      <text x={L - 8} y={yOf(v) + 4} text-anchor="end">{fmtPct(v)}</text>
    {/each}
    {#each m.rows as r, i (i)}
      {@const s = share(r)}
      {@const bw = Math.min(24, Math.max(1.5, band - 2))}
      {@const bh = ((s ?? 0) / TOP) * (H - 14)}
      <rect class="bar" class:dim={hover !== null && hover !== i} x={L + (i + 0.5) * band - bw / 2} width={bw} y={H - bh} height={bh} rx={Math.min(3, bw / 3)} fill={PINK} />
      {#if s === null}<circle cx={L + (i + 0.5) * band} cy={H - 3} r="1.4" fill="rgba(242,244,248,0.4)" />{/if}
    {/each}
    <line x1={L} x2={w} y1={yOf(all)} y2={yOf(all)} class="ref" />
    <text class="reflabel" x={L + 5 * band} y={yOf(all) - 7}>All years: {fmtPct(all)}</text>
    {#each Array.from({ length: Y1 - Y0 + 1 }, (_, i) => Y0 + i).filter((y) => y % every === 0) as y (y)}
      <text x={L + (y - Y0 + 0.5) * band} y={H + 19} text-anchor="middle">{y}</text>
    {/each}
  </svg>
  {#if tip}
    <div class="tip" style:left="{Math.max(90, Math.min(w - 90, tip.x))}px" style:top="{Math.max(0, yOf(tip.s ?? 0) - 92)}px">
      <b>{tip.s === null ? 'No flights' : fmtPct(tip.s)}</b> <span>{tip.year}</span>
      {#if tip.s !== null}
        <div>Women {m.fmt(tip.r.F)}</div>
        <div>Men {m.fmt(tip.r.M)}</div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .plot {
    position: relative;
    margin-top: 18px;
    touch-action: pan-y;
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
  .bar.dim {
    opacity: 0.45;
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
    transform: translateX(-50%);
    min-width: 140px;
    padding: 9px 13px;
    border: 1px solid var(--line-strong);
    border-radius: 10px;
    background: rgba(10, 13, 24, 0.95);
    font-size: 0.84rem;
    color: var(--ink-2);
    pointer-events: none;
    white-space: nowrap;
  }
  .tip b {
    color: var(--ink);
    font-size: 1.1rem;
    font-weight: 600;
  }
  @media (prefers-reduced-motion: reduce) {
    .bar {
      transition: none;
    }
  }
</style>
