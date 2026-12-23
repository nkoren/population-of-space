<script lang="ts">
  /** Population pyramid of the people launched in a span of years: age bands, women and men. */
  import type { Lens } from '$lib/data/lens';
  import { lensFor } from '$lib/data/lens';
  import { still, yearOf } from '$lib/data/time';
  import type { Dataset, Stay } from '$lib/data/types';
  import { fmtInt, fmtPct } from '$lib/format';

  let { ds, stays }: { ds: Dataset; stays: Stay[] } = $props();
  const sex: Lens = lensFor(ds, 'sex');
  const last = yearOf(ds.dataEnd);
  const SPANS: [number, number][] = [[1961, last], [1961, 1969], [1970, 1979], [1980, 1989], [1990, 1999], [2000, 2009], [2010, 2019], [2020, last]];
  let pick = $state(0);
  let playing = $state(false);
  $effect(() => {
    if (!playing) return;
    const id = setInterval(() => (pick >= SPANS.length - 1 ? (playing = false) : pick++), 1300);
    return () => clearInterval(id);
  });
  const BANDS = Array.from({ length: 16 }, (_, i) => 15 + i * 5);
  const table = $derived(
    SPANS.map(([a, b]) => {
      const n = BANDS.map(() => ({ F: 0, M: 0 }));
      for (const s of stays) {
        const y = yearOf(s.start);
        if (s.age === null || y < a || y > b) continue;
        n[Math.min(BANDS.length - 1, Math.max(0, Math.floor((s.age - 15) / 5)))][s.person.sex]++;
      }
      return n;
    }),
  );
  const rows = $derived(table[pick]);
  const total = $derived(rows.reduce((a, r) => a + r.F + r.M, 0));
  // One scale for both sexes, set by the longest bar of the span on show. Each side takes only the
  // width it ever needs, so the axis holds still from span to span.
  const longest = $derived(table.map((t) => Math.max(1, ...t.flatMap((r) => [r.F, r.M]))));
  const reach = $derived((sex: 'F' | 'M') => Math.max(0.04, ...table.flatMap((t, i) => t.map((r) => r[sex] / longest[i]))));
  let w = $state(900);
  const LABEL = 42;
  const unit = $derived((w - 62 - 2 * LABEL) / (reach('F') + reach('M')));
  const wide = (v: number) => `${v ? Math.max(2, (v / longest[pick]) * unit) : 0}px`;
  const [F, M] = [sex.cat('F'), sex.cat('M')];
  const women = $derived(rows.reduce((a, r) => a + r.F, 0) / Math.max(1, total));
</script>

<div class="top">
  <button class="play" aria-label={playing ? 'Pause' : 'Play the decades'} onclick={() => ((playing = !playing), playing && (pick = pick >= SPANS.length - 1 || pick === 0 ? 1 : pick))}>
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d={playing ? 'M2 1h3.5v12H2zM8.5 1H12v12H8.5z' : 'M2.5 1l10 6-10 6z'} fill="currentColor" /></svg>
  </button>
  <div class="seg scroll-x" role="group" aria-label="Years">
    {#each SPANS as [a, b], i (i)}<button class:on={pick === i} aria-pressed={pick === i} onclick={() => ((playing = false), (pick = i))}>{i ? `${b === last ? '2020–today' : `${a}s`.replace('1961s', '1960s')}` : 'All years'}</button>{/each}
  </div>
  <p>{fmtInt(total)} seats, {fmtPct(women)} women</p>
</div>
<div class="pyramid" class:still bind:clientWidth={w} style:--cols="{reach('F') * unit + LABEL}px 62px {reach('M') * unit + LABEL}px" role="img" aria-label="Seats by age and sex, {SPANS[pick].join(' to ')}: {rows.map((r, i) => (r.F + r.M ? `${BANDS[i]} to ${BANDS[i] + 4}, ${r.F} women and ${r.M} men` : '')).filter(Boolean).join('; ')}">
  <div class="line head"><span class="f">Women</span><span>Age</span><span>Men</span></div>
  {#each [...rows].map((r, i) => ({ r, a: BANDS[i] })).reverse() as { r, a } (a)}
    <div class="line">
      <span class="f"><em>{r.F || ''}</em><i style:width={wide(r.F)} style:background={F.color}></i></span>
      <span class="age">{a === 90 ? '90+' : `${a}–${a + 4}`}</span>
      <span class="m"><i style:width={wide(r.M)} style:background={M.color}></i><em>{r.M || ''}</em></span>
    </div>
  {/each}
</div>

<style>
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
    margin-bottom: 16px;
  }
  .top .seg {
    max-width: 100%;
  }
  .top p {
    margin: 0 0 0 auto;
    color: var(--ink-2);
    font-size: 0.92rem;
    font-variant-numeric: tabular-nums;
  }
  .line {
    display: grid;
    grid-template-columns: var(--cols);
    align-items: center;
    height: 24px;
    font-size: 0.8rem;
  }
  .head {
    color: var(--ink);
    font-size: 0.88rem;
    text-align: center;
  }
  .head span:first-child {
    text-align: right;
    padding-right: 4px;
  }
  .head span:last-child {
    text-align: left;
    padding-left: 4px;
  }
  .f,
  .m {
    display: flex;
    align-items: center;
    gap: 7px;
    white-space: nowrap;
  }
  .f {
    justify-content: flex-end;
  }
  .head .f {
    display: block;
  }
  i {
    display: block;
    flex: none;
    height: 18px;
    transition: width 0.7s cubic-bezier(0.3, 0.8, 0.3, 1);
  }
  .f i {
    border-radius: 4px 0 0 4px;
  }
  .m i {
    border-radius: 0 4px 4px 0;
  }
  em {
    font-style: normal;
    color: var(--ink-2);
    font-variant-numeric: tabular-nums;
  }
  .age {
    text-align: center;
    font-family: var(--font-mono);
    font-size: 0.74rem;
    color: var(--ink-2);
  }
  .still i {
    transition: none;
  }
  @media (max-width: 700px) {
    .top .seg {
      flex-wrap: nowrap;
      order: 3;
    }
    .line {
      height: 21px;
    }
    i {
      height: 15px;
    }
  }
</style>
