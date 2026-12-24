<script lang="ts">
  /** Seats from each nation (left) to whose rocket carried them (right), for a choice of years. */
  import { cubicInOut } from 'svelte/easing';
  import { Tween } from 'svelte/motion';
  import { NATION_COLORS, OTHER } from '$lib/data/dimensions';
  import { lensFor } from '$lib/data/lens';
  import { still, yearOf } from '$lib/data/time';
  import type { Dataset, Stay } from '$lib/data/types';
  import { fmtInt } from '$lib/format';
  import Flag from './Flag.svelte';

  let { ds, stays }: { ds: Dataset; stays: Stay[] } = $props();
  // svelte-ignore state_referenced_locally
  const data = ds;
  const lens = lensFor(data, 'nationality');
  const nations = lens.cats.map((c) => c.key);
  const rockets = ['RU', 'US', 'CN'];
  const NAMES: Record<string, string> = { RU: 'Russian rockets', US: 'American rockets', CN: 'Chinese rockets' };
  const last = yearOf(data.dataEnd);
  const SPANS: [number, number][] = [[1961, last], [1961, 1980], [1981, 1995], [1996, 2011], [2012, 2019], [2020, last]];

  let pick = $state(0);
  // One number per nation and rocket, in a fixed order, so the ribbons can glide between periods.
  const counts = (k: number) => {
    const [a, b] = SPANS[k];
    const n = new Array(nations.length * rockets.length).fill(0);
    for (const s of stays) {
      const y = yearOf(s.start);
      if (y >= a && y <= b) n[nations.indexOf(lens.key(s)) * rockets.length + rockets.indexOf(s.up.launch_nation)]++;
    }
    return n as number[];
  };
  const goal = $derived(counts(pick));
  const share = (n: number[]) => n.map((v) => v / Math.max(1, n.reduce((a, b) => a + b, 0)));
  const flow = new Tween(share(counts(0)), { duration: still ? 0 : 900, easing: cubicInOut });
  $effect(() => {
    flow.target = share(goal);
  });

  let w = $state(900);
  const narrow = $derived(w < 620);
  const H = 460;
  const shape = $derived.by(() => {
    const v = flow.current;
    const row = nations.map((_, i) => rockets.reduce((a, _, j) => a + v[i * 3 + j], 0));
    const col = rockets.map((_, j) => nations.reduce((a, _, i) => a + v[i * 3 + j], 0));
    // A node takes the height of its seats, or of its label when that is taller. Slots close as a
    // node empties. Seats keep one scale: the largest at which both columns fit.
    const open = (n: number) => Math.min(1, n * 200);
    const slots = (list: number[], unit: number, min: number, gap: number) => list.map((n) => Math.max(n * unit, open(n) * min) + open(n) * gap);
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
    const fits = (unit: number) => Math.max(sum(slots(row, unit, 17, 5)), sum(slots(col, unit, 52, 14))) <= H;
    let [room, high] = [0, H];
    for (let i = 0; i < 16; i++) fits((room + high) / 2) ? (room = (room + high) / 2) : (high = (room + high) / 2);
    const place = (list: number[], min: number, gap: number) => {
      const size = slots(list, room, min, gap);
      let y = (H - sum(size) + gap) / 2;
      return list.map((n, i) => {
        const top = y + (size[i] - open(n) * gap - n * room) / 2;
        y += size[i];
        return { top, h: n * room };
      });
    };
    const left = place(row, 17, 5);
    const right = place(col, 52, 14);
    const from = left.map((q) => q.top);
    const into = right.map((q) => q.top);
    const [x0, x1] = [narrow ? 74 : 170, w - (narrow ? 92 : 190)];
    const mid = (x0 + x1) / 2;
    const ribbons = nations.flatMap((n, i) =>
      rockets.map((r, j) => {
        const t = v[i * 3 + j] * room;
        const [a, b] = [from[i], into[j]];
        from[i] += t;
        into[j] += t;
        return { id: `${n}-${r}`, i, j, t, d: `M${x0} ${a}C${mid} ${a} ${mid} ${b} ${x1} ${b}V${b + t}C${mid} ${b + t} ${mid} ${a + t} ${x0} ${a + t}Z` };
      }),
    );
    return { left, right, ribbons, x0, x1 };
  });
  let over = $state<{ i: number | null; j: number | null }>({ i: null, j: null });
  const lit = (i: number, j: number) => (over.i === null || over.i === i) && (over.j === null || over.j === j);
  const label = (i: number) => (nations[i] === OTHER ? 'Other' : lens.cats[i].label);
  const row = (i: number) => rockets.reduce((a, _, j) => a + goal[i * 3 + j], 0);
  const col = (j: number) => nations.reduce((a, _, i) => a + goal[i * 3 + j], 0);
  const none = () => (over = { i: null, j: null });
  const text = $derived.by(() => {
    if (over.i === null && over.j === null) return `${fmtInt(goal.reduce((a, b) => a + b, 0))} seats, ${SPANS[pick].join('–')}`;
    if (over.i !== null && over.j !== null) return `${label(over.i)}: ${fmtInt(goal[over.i * 3 + over.j])} seats on ${NAMES[rockets[over.j]]}`;
    if (over.i !== null) return `${label(over.i)}: ${rockets.map((_, j) => [goal[over.i! * 3 + j], j]).filter(([n]) => n).map(([n, j]) => `${fmtInt(n)} on ${NAMES[rockets[j]]}`).join(', ')}`;
    return `${NAMES[rockets[over.j!]]}: ${fmtInt(col(over.j!))} seats`;
  });
