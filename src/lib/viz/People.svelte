<script lang="ts">
  /**
   * One dot per person, sized by time in space and coloured by the lens. The dots rearrange by
   * first flight, time in space, age or group. Drawn on canvas (up to ~750 dots in motion); the
   * search box and the table give the same data without a pointer. Those who have only flown
   * suborbitally are placed after everyone else, with room kept for them, so showing or hiding them
   * moves nobody else.
   */
  import { untrack, type Snippet } from 'svelte';
  import { cubicInOut } from 'svelte/easing';
  import { DAY, bornTime, fmtBorn } from '$lib/data/load';
  import type { Lens } from '$lib/data/lens';
  import { surname } from '$lib/data/people';
  import { T0, YEAR, orbital, still, yearOf } from '$lib/data/time';
  import type { Dataset, PersonStats, Stay } from '$lib/data/types';
  import { fmtDate, fmtDays, fmtInt } from '$lib/format';
  import Flag from './Flag.svelte';
  import { DARK, FONT, GOLD, prepare } from './canvas';
  import { pack } from './pack';

  export type Arrangement = 'first' | 'days' | 'age' | 'group';
  interface Props {
    ds: Dataset;
    /** Everyone in these gets a dot, except that suborbital flights may be hidden. */
    stays: Stay[];
    suborbital?: boolean;
    /** Colours. */
    lens: Lens;
    /** Groups for the last arrangement; none hides it. */
    groupBy?: Lens | null;
    mode?: Arrangement;
    table?: boolean;
    highlight?: string | null;
    from?: number;
    to?: number;
    /** Of the plot. */
    height?: number;
    /** What to call them: "women", "people". */
    noun?: string;
    extra?: Snippet;
  }
  let { ds, stays, suborbital = true, lens, groupBy = null, mode = $bindable('first'), table = $bindable(false), highlight = null, from = T0, to, height, noun = 'people', extra }: Props = $props();
  // svelte-ignore state_referenced_locally
  const data = ds;
  const until = $derived(to ?? data.dataEnd);

  const MODES = $derived([
    { id: 'first', label: 'First flight' },
    { id: 'days', label: 'Time in space' },
    { id: 'age', label: 'Age at first flight' },
    // Age groups are already side by side in the arrangement above.
    ...(groupBy && groupBy.id !== 'none' && groupBy.id !== 'age' ? [{ id: 'group', label: groupBy.short }] : []),
  ] as { id: Arrangement; label: string }[]);
  const arranged = $derived(MODES.some((m) => m.id === mode) ? mode : mode === 'group' && groupBy?.id === 'age' ? 'age' : 'first');

  interface Node {
    s: PersonStats;
    up: boolean;
    /** Their stays among those shown, and the time in them. */
    mine: Stay[];
    days: number;
    /** Their stays when suborbital flights are shown too. */
    all: Stay[];
    /** What their place and size are worked out from: `all`, less any suborbital flights unless those are all they have. */
    core: Stay[];
    hop: boolean;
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
    .map((s) => ({ s, up: s.stays.some((q) => q.ongoing), mine: [], days: 0, all: [], core: [], hop: false, x: 0, y: 0, r: 0, x0: 0, y0: 0, r0: 0, x1: 0, y1: 0, r1: 0 }));
  const byId = new Map(nodes.map((n) => [n.s.person.id, n]));
  const time = (list: Stay[]) => list.reduce((a, s) => a + (s.fullDays ?? s.days), 0);
  /** Everyone with a place in the figure, shown or not. Also refreshes each node's share of the stays. */
  const cast = $derived.by(() => {
    for (const n of nodes) n.all = [];
    for (const s of stays) byId.get(s.person.id)?.all.push(s);
    const on = nodes.filter((n) => n.all.length);
    for (const n of on) {
      const far = n.all.filter(orbital);
      n.hop = !far.length;
      n.core = n.hop ? n.all : far;
      n.days = time(n.core);
    }
    // Later categories last, larger dots first.
    return on.sort((a, b) => lens.rank(lens.ofPerson(a.core)) - lens.rank(lens.ofPerson(b.core)) || b.days - a.days);
  });
  /** Those on show. */
  const show = $derived.by(() => {
    for (const n of nodes) n.mine = [];
    for (const n of cast) n.mine = suborbital ? n.all : n.hop ? [] : n.core;
    return cast.filter((n) => n.mine.length);
  });
  const nation = (s: PersonStats) => s.person.nationality[0];
  const nationName = (c: string) => data.nationByCode.get(c)?.name ?? c;
  let w = $state(0);
  let h = $state(540);
  const AXIS = 30;
  let marks = $state<{ x: number; y: number; label: string; tick: boolean }[]>([]);
  const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

  /** Radii that fill a set share of the area, so the dots stay legible at any size and count. */
  function radii(k: number, n: number) {
    const min = n > 200 ? 2 : 3;
    return (q: Node) => Math.max(min * Math.min(1, k + 0.35), k * Math.sqrt(q.days));
  }

  /** A place for a dot. Someone whose suborbital flight puts them elsewhere has two, one for each case. */
  interface Place {
    n: Node;
    /** Taken only while suborbital flights are shown. */
    late: boolean;
  }
  /** Puts the dot in its place, if it is the one in use. */
  function put(p: Place, twice: Set<Node>, x: number, y: number, r: number) {
    if (p.late ? suborbital || p.n.hop : !(suborbital && twice.has(p.n))) [p.n.x1, p.n.y1, p.n.r1] = [x, y, p.n.mine.length ? r : 0];
  }

  /** Beeswarm: exact x, and the free y nearest the centre line. */
  function swarm(on: Place[], at: (p: Place) => number, r: (n: Node) => number) {
    const placed: { x: number; y: number; r: number; p: Place }[] = [];
    let reach = 0;
    for (const q of [...on].sort((a, b) => Number(a.late) - Number(b.late) || r(b.n) - r(a.n))) {
      const { n } = q;
      const x = at(q);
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
      placed.push({ x, y, r: rr, p: q });
    }
    return { placed, reach };
  }

  function layout(m: Arrangement, on: Node[], groups: Lens | null) {
    const small = w < 600;
    const base = height ?? (small ? 460 : 540);
    const H = base - AXIS;
    const total = on.reduce((a, n) => a + n.days, 0);
    const pad = small ? 16 : 30;
    let k = Math.min(1.7, Math.sqrt((0.27 * w * H) / (Math.PI * Math.max(1, total))));
    const out: typeof marks = [];
    let tall = base;
    if (m === 'group' && groups) {
      const by = new Map<string, Place[]>();
      // Every nation gets a group of its own, coloured or not.
      const of = (list: Stay[]) => (groups.id === 'nationality' ? groups.raw(list[0]) : groups.ofPerson(list));
      const twice = new Set(on.filter((n) => !n.hop && of(n.all) !== of(n.core)));
      const add = (c: string, p: Place) => (by.get(c) ?? by.set(c, []).get(c)!).push(p);
      for (const n of on) {
        add(of(n.core), { n, late: n.hop });
        if (twice.has(n)) add(of(n.all), { n, late: true });
      }
      const LABEL = 18;
      const most = small ? 1100 : 640;
      const least = small ? 72 : 84;
      for (let tries = 0; tries < 20; tries++) {
        const r = radii(k, on.length);
        const packs = [...by].map(([c, g]) => {
          const cs = g.map((p) => ({ p, r: r(p.n) + 0.9, x: 0, y: 0 })).sort((a, b) => b.r - a.r);
          const group = pack(cs.filter((q) => !q.p.late), cs.filter((q) => q.p.late));
          return { c, cs: group.circles, core: group.core, r: group.all, wide: Math.max(group.all * 2, least) };
        });
        // Nations by size, tallest first; categories with an order of their own keep it.
        if (groups.id === 'nationality') packs.sort((a, b) => b.core - a.core || b.r - a.r);
        else packs.sort((a, b) => groups.rank(a.c) - groups.rank(b.c));
        const rows: { items: typeof packs; width: number; tall: number }[] = [];
        for (const p of packs) {
          let row = rows[rows.length - 1];
          if (!row || row.width + p.wide + 14 > w) rows.push((row = { items: [], width: 0, tall: 0 }));
          row.items.push(p);
          row.width += p.wide + 14;
          row.tall = Math.max(row.tall, p.r * 2 + LABEL);
        }
        const need = rows.reduce((a, r2) => a + r2.tall + 10, 0);
        if ((need > most || packs.some((p) => p.r * 2 > w)) && tries < 19) {
          k *= 0.9;
          continue;
        }
        tall = Math.max(base, need);
        let y = Math.max(0, (tall - need) / 2);
        for (const row of rows) {
          let x = (w - row.width) / 2 + 7;
          for (const p of row.items) {
            const cx = x + p.wide / 2;
            const cy = y + (row.tall - LABEL) / 2;
            for (const c of p.cs) put(c.p, twice, cx + c.x, cy + c.y, c.r - 0.9);
            const name = groups.id === 'nationality' ? nationName(p.c) : groups.cat(p.c).label;
            if (suborbital || p.core) out.push({ x: cx, y: cy + p.r + 14, label: SHORT[name] ?? name, tick: false });
            x += p.wide + 14;
          }
          y += row.tall + 10;
        }
        break;
      }
    } else {
      let at: (n: Node, list: Stay[]) => number;
      const tick = (x: number, label: string) => out.push({ x, y: H, label, tick: true });
      if (m === 'days') {
        const X = scale(Math.log(8 / 1440), Math.log(1200), pad, w - pad);
        at = (_, list) => X(Math.log(Math.max(8 / 1440, time(list))));
        for (const [d, l] of [[10 / 1440, '10 min'], [1 / 24, '1 hour'], [1, '1 day'], [7, '1 week'], [30.4, '1 month'], [182.6, '6 months'], [730.5, '2 years']] as const)
          if (!small || !['1 hour', '1 week', '6 months'].includes(l)) tick(X(Math.log(d)), l);
      } else if (m === 'age') {
        const ages = on.map((n) => n.s.stays[0].age).filter((a) => a !== null);
        // People with no published birth date stand apart, in a column of their own.
        const unknown = on.some((n) => n.s.stays[0].age === null);
        const gap = unknown ? (small ? 62 : 110) : 0;
        const X = scale(Math.min(18, ...ages), Math.max(...ages, 80), pad, w - pad - gap);
        at = (n) => (n.s.stays[0].age === null ? w - gap / 2 : X(n.s.stays[0].age));
        for (let a = 20; a <= 90; a += 10) if (a <= Math.max(...ages) + 2) tick(X(a), String(a));
        if (unknown && show.some((n) => n.s.stays[0].age === null)) tick(w - gap / 2, small ? 'unknown' : 'not published');
      } else {
        const X = scale(from, until, pad, w - pad);
        at = (_, list) => X(list[0].start);
        const years = (until - from) / YEAR;
        const step = [1, 2, 5, 10, 15].find((s) => ((w - 2 * pad) / years) * s > 48) ?? 20;
        for (let y = Math.ceil(yearOf(from) / step) * step; y <= yearOf(until); y++) if (y % step === 0 && Date.UTC(y, 0, 1) >= from) tick(X(Date.UTC(y, 0, 1)), String(y));
      }
      const twice = new Set(on.filter((n) => !n.hop && Math.abs(at(n, n.all) - at(n, n.core)) > 1));
      const places = on.flatMap((n): Place[] => [{ n, late: n.hop }, ...(twice.has(n) ? [{ n, late: true }] : [])]);
      const x = (p: Place) => at(p.n, p.late ? p.n.all : p.n.core);
      let best = swarm(places, x, radii(k, on.length));
      for (let i = 0; i < 20 && best.reach > H / 2 - 2; i++) best = swarm(places, x, radii((k *= 0.9), on.length));
      for (const q of best.placed) put(q.p, twice, q.x, H / 2 + q.y, q.r);
    }
    const here = new Set(on);
    for (const n of nodes) if (!here.has(n)) [n.x1, n.y1, n.r1] = [n.x || w / 2, n.y || H / 2, 0];
    marks = out;
    h = tall;
  }
  const SHORT: Record<string, string> = { 'United States': 'USA', 'United Kingdom': 'UK', 'United Arab Emirates': 'UAE', 'Saint Kitts and Nevis': 'St Kitts & Nevis' };

  let canvas = $state<HTMLCanvasElement>();
  // Raw: nodes are mutated by the animation loop, and a proxy would hold on to stale positions.
  let hover = $state.raw<Node | null>(null);
  let picked = $state.raw<Node | null>(null);
  const shown = $derived(hover ?? (picked && picked.mine.length ? picked : null));

  function draw() {
    const ctx = prepare(canvas, w, h);
    if (!ctx) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const n of nodes) {
      if (n.r < 0.2) continue;
      const key = lens.ofPerson(n.mine.length ? n.mine : n.all.length ? n.all : n.s.stays);
      ctx.globalAlpha = highlight && highlight !== key ? 0.18 : shown && shown !== n ? 0.6 : 1;
      ctx.fillStyle = lens.cat(key).color;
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
        const name = surname(n.s.person);
        const size = Math.min(13, n.r * 0.5);
        ctx.font = `600 ${size}px ${FONT}`;
        if (size >= 9 && ctx.measureText(name).width < n.r * 2 - 5) {
          ctx.fillStyle = DARK;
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
      // Opening move: dots grow out of the centre line at their own place.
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
    const [m, on, width, groups] = [arranged, cast, w, groupBy];
    void [show, from, until, height];
    if (!width || !started || table) return;
    untrack(() => layout(m, on, groups));
    const resized = lastW !== 0 && lastW !== width;
    lastW = width;
    untrack(() => animate(resized || still));
    return () => cancelAnimationFrame(raf);
  });
  $effect(() => {
    void [shown, highlight, lens, h];
    if (started) draw();
  });
  let root: HTMLElement;
  $effect(() => {
    // Hold the opening animation until the figure is on screen.
    const io = new IntersectionObserver(([e]) => e.isIntersecting && ((started = true), io.disconnect()), { rootMargin: '0px 0px -20% 0px' });
    io.observe(root);
    return () => io.disconnect();
  });

  function near(e: PointerEvent | MouseEvent) {
    const r = canvas!.getBoundingClientRect();
    const [x, y] = [e.clientX - r.left, e.clientY - r.top];
    let best: Node | null = null;
    let d = 12;
    for (const n of show) {
      if (n.r < 0.5) continue;
      const q = Math.hypot(n.x - x, n.y - y) - n.r;
      if (q < d) [d, best] = [q, n];
    }
    return best;
  }
  let query = $state('');
  const found = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return q ? show.filter((n) => n.s.person.name.toLowerCase().includes(q)) : show;
  });
  function search() {
    const q = query.trim().toLowerCase();
    if (!q) return void (picked = null);
    const hit = found.find((n) => n.s.person.name.toLowerCase() === q) ?? (q.length > 2 ? found[0] : undefined);
    if (hit) picked = hit;
  }

  // ---- table twin
  type Col = 'name' | 'nation' | 'sex' | 'born' | 'first' | 'age' | 'flights' | 'days';
  const COLS: { id: Col; label: string; num?: boolean }[] = [
    { id: 'name', label: 'Name' },
    { id: 'nation', label: 'Nationality' },
    { id: 'sex', label: 'Sex' },
    { id: 'born', label: 'Born' },
    { id: 'first', label: 'First flight' },
    { id: 'age', label: 'Age then', num: true },
    { id: 'flights', label: 'Flights', num: true },
    { id: 'days', label: 'Time in space', num: true },
  ];
  let sort = $state<{ col: Col; dir: 1 | -1 }>({ col: 'first', dir: -1 });
  const val = (n: Node, c: Col): string | number => {
    const p = n.s.person;
    if (c === 'name') return p.name;
    if (c === 'nation') return nationName(p.nationality[0]);
    if (c === 'sex') return p.sex;
    if (c === 'born') return bornTime(p.born) ?? Infinity;
    if (c === 'age') return n.s.stays[0].age ?? Infinity;
    return n.s[c];
  };
  const sorted = $derived(
    table
      ? [...found].sort((a, b) => {
          const [p, q] = [val(a, sort.col), val(b, sort.col)];
          return sort.dir * (typeof p === 'string' ? p.localeCompare(q as string) : p === q ? 0 : p - (q as number));
        })
      : [],
  );
