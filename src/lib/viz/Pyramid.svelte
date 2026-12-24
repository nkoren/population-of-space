<script lang="ts">
  /**
   * Population pyramids, one a decade: the average number of people in space in each age band, men to
   * the left and women to the right. All of them share one scale, so they compare at a glance.
   */
  import { ticks } from 'd3-array';
  import { lensFor } from '$lib/data/lens';
  import { BANDS, STEP, YOUNGEST, pyramids, type Pyramid } from '$lib/data/pyramid';
  import { still } from '$lib/data/time';
  import type { Dataset, Stay } from '$lib/data/types';
  import { fmtDec1, fmtDec2, fmtInt, fmtPct } from '$lib/format';
  import Swipe from './Swipe.svelte';

  interface Props {
    ds: Dataset;
    stays: Stay[];
    /** Parts of the population to choose between, such as nations. The first is on show to begin with. */
    groups?: { key: string; label: string; stays: Stay[] }[];
  }
  let { ds, stays, groups = [] }: Props = $props();
  const sex = $derived(lensFor(ds, 'sex'));
  let group = $state(0);
  let measure = $state<'share' | 'people'>('people');
  const list = $derived(pyramids(groups[group]?.stays ?? stays, ds.dataEnd));
  const SIDES = ['M', 'F'] as const;

  const val = $derived((p: Pyramid, s: 'M' | 'F', i: number) => (measure === 'people' ? p[s][i] : p.total ? p[s][i] / p.total : 0));
  const top = $derived(Math.max(0.01, ...list.flatMap((p) => SIDES.flatMap((s) => p[s].map((_, i) => val(p, s, i))))));
  const marks = $derived(ticks(0, top, 2).filter((v) => v > 0));

  const ages = (i: number) => (i === BANDS - 1 ? `${YOUNGEST + i * STEP}+` : `${YOUNGEST + i * STEP}–${YOUNGEST + i * STEP + STEP - 1}`);
  const rows = Array.from({ length: BANDS }, (_, i) => BANDS - 1 - i);
  const pct = (v: number) => (v > 0 && v < 0.005 ? '<1%' : fmtPct(v));
  /** Averages run from thousandths of a person to nine. */
  const num = (v: number) => (v === 0 ? '0' : v < 0.01 ? '<0.01' : v < 1 ? fmtDec2(v) : fmtDec1(v));
  const label = $derived((v: number) => (measure === 'share' ? (v < 0.005 ? '' : fmtPct(v)) : v < 0.005 ? '' : fmtDec2(v)));
  const women = (p: Pyramid) => p.F.reduce((a, b) => a + b, 0) / p.total;
  const describe = (p: Pyramid) =>
    p.total
      ? `${p.label}: ${num(p.total)} people in space on average. ${rows.flatMap((i) => (p.M[i] + p.F[i] ? [`Aged ${ages(i)}, men ${pct(p.M[i] / p.total)}, women ${pct(p.F[i] / p.total)}`] : [])).join('; ')}.`
      : `${p.label}: nobody in space.`;

  // Four across, two on a tablet, and a strip to swipe along on a phone.
  let room = $state(0);
  const GAP = 28;
  const EDGE = 20; // the strip runs to the edges of the screen; its first and last pyramid do not
  const phone = $derived(room < 560);
  const cols = $derived(phone ? list.length : room < 980 ? 2 : 4);
  const min = $derived(phone ? list.length * 270 + (list.length - 1) * GAP + 2 * EDGE : 0);
  const AXIS = 42; // for the ages, on the left
  const VALUE = 32; // for the figure at the end of a bar
  const LINE = 18;

  let hover = $state<{ p: string; i: number } | null>(null);
  function find(e: PointerEvent, p: Pyramid) {
    const i = rows[Math.floor((e.clientY - (e.currentTarget as HTMLElement).getBoundingClientRect().top) / LINE)];
    hover = i === undefined || !p.total ? null : { p: p.key, i };
  }
</script>