</script>

<div class="top">
  <div class="seg" role="group" aria-label="Years">
    {#each SPANS as [a, b], i (i)}<button class:on={pick === i} aria-pressed={pick === i} onclick={() => (pick = i)}>{i ? `${a}–${b === last ? 'today' : b}` : 'All years'}</button>{/each}
  </div>
  <p aria-live="polite">{text}</p>
</div>
<div class="flows" bind:clientWidth={w} style:height="{H}px">
  <svg width={w} height={H} role="img" aria-label="Seats from each nation to each launching nation, {SPANS[pick].join(' to ')}. {nations.map((_, i) => (row(i) ? `${label(i)} ${row(i)}` : '')).filter(Boolean).join(', ')}.">
    {#each shape.ribbons as r (r.id)}
      {#if r.t > 0.05}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <path d={r.d} fill={lens.cats[r.i].color} fill-opacity={lit(r.i, r.j) ? (over.i === null && over.j === null ? 0.5 : 0.78) : 0.09} onpointerenter={() => (over = { i: r.i, j: r.j })} onpointerleave={none} />
      {/if}
    {/each}
    {#each shape.left as q, i (nations[i])}<rect x={shape.x0 - 6} y={q.top} width="6" height={q.h} fill={lens.cats[i].color} rx="1.5" />{/each}
    {#each shape.right as q, j (rockets[j])}<rect x={shape.x1} y={q.top} width="6" height={q.h} fill={NATION_COLORS[rockets[j]]} rx="1.5" />{/each}
  </svg>
  {#each nations as n, i (n)}
    {@const q = shape.left[i]}
    {#if goal[i * 3] + goal[i * 3 + 1] + goal[i * 3 + 2] > 0}
      <button class="name" style:top="{q.top + q.h / 2}px" style:right="{w - shape.x0 + 14}px" onpointerenter={() => (over = { i, j: null })} onpointerleave={none} onfocus={() => (over = { i, j: null })} onblur={none}>
        {#if !narrow}{label(i)}{/if}{#if n !== OTHER}<Flag code={n} w={narrow ? 18 : 22} />{:else if narrow}Other{/if}<b>{fmtInt(row(i))}</b>
      </button>
    {/if}
  {/each}
  {#each rockets as r, j (r)}
    {@const q = shape.right[j]}
    {#if col(j) > 0}
      <button class="name rocket" style:top="{q.top + q.h / 2}px" style:left="{shape.x1 + 14}px" onpointerenter={() => (over = { i: null, j })} onpointerleave={none} onfocus={() => (over = { i: null, j })} onblur={none}>
        <b>{fmtInt(col(j))}</b><span>{NAMES[r]}</span>
      </button>
    {/if}
  {/each}
</div>

<style>
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 20px;
    margin-bottom: 18px;
  }
  .top p {
    margin: 0;
    color: var(--ink-2);
    font-size: 0.92rem;
  }
  .flows {
    position: relative;
  }
  svg {
    display: block;
  }
  path {
    transition: fill-opacity 0.2s;
  }
  .name {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 9px;
    transform: translateY(-50%);
    padding: 0;
    border: 0;
    background: none;
    white-space: nowrap;
    font-size: 0.88rem;
    line-height: 1.1;
    color: var(--ink);
  }
  .name b {
    min-width: 1.9em;
    text-align: right;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--ink);
  }
  .rocket {
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }
  .rocket b {
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 2.2rem;
    line-height: 1;
    text-align: left;
  }
  .rocket span {
    color: var(--ink-2);
  }
  @media (max-width: 700px) {
    .name {
      gap: 6px;
      font-size: 0.78rem;
    }
    .rocket {
      white-space: normal;
      text-align: left;
      width: 76px;
    }
    .rocket b {
      font-size: 1.6rem;
    }
  }
</style>