</script>

<div class="people" bind:this={root}>
  <div class="controls">
    <div class="seg" role="group" aria-label="Arrange by">
      {#each MODES as m (m.id)}
        <button class:on={arranged === m.id && !table} aria-pressed={arranged === m.id && !table} onclick={() => ((mode = m.id), (table = false))}>{m.label}</button>
      {/each}
      <button class:on={table} aria-pressed={table} onclick={() => (table = !table)}>Table</button>
    </div>
    <div class="side">
      {@render extra?.()}
      <input class="find" type="search" list="people-names" placeholder="Find a name" aria-label="Find someone by name" bind:value={query} oninput={search} />
      <datalist id="people-names">{#each show as n (n.s.person.id)}<option value={n.s.person.name}></option>{/each}</datalist>
    </div>
  </div>

  {#if table}
    <p class="hint">{fmtInt(sorted.length)} {noun}</p>
    <div class="table">
      <table>
        <thead>
          <tr>
            {#each COLS as c (c.id)}
              <th aria-sort={sort.col === c.id ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'} class:num={c.num}>
                <button onclick={() => (sort = { col: c.id, dir: sort.col === c.id ? (-sort.dir as 1 | -1) : c.id === 'flights' || c.id === 'days' || c.id === 'first' ? -1 : 1 })}>{c.label}<span aria-hidden="true">{sort.col === c.id ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}</span></button>
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each sorted as n (n.s.person.id)}
            {@const p = n.s.person}
            {@const age = n.s.stays[0].age}
            <tr>
              <td>{#if p.wiki}<a href={p.wiki} target="_blank" rel="noopener">{p.name}</a>{:else}{p.name}{/if}</td>
              <td title={p.nationality.map(nationName).join(', ')}>{#each p.nationality as c (c)}<Flag code={c} w={20} />&nbsp;{/each} {nationName(p.nationality[0])}</td>
              <td>{p.sex === 'F' ? 'Female' : 'Male'}</td>
              <td>{fmtBorn(p.born, fmtDate)}</td>
              <td>{fmtDate(new Date(n.s.first))} <span class="faint">· {n.s.stays[0].up.name}</span></td>
              <td class="num">{age === null ? '–' : Math.floor(age)}</td>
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
        aria-label="One dot for each of {fmtInt(show.length)} {noun}, sized by time in space. The Table button lists the same data."
        onpointermove={(e) => e.pointerType === 'mouse' && (hover = near(e))}
        onpointerleave={() => (hover = null)}
        onclick={(e) => (picked = near(e))}
      ></canvas>
      {#if !show.length}<p class="none">Nobody matches these filters.</p>{/if}
      {#if shown}
        {@const s = shown.s}
        {@const right = shown.x1 > w / 2}
        <div class="info" class:flipped={right} class:locked={!hover} style:--x="{right ? w - shown.x1 + shown.r1 + 14 : shown.x1 + shown.r1 + 14}px" style:--y="{Math.min(h - 200, Math.max(0, shown.y1 - 60))}px">
          <div class="top">
            <Flag code={nation(s)} w={30} />
            <div>
              <b>{s.person.name}</b>
              <span>{nationName(nation(s))}{shown.up ? ' · in space now' : ''}</span>
            </div>
          </div>
          <p><b>{fmtDays(s.days)}</b> over {s.flights} {s.flights === 1 ? 'flight' : 'flights'}</p>
          <ul>
            {#each s.stays as q (q.start)}
              <li><span>{q.up.name}</span><span>{yearOf(q.start)}{q.age === null ? '' : `, aged ${Math.floor(q.age)}`} · {fmtDays((q.end - q.start) / DAY)}</span></li>
            {/each}
          </ul>
          {#if !hover && s.person.wiki}<a href={s.person.wiki} target="_blank" rel="noopener">Wikipedia</a>{/if}
        </div>
      {/if}
    </div>
    <p class="hint">Each dot is one person. Area shows time in space; a gold ring marks those in space now.</p>
  {/if}
</div>

<style>
  .people {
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
  .side {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .find {
    width: 170px;
    height: 38px;
    padding: 0 12px;
    font-size: 0.9rem;
  }
  .plot {
    position: relative;
    transition: height 0.4s;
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
  .none {
    position: absolute;
    inset: 40% 0 auto;
    text-align: center;
    color: var(--ink-2);
  }
  .info {
    position: absolute;
    z-index: 2;
    left: var(--x);
    top: var(--y);
    width: 270px;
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
  .top b {
    display: block;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 1.25rem;
    line-height: 1.15;
  }
  .top div span,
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
  .info li span:last-child {
    text-align: right;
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
    max-height: 600px;
    margin-top: 8px;
    overflow: auto;
  }
  @media (max-width: 700px) {
    /* The card docks to the bottom of the plot, clear of the finger. */
    .info,
    .info.flipped {
      left: 0;
      right: 0;
      top: auto;
      bottom: 34px;
      width: auto;
    }
    .side {
      width: 100%;
      justify-content: space-between;
    }
    .find {
      flex: 1;
      max-width: 220px;
      font-size: 16px;
    }
  }
</style>