<div class="top">
  {#if groups.length}
    <div class="seg scroll-x" role="group" aria-label="Whose population">
      {#each groups as g, i (g.key)}<button class:on={group === i} aria-pressed={group === i} onclick={() => (group = i)}>{g.label}</button>{/each}
    </div>
  {/if}
  <div class="seg" role="group" aria-label="Measure">
    <button class:on={measure === 'people'} aria-pressed={measure === 'people'} onclick={() => (measure = 'people')}>People</button>
    <button class:on={measure === 'share'} aria-pressed={measure === 'share'} onclick={() => (measure = 'share')}>Share</button>
  </div>
  <ul>
    {#each SIDES as s (s)}<li><i style:background={sex.cat(s).color}></i>{sex.cat(s).label}</li>{/each}
  </ul>
</div>

<div bind:clientWidth={room}>
  <Swipe {min} start={(list.length - 2) / (list.length - 1)}>
    {#snippet children(w: number)}
      {@const pad = phone ? EDGE : 0}
      {@const half = ((w - 2 * pad - (cols - 1) * GAP) / cols - AXIS) / 2}
      {@const unit = (half - VALUE) / top}
      <div class="grid" class:still style:grid-template-columns="repeat({cols}, minmax(0, 1fr))" style:column-gap="{GAP}px" style:padding="0 {pad}px">
        {#each list as p (p.key)}
          <figure role="img" aria-label={describe(p)}>
            <figcaption>
              <b>{p.label}</b>
              <span>{#if p.total}{num(p.total)} people on average, {pct(women(p))} women{:else}Nobody in space{/if}</span>
            </figcaption>
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div class="plot" style:height="{BANDS * LINE}px" onpointermove={(e) => find(e, p)} onpointerdown={(e) => find(e, p)} onpointerleave={() => (hover = null)}>
              {#each marks as v (v)}
                {#each [-1, 1] as d (d)}<i class="rule" style:left="{AXIS + half + d * v * unit}px"></i>{/each}
              {/each}
              {#each rows as i (i)}
                <div class="line" class:lit={hover?.i === i} style:height="{LINE}px" style:grid-template-columns="{AXIS}px {half}px {half}px">
                  <span class="age">{ages(i)}</span>
                  {#each SIDES as s (s)}
                    {@const v = val(p, s, i)}
                    <span class={s}><i style:width="{v ? Math.max(1.5, v * unit) : 0}px" style:background={sex.cat(s).color}></i><em>{label(v)}</em></span>
                  {/each}
                </div>
              {/each}
              <i class="rule mid" style:left="{AXIS + half}px"></i>
              {#if hover?.p === p.key}
                {@const i = hover.i}
                {@const y = (BANDS - 1 - i) * LINE}
                <div class="tooltip-box tip" style:left="{AXIS + half}px" style:top={y < (BANDS * LINE) / 2 ? `${y + LINE + 6}px` : 'auto'} style:bottom={y < (BANDS * LINE) / 2 ? 'auto' : `${BANDS * LINE - y + 6}px`}>
                  <b>Aged {ages(i)}</b>
                  {#each SIDES as s (s)}<div>{sex.cat(s).label}: <b>{pct(p[s][i] / p.total)}</b>, {num(p[s][i])} on average</div>{/each}
                </div>
              {/if}
            </div>
            <div class="axis" aria-hidden="true">
              <span style:left="{AXIS + half}px">0</span>
              {#each marks as v (v)}
                {#each [-1, 1] as d (d)}<span style:left="{AXIS + half + d * v * unit}px">{measure === 'share' ? fmtPct(v) : v}</span>{/each}
              {/each}
            </div>
          </figure>
        {/each}
      </div>
    {/snippet}
  </Swipe>
</div>

<style>
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 18px;
    margin-bottom: 24px;
  }
  .top .seg {
    max-width: 100%;
  }
  ul {
    display: flex;
    gap: 16px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.86rem;
    color: var(--ink-2);
  }
  li {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  li i {
    width: 11px;
    height: 11px;
    border-radius: 50%;
  }
  .grid {
    display: grid;
    row-gap: 40px;
  }
  figure {
    margin: 0;
  }
  figcaption {
    margin-bottom: 8px;
    padding-left: 42px;
    text-align: center;
  }
  figcaption b {
    display: block;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 1.6rem;
    line-height: 1.2;
  }
  figcaption span {
    font-size: 0.8rem;
    color: var(--ink-2);
    white-space: nowrap;
  }
  .plot {
    position: relative;
    touch-action: pan-x pan-y;
  }
  .rule {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--chart-grid);
    transition: left 0.6s;
  }
  .mid {
    background: var(--chart-axis);
  }
  .line {
    position: relative;
    display: grid;
    align-items: center;
  }
  .lit {
    background: var(--bg-muted);
  }
  .M,
  .F {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .M {
    flex-direction: row-reverse;
  }
  .line i {
    flex: none;
    height: 15px;
    transition: width 0.6s cubic-bezier(0.3, 0.8, 0.3, 1);
  }
  .M i {
    border-radius: 3px 0 0 3px;
  }
  .F i {
    border-radius: 0 3px 3px 0;
  }
  em,
  .age,
  .axis {
    font-family: var(--font-mono);
    font-style: normal;
    font-size: 0.68rem;
    line-height: 1;
    color: var(--ink-2);
  }
  .axis {
    position: relative;
    height: 20px;
    border-top: 1px solid var(--chart-grid);
  }
  .axis span {
    position: absolute;
    top: 7px;
    transform: translateX(-50%);
    transition: left 0.6s;
  }
  .tip {
    position: absolute;
    z-index: 4;
    transform: translateX(-50%);
    white-space: nowrap;
  }
  .still i,
  .still .axis span {
    transition: none;
  }
  @media (max-width: 700px) {
    .top .seg {
      flex-wrap: nowrap;
    }
  }
</style>
