<script lang="ts">
  /** Ages at launch, year by year: youngest to oldest, the middle half, and the median. */
  import { quantileSorted } from 'd3-array';
  import type { Lens } from '$lib/data/lens';
  import { orbital, yearOf } from '$lib/data/time';
  import type { Dataset, Stay } from '$lib/data/types';
  import { fmtDec1 } from '$lib/format';
  import Swipe from './Swipe.svelte';

  let { ds, stays, lens }: { ds: Dataset; stays: Stay[]; lens: Lens } = $props();
  let suborbital = $state(false);
  const [Y0, Y1] = [1961, yearOf(ds.dataEnd)];
  const rows = $derived.by(() => {
    const by = new Map<number, Stay[]>();
    for (const s of stays) {
      if (s.age === null || (!suborbital && !orbital(s))) continue;
      const y = yearOf(s.start);
      (by.get(y) ?? by.set(y, []).get(y)!).push(s);
    }
    return Array.from({ length: Y1 - Y0 + 1 }, (_, i) => {
      const mine = (by.get(Y0 + i) ?? []).sort((a, b) => a.age! - b.age!);
      const ages = mine.map((s) => s.age!);
      return ages.length ? { y: Y0 + i, n: ages.length, low: mine[0], high: mine[mine.length - 1], q: [0, 0.25, 0.5, 0.75, 1].map((p) => quantileSorted(ages, p)!) } : null;
    });
  });
  const H = 380;
  const L = 34;
  const [LO, HI] = [16, 94];
  const top = $derived(suborbital ? HI : 80);
  const yOf = $derived((a: number) => H - ((a - LO) / (top - LO)) * (H - 10));
  const levels = $derived([20, 30, 40, 50, 60, 70, 80, 90].filter((a) => a < top));
  let hover = $state<number | null>(null);
  const tip = $derived(hover === null ? null : (rows[hover] ?? null));
  const color = $derived((age: number) => lens.cat(age < 30 ? 'under-30' : age < 40 ? '30s' : age < 50 ? '40s' : age < 60 ? '50s' : '60-plus').color);
  function find(e: PointerEvent, w: number) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left - L) / (w - L)) * rows.length);
    hover = i >= 0 && i < rows.length ? i : null;
  }
  function onkey(e: KeyboardEvent) {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    hover = Math.max(0, Math.min(rows.length - 1, (hover ?? (d > 0 ? -1 : rows.length)) + d));
  }
</script>

<div class="top">
  <ul>
    <li><svg width="34" height="12" aria-hidden="true"><path d="M1 6h32" stroke="var(--ink-2)" stroke-width="1.5" /></svg>Youngest to oldest</li>
    <li><svg width="34" height="12" aria-hidden="true"><path d="M4 6h26" stroke={lens.cat('40s').color} stroke-width="7" stroke-linecap="round" /></svg>Middle half</li>
    <li><svg width="14" height="12" aria-hidden="true"><circle cx="7" cy="6" r="4" fill="#fff" /></svg>Median</li>
  </ul>
  <label class="check"><input type="checkbox" bind:checked={suborbital} /> Include suborbital flights</label>
</div>
<Swipe min={860}>
  {#snippet children(w, swiping)}
    {@const band = (w - L) / rows.length}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="plot" role="application" tabindex="0" aria-label="Ages at launch by year. Use the left and right arrow keys to read each year." onpointermove={(e) => find(e, w)} onpointerdown={(e) => find(e, w)} onpointerleave={() => (hover = null)} onkeydown={onkey} onblur={() => (hover = null)}>
      <svg width={w} height={H + 26} aria-hidden="true">
        {#each levels as a (a)}
          <line x1={L} x2={w} y1={yOf(a)} y2={yOf(a)} class="grid" />
          {#if !swiping}<text x={L - 10} y={yOf(a) + 4} text-anchor="end">{a}</text>{/if}
        {/each}
        {#each rows as r, i (i)}
          {@const x = L + (i + 0.5) * band}
          {#if r}
            <g class:dim={hover !== null && hover !== i}>
              <line x1={x} x2={x} y1={yOf(r.q[0])} y2={yOf(r.q[4])} class="reach" />
              <circle cx={x} cy={yOf(r.q[0])} r="2.4" fill={color(r.q[0])} />
              <circle cx={x} cy={yOf(r.q[4])} r="2.4" fill={color(r.q[4])} />
              <line x1={x} x2={x} y1={yOf(r.q[1])} y2={yOf(r.q[3])} stroke={color(r.q[2])} stroke-width={Math.min(9, band * 0.62)} stroke-linecap="round" />
              <circle cx={x} cy={yOf(r.q[2])} r={Math.min(3.6, band * 0.26)} fill="#fff" />
            </g>
          {/if}
          {#if (Y0 + i) % 10 === 0}<text {x} y={H + 20} text-anchor="middle">{Y0 + i}</text>{/if}
        {/each}
      </svg>
      {#if tip}
        {@const x = L + (hover! + 0.5) * band}
        <div class="tooltip-box tip" style:left={x > w / 2 ? 'auto' : `${x + 14}px`} style:right={x > w / 2 ? `${w - x + 14}px` : 'auto'}>
          <b>{tip.y}</b>, {tip.n} {tip.n === 1 ? 'seat' : 'seats'}
          <div>Oldest: {tip.high.person.name}, <b>{Math.floor(tip.q[4])}</b></div>
          <div>Median: <b>{fmtDec1(tip.q[2])}</b></div>
          <div>Youngest: {tip.low.person.name}, <b>{Math.floor(tip.q[0])}</b></div>
        </div>
      {/if}
    </div>
  {/snippet}
  {#snippet over()}{#each levels as a (a)}<span class="held" style:top="{yOf(a)}px">{a}</span>{/each}{/snippet}
</Swipe>

<style>
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 20px;
    margin-bottom: 14px;
  }
  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 20px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.86rem;
    color: var(--ink-2);
  }
  li {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .plot {
    position: relative;
    touch-action: pan-x pan-y;
  }
  .plot:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 4px;
    border-radius: 4px;
  }
  svg {
    display: block;
  }
  .grid {
    stroke: var(--chart-grid);
  }
  .reach {
    stroke: rgba(242, 244, 248, 0.34);
    stroke-width: 1.4;
  }
  g {
    transition: opacity 0.15s;
  }
  .dim {
    opacity: 0.4;
  }
  text {
    fill: var(--ink-2);
    font-family: var(--font-mono);
    font-size: 11px;
  }
  .tip {
    position: absolute;
    top: 0;
    white-space: nowrap;
  }
</style>
