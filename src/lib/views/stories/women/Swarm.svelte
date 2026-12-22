<script lang="ts">
  /**
   * Every woman who has flown, one dot each, sized by total time in space. The dots rearrange by
   * first flight, time in space, age or nationality; men can be added for scale. Drawn on canvas
   * (up to ~750 dots in motion); the search box and the table give the same data without a pointer.
   */
  import { packSiblings, packEnclose } from 'd3-hierarchy';
  import { cubicInOut } from 'svelte/easing';
  import type { Dataset, PersonStats } from '$lib/data/types';
  import { DAY } from '$lib/data/load';
  import { fmtDate, fmtDays, fmtInt } from '$lib/format';
  import { img } from '$lib/eras';
  import { BLUE, GOLD, PINK } from './colors';

  let { ds }: { ds: Dataset } = $props();
  // svelte-ignore state_referenced_locally
  const data = ds;

  const MODES = [
    { id: 'first', label: 'First flight' },
    { id: 'days', label: 'Time in space' },
    { id: 'age', label: 'Age at first flight' },
    { id: 'nation', label: 'Nationality' },
  ] as const;
  type Mode = (typeof MODES)[number]['id'];
  let mode = $state<Mode>('first');
  let men = $state(false);
  let table = $state(false);

  interface Node {
    s: PersonStats;
    f: boolean;
    up: boolean;
    x: number;
    y: number;
    r: number;
    x0: number;
    y0: number;
    r0: number;
    x1: number;
    y1: number;
    r1: number;
  }
  const nodes: Node[] = data.personStats
    .filter((s) => s.flights > 0)
    .map((s) => ({ s, f: s.person.sex === 'F', up: s.stays.some((q) => q.ongoing), x: 0, y: 0, r: 0, x0: 0, y0: 0, r0: 0, x1: 0, y1: 0, r1: 0 }))
    // Women last, so they are drawn on top.
    .sort((a, b) => Number(a.f) - Number(b.f) || b.s.days - a.s.days);
  const womenList = nodes.filter((n) => n.f).sort((a, b) => a.s.first - b.s.first);
  const nation = (s: PersonStats) => s.person.nationality[0];
  /** Family name for the dot labels: first in Chinese and Korean names, last (with any particle) elsewhere. */
  const surname = (s: PersonStats) => {
    const w = s.person.name.split(' ');
    if (['CN', 'KR'].includes(nation(s))) return w[0];
    const i = w.findIndex((x, j) => j > 0 && /^(van|vande|von|de|di)$/i.test(x));
    return i > 0 ? w.slice(i).join(' ') : w[w.length - 1];
  };
  const nationName = (c: string) => data.nationByCode.get(c)?.name ?? c;
  const withWomen = new Set(womenList.map((n) => nation(n.s)));

  let w = $state(0);
  const h = $derived(w < 600 ? 460 : 540);
  const AXIS = 30;
  let marks = $state<{ x: number; y: number; label: string; tick: boolean }[]>([]);

  const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

  /** Radii that fill a set share of the area, so the dots stay legible at any size and count. */
  function radii(show: Node[], k: number) {
    const min = show.length > 200 ? 2 : 3;
    return (n: Node) => Math.max(min * Math.min(1, k + 0.35), k * Math.sqrt(n.s.days));
  }

  /** Beeswarm: exact x, and the free y nearest the centre line. */
  function swarm(show: Node[], at: (n: Node) => number, r: (n: Node) => number) {
    const placed: { x: number; y: number; r: number; n: Node }[] = [];
    let reach = 0;
    for (const n of [...show].sort((a, b) => r(b) - r(a))) {
      const x = at(n);
      const rr = r(n);
      const blocks: [number, number][] = [];
      for (const p of placed) {
        const dx = Math.abs(p.x - x);
        const d = p.r + rr + 1;
        if (dx < d) {
          const s = Math.sqrt(d * d - dx * dx);
          blocks.push([p.y - s, p.y + s]);
        }
      }
      let y = 0;
      if (blocks.length) {
        const free = (v: number) => blocks.every(([a, b]) => v <= a + 1e-6 || v >= b - 1e-6);
        const c = [0, ...blocks.flat()].sort((a, b) => Math.abs(a) - Math.abs(b));
        y = c.find(free) ?? 0;
      }
      reach = Math.max(reach, Math.abs(y) + rr);
      placed.push({ x, y, r: rr, n });
    }
    return { placed, reach };
  }

  function layout(m: Mode, withMen: boolean) {
    const show = nodes.filter((n) => n.f || withMen);
    const H = h - AXIS;
    const total = show.reduce((a, n) => a + n.s.days, 0);
    const pad = w < 600 ? 16 : 30;
    let k = Math.min(1.7, Math.sqrt((0.27 * w * H) / (Math.PI * total)));
    const out: typeof marks = [];
    if (m === 'nation') {
      const groups = new Map<string, Node[]>();
      for (const n of show) {
        const c = withWomen.has(nation(n.s)) ? nation(n.s) : 'other';
        (groups.get(c) ?? groups.set(c, []).get(c)!).push(n);
      }
      const LABEL = 18;
      for (let tries = 0; tries < 16; tries++) {
        const r = radii(show, k);
        const packs = [...groups]
          .map(([c, g]) => {
            const cs = packSiblings(g.sort((a, b) => r(b) - r(a)).map((n) => ({ n, r: r(n) + 0.9, x: 0, y: 0 })));
            const e = packEnclose(cs);
            return { c, cs, e, wide: Math.max(e.r * 2, w < 600 ? 72 : 84) };
          })
          .sort((a, b) => Number(a.c === 'other') - Number(b.c === 'other') || b.e.r - a.e.r);
        // Shelves, left to right, tallest first.
        const rows: { items: typeof packs; width: number; tall: number }[] = [];
        for (const p of packs) {
          let row = rows[rows.length - 1];
          if (!row || row.width + p.wide + 14 > w) rows.push((row = { items: [], width: 0, tall: 0 }));
          row.items.push(p);
          row.width += p.wide + 14;
          row.tall = Math.max(row.tall, p.e.r * 2 + LABEL);
        }
        const tall = rows.reduce((a, r2) => a + r2.tall + 10, 0);
        if (tall > h && tries < 15) {
          k *= 0.9;
          continue;
        }
        let y = Math.max(0, (h - tall) / 2);
        for (const row of rows) {
          let x = (w - row.width) / 2 + 7;
          for (const p of row.items) {
            const cx = x + p.wide / 2;
            const cy = y + (row.tall - LABEL) / 2;
            for (const c of p.cs) [c.n.x1, c.n.y1, c.n.r1] = [cx + c.x - p.e.x, cy + c.y - p.e.y, c.r - 0.9];
            out.push({ x: cx, y: cy + p.e.r + 14, label: p.c === 'other' ? 'Other nations' : nationName(p.c).replace('United States', 'USA').replace('United Kingdom', 'UK'), tick: false });
            x += p.wide + 14;
          }
          y += row.tall + 10;
        }
        break;
      }
    } else {
      let at: (n: Node) => number;
      const tick = (x: number, label: string) => out.push({ x, y: H, label, tick: true });
      if (m === 'first') {
        const X = scale(Date.UTC(1961, 0, 1), data.dataEnd, pad, w - pad);
        at = (n) => X(n.s.first);
        for (const y of w < 600 ? [1965, 1980, 1995, 2010, 2025] : [1965, 1970, 1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2025]) tick(X(Date.UTC(y, 0, 1)), String(y));
      } else if (m === 'days') {
        const X = scale(Math.log(8 / 1440), Math.log(1200), pad, w - pad);
        at = (n) => X(Math.log(Math.max(8 / 1440, n.s.days)));
        for (const [d, l] of [[10 / 1440, '10 min'], [1 / 24, '1 hour'], [1, '1 day'], [7, '1 week'], [30.4, '1 month'], [182.6, '6 months'], [730.5, '2 years']] as const)
          if (w >= 600 || !['1 hour', '1 week', '6 months'].includes(l)) tick(X(Math.log(d)), l);
      } else {
        const ages = show.map((n) => n.s.stays[0].age).filter((a) => a !== null);
        // People with no published birth date stand apart, in a column of their own.
        const unknown = show.some((n) => n.s.stays[0].age === null);
        const gap = unknown ? (w < 600 ? 62 : 110) : 0;
        const X = scale(Math.min(18, ...ages), Math.max(...ages, 80), pad, w - pad - gap);
        at = (n) => (n.s.stays[0].age === null ? w - gap / 2 : X(n.s.stays[0].age));
        for (let a = 20; a <= 90; a += 10) if (a <= Math.max(...ages) + 2) tick(X(a), String(a));
        if (unknown) tick(w - gap / 2, w < 600 ? 'unknown' : 'not published');
      }
      let best = swarm(show, at, radii(show, k));
      for (let i = 0; i < 16 && best.reach > H / 2 - 2; i++) best = swarm(show, at, radii(show, (k *= 0.9)));
      for (const p of best.placed) [p.n.x1, p.n.y1, p.n.r1] = [p.x, H / 2 + p.y, p.r];
    }
    if (!withMen) for (const n of nodes) if (!n.f) [n.x1, n.y1, n.r1] = [n.x || w / 2, n.y || H / 2, 0];
    marks = out;
  }

  let canvas = $state<HTMLCanvasElement>();
  // Raw: nodes are mutated by the animation loop, and a proxy would hold on to stale positions.
  let hover = $state.raw<Node | null>(null);
  let picked = $state.raw<Node | null>(null);
  const shown = $derived(hover ?? picked);

  function draw() {
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [W, H] = [Math.round(w * dpr), Math.round(h * dpr)];
    if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const n of nodes) {
      if (n.r < 0.2) continue;
      ctx.globalAlpha = shown && shown !== n ? 0.6 : 1;
      ctx.fillStyle = n.f ? PINK : BLUE;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, 7);
      ctx.fill();
      if (n.up) {
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 2, 0, 7);
        ctx.stroke();
      }
      if (n.r > 15) {
        const name = surname(n.s);
        const size = Math.min(13, n.r * 0.5);
        ctx.font = `600 ${size}px 'IBM Plex Sans', system-ui, sans-serif`;
        if (size >= 9 && ctx.measureText(name).width < n.r * 2 - 5) {
          ctx.fillStyle = '#0a0d18';
          ctx.fillText(name, n.x, n.y + 0.5);
        }
      }
    }
    ctx.globalAlpha = 1;
    if (shown && shown.r > 0) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(shown.x, shown.y, shown.r + 3, 0, 7);
      ctx.stroke();
    }
  }
  let raf = 0;
  let started = $state(false);
  let first = true;
  function animate(instant: boolean) {
    cancelAnimationFrame(raf);
    for (const n of nodes) [n.x0, n.y0, n.r0] = [n.x, n.y, n.r];
    if (first) {
      // Opening move: dots grow out of the centre line at their own date.
      for (const n of nodes) [n.x0, n.y0, n.r0] = [n.x1, (h - AXIS) / 2, 0];
      first = false;
    }
    const t0 = performance.now();
    const tick = (ms: number) => {
      const e = instant ? 1 : (ms - t0) / 1000;
      let busy = false;
      for (const n of nodes) {
        // Left to right, so the rearrangement sweeps across.
        const p = instant ? 1 : Math.max(0, Math.min(1, (e - 0.35 * (n.x1 / Math.max(1, w))) / 0.75));
        if (p < 1) busy = true;
        const q = cubicInOut(p);
        n.x = n.x0 + (n.x1 - n.x0) * q;
        n.y = n.y0 + (n.y1 - n.y0) * q;
        n.r = n.r0 + (n.r1 - n.r0) * q;
      }
      draw();
      if (busy) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  let lastW = 0;
  $effect(() => {
    const [m, all, width] = [mode, men, w];
    if (!width || !started || table) return;
    layout(m, all);
    const resized = lastW !== 0 && lastW !== width;
    lastW = width;
    animate(resized || matchMedia('(prefers-reduced-motion: reduce)').matches);
    return () => cancelAnimationFrame(raf);
  });
  $effect(() => {
    void shown;
    if (started) draw();
  });
  let root: HTMLElement;
  $effect(() => {
    // Hold the opening animation until the figure is on screen.
    const io = new IntersectionObserver(([e]) => e.isIntersecting && ((started = true), io.disconnect()), { rootMargin: '0px 0px -25% 0px' });
    io.observe(root);
    return () => io.disconnect();
  });

  function near(e: PointerEvent | MouseEvent) {
    const r = canvas!.getBoundingClientRect();
    const [x, y] = [e.clientX - r.left, e.clientY - r.top];
    let best: Node | null = null;
    let d = 12;
    for (const n of nodes) {
      if (n.r < 0.5) continue;
      const q = Math.hypot(n.x - x, n.y - y) - n.r;
      if (q < d) [d, best] = [q, n];
    }
    return best;
  }
  let query = $state('');
  function search() {
    const q = query.trim().toLowerCase();
    if (!q) return void (picked = null);
    const hit = nodes.find((n) => n.f && n.s.person.name.toLowerCase() === q) ?? womenList.find((n) => q.length > 2 && n.s.person.name.toLowerCase().includes(q));
    if (hit) picked = hit;
  }

  // ---- table twin
  type Col = 'name' | 'nation' | 'first' | 'flights' | 'days';
  let sort = $state<{ col: Col; dir: 1 | -1 }>({ col: 'first', dir: 1 });
  const val = (n: Node, c: Col) => (c === 'name' ? n.s.person.name : c === 'nation' ? nationName(nation(n.s)) : n.s[c]);
  const sorted = $derived(
    [...womenList].sort((a, b) => {
      const [p, q] = [val(a, sort.col), val(b, sort.col)];
      return sort.dir * (typeof p === 'string' ? p.localeCompare(q as string) : p - (q as number));
    }),
  );
  const COLS: { id: Col; label: string }[] = [
    { id: 'name', label: 'Name' },
    { id: 'nation', label: 'Nationality' },
    { id: 'first', label: 'First flight' },
    { id: 'flights', label: 'Flights' },
    { id: 'days', label: 'Time in space' },
  ];
</script>

<div class="swarm" bind:this={root}>
  <div class="controls">
    <div class="seg" role="group" aria-label="Arrange by">
      {#each MODES as m (m.id)}
        <button class:on={mode === m.id && !table} aria-pressed={mode === m.id && !table} onclick={() => ((mode = m.id), (table = false))}>{m.label}</button>
      {/each}
      <button class:on={table} aria-pressed={table} onclick={() => (table = !table)}>Table</button>
    </div>
    <div class="right">
      <label class="check"><input type="checkbox" bind:checked={men} disabled={table} /> Add men for scale</label>
      <input class="find" type="search" list="women-names" placeholder="Find a name" aria-label="Find a woman by name" bind:value={query} oninput={search} />
      <datalist id="women-names">{#each womenList as n (n.s.person.id)}<option value={n.s.person.name}></option>{/each}</datalist>
    </div>
  </div>

  {#if table}
    <div class="table">
      <table>
        <thead>
          <tr>
            {#each COLS as c (c.id)}
              <th aria-sort={sort.col === c.id ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'} class:num={c.id === 'flights' || c.id === 'days'}>
                <button onclick={() => (sort = { col: c.id, dir: sort.col === c.id ? (-sort.dir as 1 | -1) : c.id === 'flights' || c.id === 'days' ? -1 : 1 })}>{c.label}<span aria-hidden="true">{sort.col === c.id ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}</span></button>
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each sorted as n (n.s.person.id)}
            <tr>
              <td><a href={n.s.person.wiki} target="_blank" rel="noopener">{n.s.person.name}</a></td>
              <td>{nationName(nation(n.s))}</td>
              <td>{fmtDate(new Date(n.s.first))}</td>
              <td class="num">{n.s.flights}</td>
              <td class="num">{fmtDays(n.s.days)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <div class="plot" style:height="{h}px" bind:clientWidth={w}>
      {#each marks as m (m.label)}
        {#if m.tick}<div class="grid" style:left="{m.x}px" style:height="{m.y}px"></div>{/if}
        <span class="mark" class:tick={m.tick} style:left="{m.x}px" style:top="{m.tick ? m.y + 8 : m.y - 8}px">{m.label}</span>
      {/each}
      <canvas
        bind:this={canvas}
        style:cursor={hover ? 'pointer' : 'default'}
        aria-label="One dot for each of the {fmtInt(womenList.length)} women who have flown, sized by time in space. The Table button lists the same data."
        onpointermove={(e) => e.pointerType === 'mouse' && (hover = near(e))}
        onpointerleave={() => (hover = null)}
        onclick={(e) => (picked = near(e))}
      ></canvas>
    </div>
    {#if shown}
      {@const s = shown.s}
      {@const right = shown.x1 > w / 2}
      <div class="info" class:flipped={right} class:locked={!hover} style:--x="{right ? w - shown.x1 + shown.r1 + 14 : shown.x1 + shown.r1 + 14}px" style:--y="{Math.min(h - 200, Math.max(0, shown.y1 - 60))}px">
        <div class="top">
          <img src={img(`flags/${nation(s).toLowerCase()}.svg`)} alt="" width="26" height="17" />
          <div>
            <b>{s.person.name}</b>
            <span>{nationName(nation(s))}{shown.up ? ' · in space now' : ''}</span>
          </div>
        </div>
        <p><b>{fmtDays(s.days)}</b> over {s.flights} {s.flights === 1 ? 'flight' : 'flights'}</p>
        <ul>
          {#each s.stays as q (q.start)}
            <li><span>{q.up.name}</span><span>{new Date(q.start).getUTCFullYear()} · {fmtDays((q.end - q.start) / DAY)}</span></li>
          {/each}
        </ul>
        {#if !hover && s.person.wiki}<a href={s.person.wiki} target="_blank" rel="noopener">Wikipedia</a>{/if}
      </div>
    {:else}
      <p class="hint">Each dot is one person. Area shows total time in space; a gold ring marks those in space now.</p>
    {/if}
  {/if}
</div>

<style>
  .swarm {
    position: relative;
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 20px;
    margin-bottom: 14px;
  }
  .right {
    display: flex;
    align-items: center;
    gap: 16px;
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
  .find {
    width: 170px;
    height: 38px;
    padding: 0 12px;
    font-size: 0.9rem;
  }
  .plot {
    position: relative;
  }
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    touch-action: manipulation;
  }
  .grid {
    position: absolute;
    top: 0;
    width: 1px;
    background: var(--chart-grid);
  }
  .mark {
    position: absolute;
    transform: translateX(-50%);
    font-size: 0.8rem;
    white-space: nowrap;
    color: var(--ink-2);
  }
  .mark.tick {
    font-family: var(--font-mono);
    font-size: 0.72rem;
  }
  .info {
    position: absolute;
    z-index: 2;
    left: var(--x);
    top: calc(52px + var(--y));
    width: 250px;
    padding: 14px 16px;
    border: 1px solid var(--line-strong);
    border-radius: 12px;
    background: rgba(10, 13, 24, 0.95);
    box-shadow: var(--shadow);
    font-size: 0.86rem;
    pointer-events: none;
  }
  .info.locked {
    pointer-events: auto;
  }
  .info.flipped {
    left: auto;
    right: var(--x);
  }
  .top {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .top img {
    object-fit: cover;
    border-radius: 2px;
  }
  .top b {
    display: block;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 1.25rem;
    line-height: 1.15;
  }
  .top span,
  .info li span:last-child {
    color: var(--ink-2);
    font-size: 0.8rem;
  }
  .info p {
    margin: 10px 0 6px;
  }
  .info ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .info li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 3px 0;
  }
  .info a {
    display: inline-block;
    margin-top: 8px;
  }
  .hint {
    margin: 10px 0 0;
    font-size: 0.86rem;
    color: var(--ink-2);
  }
  .table {
    max-height: 570px;
    overflow: auto;
  }
  th {
    position: sticky;
    top: 0;
    background: #0b0f1c;
    text-align: left;
    font-weight: 500;
  }
  th button {
    border: 0;
    background: none;
    padding: 10px 12px 10px 0;
    color: var(--ink-2);
    font-size: 0.82rem;
    white-space: nowrap;
  }
  td {
    padding: 8px 12px 8px 0;
    border-top: 1px solid var(--line);
    font-size: 0.9rem;
  }
  td a {
    color: var(--ink);
  }
  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  @media (max-width: 700px) {
    .info,
    .info.flipped {
      position: static;
      width: auto;
      margin-top: 12px;
      box-shadow: none;
    }
    .right {
      width: 100%;
      justify-content: space-between;
    }
    .find {
      width: 150px;
      font-size: 16px;
    }
    .table {
      overflow: auto;
    }
    td {
      white-space: nowrap;
    }
  }
</style>
