<script lang="ts">
  /**
   * Every crewed launch, one dot per seat, coloured by the lens. By year the missions stack into
   * columns; by length each drifts to how long it flew. The table lists the crews.
   * Suborbital flights stack on top of the year's others, so showing or hiding them moves nothing else.
   */
  import { untrack } from 'svelte';
  import { cubicInOut } from 'svelte/easing';
  import type { Lens } from '$lib/data/lens';
  import { T0, orbital, still, yearOf } from '$lib/data/time';
  import type { Dataset, FlightStats, Stay } from '$lib/data/types';
  import { fmtDate, fmtDays, fmtInt } from '$lib/format';
  import Flag from './Flag.svelte';
  import Swipe from './Swipe.svelte';
  import { DIM, MONO, prepare } from './canvas';

  interface Props {
    ds: Dataset;
    /** Every seat that may be shown, whether or not suborbital flights are. */
    stays: Stay[];
    suborbital?: boolean;
    lens: Lens;
    highlight?: string | null;
    from?: number;
    to?: number;
    mode?: 'year' | 'length';
    table?: boolean;
    /** Least height of the plot; a tall year may need more. */
    height?: number;
  }
  let { ds, stays, suborbital = true, lens, highlight = null, from = T0, to, mode = $bindable('year'), table = $bindable(false), height }: Props = $props();
  const end = $derived(to ?? ds.dataEnd);

  interface Seat {
    s: Stay;
    x: number;
    y: number;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    r: number;
    r0: number;
    r1: number;
  }
  interface Mission {
    f: FlightStats;
    hop: boolean;
    seats: Seat[];
    /** Box around the seats, for the outline and the pointer. */
    box: [number, number, number, number];
  }
  const stats = $derived(new Map(ds.flightStats.map((f) => [f.flight.id, f])));
  // Seats keep their place on screen from one filter or arrangement to the next.
  const known = new Map<Stay, Seat>();
  const missions = $derived.by(() => {
    const by = new Map<string, Seat[]>();
    for (const s of stays) {
      const seat = known.get(s) ?? { s, x: NaN, y: NaN, x0: 0, y0: 0, x1: 0, y1: 0, r: 3, r0: 0, r1: 3 };
      known.set(s, seat);
      (by.get(s.up.id) ?? by.set(s.up.id, []).get(s.up.id)!).push(seat);
    }
    return [...by].map(([id, seats]): Mission => ({ f: stats.get(id)!, hop: !orbital(seats[0].s), seats: seats.sort((a, b) => lens.rank(lens.key(a.s)) - lens.rank(lens.key(b.s))), box: [0, 0, 0, 0] })).sort((a, b) => a.f.launch - b.f.launch);
  });
  const shown = $derived(missions.filter((m) => suborbital || !m.hop));
  const seats = $derived(shown.reduce((a, m) => a + m.seats.length, 0));

  let W = $state(0);
  let H = $state(460);
  let marks: { x?: number; y?: number; text: string }[] = [];
  const L = 34;
  function layout() {
    const [y0, y1] = [yearOf(from), yearOf(end - 1)];
    const col = (W - L - 8) / (y1 - y0 + 1);
    marks = [];
    const every = [1, 2, 5, 10].find((s) => col * s > 38) ?? 20;
    for (let y = Math.ceil(y0 / every) * every; y <= y1; y += every) marks.push({ x: L + (y - y0 + 0.5) * col, text: String(y) });
    if (mode === 'length') {
      H = height ?? (W < 1000 ? 460 : 540);
      const [lo, hi] = [Math.log(7 / 1440), Math.log(Math.max(400, ...missions.map((m) => m.f.duration)))];
      const Y = (d: number) => H - 34 - ((Math.log(Math.max(8 / 1440, d)) - lo) / (hi - lo)) * (H - 54);
      for (const [d, text] of [[10 / 1440, '10 min'], [1 / 24, '1 hr'], [1, '1 day'], [7, '1 wk'], [30.4, '1 mo'], [182.6, '6 mo'], [365, '1 yr']] as const) marks.push({ y: Y(d), text });
      const r = 2.6;
      for (const m of missions) {
        const x = L + ((m.f.launch - Date.UTC(y0, 0, 1)) / (Date.UTC(y1 + 1, 0, 1) - Date.UTC(y0, 0, 1))) * (W - L - 8);
        m.seats.forEach((s, i) => {
          // The crew gathers around the mission's own point.
          const d = m.seats.length === 1 ? 0 : r * 1.7 * Math.sqrt(i + 0.35);
          [s.x1, s.y1, s.r1] = [x + d * Math.cos(i * 2.4), Y(m.f.duration) + d * Math.sin(i * 2.4), r];
        });
      }
    } else {
      // Two seats abreast, missions stacked in launch order, the suborbital ones last.
      const across = col > 30 ? 4 : col > 21 ? 3 : 2;
      const step = Math.min(9.5, (col - 4) / across);
      const tall = new Map<number, number>();
      const rows = (m: Mission) => Math.ceil(m.seats.length / across);
      for (const m of missions) tall.set(yearOf(m.f.launch), (tall.get(yearOf(m.f.launch)) ?? 0) + rows(m) * step + 4);
      H = Math.max(height ?? (W < 1000 ? 380 : 420), Math.max(0, ...tall.values()) + 44);
      const floor = new Map<number, number>();
      for (const m of [...missions].sort((a, b) => Number(a.hop) - Number(b.hop))) {
        const y = yearOf(m.f.launch);
        const base = floor.get(y) ?? H - 32;
        const x = L + (y - y0 + 0.5) * col;
        m.seats.forEach((s, i) => ([s.x1, s.y1, s.r1] = [x + ((i % across) - (across - 1) / 2) * step, base - (Math.floor(i / across) + 0.5) * step, step * 0.4]));
        floor.set(y, base - rows(m) * step - 4);
      }
    }
    for (const m of missions) {
      const p = m.seats[0].r1 + 2;
      m.box = [Math.min(...m.seats.map((s) => s.x1)) - p, Math.min(...m.seats.map((s) => s.y1)) - p, Math.max(...m.seats.map((s) => s.x1)) + p, Math.max(...m.seats.map((s) => s.y1)) + p];
      if (m.hop && !suborbital) for (const s of m.seats) s.r1 = 0;
    }
  }

  let canvas = $state<HTMLCanvasElement>();
  let hover = $state.raw<Mission | null>(null);
  function draw(settled: boolean) {
    const ctx = prepare(canvas, W, H);
    if (!ctx) return;
    ctx.font = `11px ${MONO}`;
    ctx.textBaseline = 'middle';
    for (const m of marks) {
      ctx.fillStyle = DIM;
      if (m.x !== undefined) {
        ctx.textAlign = 'center';
        ctx.fillText(m.text, m.x, H - 14);
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(L + 8, Math.round(m.y!) + 0.5);
        ctx.lineTo(W, Math.round(m.y!) + 0.5);
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.fillText(m.text, 0, m.y! - 7);
      }
    }
    const paths = new Map<string, Path2D>();
    for (const m of missions) {
      if (settled && mode === 'year' && (suborbital || !m.hop)) {
        ctx.fillStyle = m === hover ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.07)';
        ctx.beginPath();
        ctx.roundRect(m.box[0], m.box[1], m.box[2] - m.box[0], m.box[3] - m.box[1], 4);
        ctx.fill();
      }
      for (const s of m.seats) {
        if (s.r < 0.1) continue;
        const k = lens.key(s.s);
        const p = paths.get(k) ?? paths.set(k, new Path2D()).get(k)!;
        p.moveTo(s.x + s.r, s.y);
        p.arc(s.x, s.y, s.r, 0, 7);
      }
    }
    for (const [k, p] of paths) {
      ctx.globalAlpha = highlight && highlight !== k ? 0.16 : 1;
      ctx.fillStyle = lens.cat(k).color;
      ctx.fill(p);
    }
    ctx.globalAlpha = 1;
    if (hover && settled) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(hover.box[0] - 1, hover.box[1] - 1, hover.box[2] - hover.box[0] + 2, hover.box[3] - hover.box[1] + 2, 5);
      ctx.stroke();
    }
  }
  let raf = 0;
  let busy = false;
  let lastW = 0;
  $effect(() => {
    void [missions, suborbital, mode, from, end, height];
    if (!W || table) return;
    untrack(() => {
      hover = null;
      layout();
      const instant = still || (lastW !== 0 && lastW !== W);
      lastW = W;
      for (const m of missions)
        for (const s of m.seats) {
          if (Number.isNaN(s.x)) [s.x, s.y, s.r] = [s.x1, s.r1 ? H - 32 : s.y1, s.r1];
          [s.x0, s.y0, s.r0] = [s.x, s.y, s.r];
        }
      const t0 = performance.now();
      busy = true;
      const tick = (ms: number) => {
        const e = instant ? 9 : (ms - t0) / 1000;
        busy = false;
        for (const m of missions)
          for (const s of m.seats) {
            const p = Math.max(0, Math.min(1, (e - 0.35 * (s.x1 / W)) / 0.8));
            if (p < 1) busy = true;
            const q = cubicInOut(p);
            [s.x, s.y, s.r] = [s.x0 + (s.x1 - s.x0) * q, s.y0 + (s.y1 - s.y0) * q, s.r0 + (s.r1 - s.r0) * q];
          }
        draw(!busy);
        if (busy) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  });
  $effect(() => {
    void [hover, highlight, lens, H];
    if (!busy) untrack(() => draw(true));
  });

  function find(e: PointerEvent) {
    const r = canvas!.getBoundingClientRect();
    const [x, y] = [e.clientX - r.left, e.clientY - r.top];
    let best: Mission | null = null;
    let d = 9;
    for (const m of shown) {
      const gap = Math.hypot(Math.max(m.box[0] - x, 0, x - m.box[2]), Math.max(m.box[1] - y, 0, y - m.box[3]));
      const centre = Math.hypot((m.box[0] + m.box[2]) / 2 - x, (m.box[1] + m.box[3]) / 2 - y) * 0.01;
      if (gap + centre < d) [d, best] = [gap + centre, m];
    }
    hover = best;
  }

  // ---- table twin
  let query = $state('');
  let sort = $state<{ col: 'launch' | 'duration' | 'crew'; dir: 1 | -1 }>({ col: 'launch', dir: -1 });
  const list = $derived.by(() => {
    if (!table) return [];
    const q = query.trim().toLowerCase();
    const has = (f: FlightStats) => f.flight.name.toLowerCase().includes(q) || [...f.crewUp, ...f.crewDown].some((p) => p.name.toLowerCase().includes(q));
    const val = (f: FlightStats) => (sort.col === 'crew' ? f.crewUp.length : f[sort.col]);
    return shown.map((m) => m.f).filter((f) => !q || has(f)).sort((a, b) => sort.dir * (val(a) - val(b)));
  });
  const nation = (c: string) => ds.nationByCode.get(c)?.name ?? c;
</script>

{#snippet head(col: 'launch' | 'duration' | 'crew', text: string)}
  <button onclick={() => (sort = { col, dir: sort.col === col ? (-sort.dir as 1 | -1) : -1 })}>{text}{sort.col === col ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}</button>
{/snippet}

<div class="controls">
  <div class="seg" role="group" aria-label="Arrange by">
    <button class:on={mode === 'year' && !table} aria-pressed={mode === 'year' && !table} onclick={() => ((mode = 'year'), (table = false))}>By year</button>
    <button class:on={mode === 'length' && !table} aria-pressed={mode === 'length' && !table} onclick={() => ((mode = 'length'), (table = false))}>By length</button>
    <button class:on={table} aria-pressed={table} onclick={() => (table = !table)}>Table</button>
  </div>
  {#if table}
    <input type="search" placeholder="Mission or crew member" aria-label="Search missions and crews" bind:value={query} />
  {/if}
  <span class="count">{fmtInt(table ? list.length : shown.length)} missions{table ? '' : `, ${fmtInt(seats)} seats`}</span>
</div>

{#if table}
  <div class="table">
    <table>
      <thead>
        <tr>
          <th>{@render head('launch', 'Launch')}</th>
          <th>Mission</th>
          <th>Launched by</th>
          <th>Destination</th>
          <th class="num">{@render head('duration', 'Length')}</th>
          <th>{@render head('crew', 'Crew')}</th>
        </tr>
      </thead>
      <tbody>
        {#each list as f (f.flight.id)}
          {@const same = f.landing === null || f.flight.crew_up.join() === f.flight.crew_down.join()}
          <tr>
            <td>{fmtDate(new Date(f.launch))}</td>
            <td>
              {#if f.flight.wiki}<a href={f.flight.wiki} target="_blank" rel="noopener">{f.flight.name}</a>{:else}{f.flight.name}{/if}
              {#if f.flight.sector === 'commercial'}<span class="tag">commercial</span>{/if}
              {#if f.landing === null}<span class="tag live">in progress</span>{/if}
            </td>
            <td><Flag code={f.flight.launch_nation} w={20} />&nbsp; {nation(f.flight.launch_nation)}</td>
            <td>{ds.destById.get(f.flight.destination)?.name}</td>
            <td class="num">{f.landing === null ? '–' : fmtDays(f.duration)}</td>
            <td class="crew">
              {#if same}{f.crewUp.map((p) => p.name).join(', ')}
              {:else}
                <span class="faint">Up</span> {f.crewUp.map((p) => p.name).join(', ') || 'nobody'}<br />
                <span class="faint">Down</span> {f.crewDown.map((p) => p.name).join(', ') || 'nobody'}
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <Swipe min={Math.min(1080, (yearOf(end - 1) - yearOf(from) + 1) * 17 + 42)}>
    {#snippet children(wide)}
      <div class="plot" bind:clientWidth={W} style:width="{wide}px" style:height="{H}px">
        <canvas bind:this={canvas} role="img" aria-label="{fmtInt(missions.length)} crewed missions with {fmtInt(seats)} seats, by launch {mode === 'year' ? 'year' : 'date and length'}. The Table button lists the same data." style:cursor={hover ? 'pointer' : 'default'} onpointermove={find} onpointerdown={find} onpointerleave={() => (hover = null)}></canvas>
        {#if hover}
          {@const f = hover.f}
          {@const right = hover.box[0] > W / 2}
          <div class="tooltip-box tip" style:left={right ? 'auto' : `${hover.box[2] + 10}px`} style:right={right ? `${W - hover.box[0] + 10}px` : 'auto'} style:top="{Math.max(0, Math.min(H - 90 - hover.seats.length * 21, hover.box[1] - 20))}px">
            <b>{f.flight.name}</b>
            <div>{fmtDate(new Date(f.launch))} · {f.landing === null ? 'in progress' : fmtDays(f.duration)}</div>
            <div>{ds.destById.get(f.flight.destination)?.name}</div>
            {#each hover.seats as s (s.s.person.id)}<div class="seat"><i style:background={lens.cat(lens.key(s.s)).color}></i><Flag code={s.s.person.nationality[0]} w={16} /> {s.s.person.name}</div>{/each}
          </div>
        {/if}
      </div>
    {/snippet}
  </Swipe>
  <p class="hint">{mode === 'year' ? `Each block is one mission and each dot one seat, stacked in launch order${suborbital ? ', suborbital flights last' : ''}.` : 'Each cluster is one mission, placed by launch date and time from launch to landing.'}</p>
{/if}

<style>
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
    margin-bottom: 14px;
  }
  .controls input {
    width: 230px;
    height: 38px;
    padding: 0 12px;
    font-size: 0.9rem;
  }
  .count,
  .hint {
    font-size: 0.86rem;
    color: var(--ink-2);
  }
  .count {
    margin-left: auto;
  }
  .hint {
    margin: 8px 0 0;
  }
  .plot {
    position: relative;
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  .tip {
    position: absolute;
    z-index: 3;
    white-space: nowrap;
  }
  .seat {
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--ink);
  }
  .seat i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
  .table {
    max-height: 640px;
  }
  .table td {
    vertical-align: top;
  }
  .table .crew {
    min-width: 300px;
    white-space: normal;
    color: var(--ink-2);
  }
  .live {
    background: var(--gold);
    color: #0a0d18;
  }
  @media (max-width: 700px) {
    .controls input {
      flex: 1;
      font-size: 16px;
    }
  }
</style>
