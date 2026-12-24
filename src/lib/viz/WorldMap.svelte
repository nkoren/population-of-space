<script lang="ts">
  /**
   * One dot per person, gathered at their home country on a dotted map and coloured by the lens.
   * Crowded neighbours are nudged apart and tied back to where they belong. The year slider
   * replays who had flown by then. Those who have only flown suborbitally stand round the outside of
   * their group, with room kept for them, so showing or hiding them moves nobody else.
   */
  import { untrack } from 'svelte';
  import { cubicOut } from 'svelte/easing';
  import { Tween } from 'svelte/motion';
  import type { Lens } from '$lib/data/lens';
  import { T0, YEAR, orbital, still, yearOf } from '$lib/data/time';
  import type { Dataset, Stay } from '$lib/data/types';
  import { fmtDays, fmtInt } from '$lib/format';
  import Flag from './Flag.svelte';
  import Swipe from './Swipe.svelte';
  import { FONT, GOLD, label, prepare } from './canvas';
  import { homeOf, land } from './land';
  import { pack } from './pack';

  interface Props {
    ds: Dataset;
    /** Everyone who may be shown, whether or not suborbital flights are. */
    stays: Stay[];
    suborbital?: boolean;
    lens: Lens;
    highlight?: string | null;
    /** Last instant on the slider; the first is the earliest stay shown. */
    to?: number;
    /** Tallest the map may be; it narrows to fit. */
    height?: number;
    sizing?: 'people' | 'days';
    onpick?: (code: string) => void;
  }
  let { ds, stays, suborbital = true, lens, highlight = null, to, height, sizing = $bindable('people'), onpick }: Props = $props();
  const end = $derived(to ?? ds.dataEnd);
  const begin = $derived(Math.max(T0, stays.reduce((a, s) => Math.min(a, s.start), end)));

  const SIZES = [
    { id: 'people', label: 'People' },
    { id: 'days', label: 'Time in space' },
  ] as const;

  // Equal Earth projection, centred on 10° E so that no country is cut in two.
  const [A1, A2, A3, A4, S3] = [1.340264, -0.081106, 0.000893, 0.003796, Math.sqrt(3) / 2];
  const RAD = Math.PI / 180;
  const project = (lon: number, lat: number): [number, number] => {
    let l = lon - 10 * RAD;
    if (l < -Math.PI) l += 2 * Math.PI;
    const q = Math.asin(S3 * Math.sin(lat));
    const q2 = q * q;
    const q6 = q2 * q2 * q2;
    return [(l * Math.cos(q)) / (S3 * (A1 + 3 * A2 * q2 + q6 * (7 * A3 + 9 * A4 * q2))), q * (A1 + A2 * q2 + q6 * (A3 + A4 * q2))];
  };
  const [TOPY, LOWY] = [project(0, 82 * RAD)[1], project(0, -52 * RAD)[1]];
  const ground = land();
  const dots = Array.from(ground.lon, (l, i) => project(l, ground.lat[i]));

  interface Dot {
    /** Their stays, and those in orbit or beyond. */
    all: Stay[];
    far: Stay[];
    /** Has only flown suborbitally. */
    hop: boolean;
    x: number;
    y: number;
    r: number;
  }
  interface Home {
    code: string;
    name: string;
    dots: Dot[];
    /** Nobody from here has been to orbit. */
    hop: boolean;
    /** projected home, and the centre after neighbours have made room */
    hx: number;
    hy: number;
    x: number;
    y: number;
    r: number;
  }
  function layout(W: number): Home[] {
    const k = W / 5.48;
    const unit = Math.max(1.75, Math.min(2.7, W / 480));
    const by = new Map<string, Map<string, Stay[]>>();
    for (const s of stays) {
      const c = s.person.nationality[0];
      const g = by.get(c) ?? by.set(c, new Map()).get(c)!;
      (g.get(s.person.id) ?? g.set(s.person.id, []).get(s.person.id)!).push(s);
    }
    const time = (q: Stay[]) => q.reduce((a, s) => a + s.days, 0);
    const far = stays.filter(orbital);
    const own = far.length ? far : stays;
    const total = time(own);
    const count = new Set(own.map((s) => s.person.id)).size;
    // Both sizings use the same ink overall.
    const perDay = Math.sqrt((count * (unit + 0.4) ** 2) / Math.max(1, total));
    const homes = [...by].flatMap(([code, g]): Home[] => {
      const p = homeOf(code);
      if (!p) return [];
      // Packed in order of first flight, so the group grows outwards as the years pass.
      const people = [...g.values()]
        .map((all) => {
          const far = all.filter(orbital);
          const own = far.length ? far : all;
          return { all, far, hop: !far.length, start: own[0].start, r: sizing === 'people' ? unit + 0.4 : Math.max(1.1, perDay * Math.sqrt(time(own)) + 0.4), x: 0, y: 0 };
        })
        .sort((a, b) => a.start - b.start);
      const group = pack(people.filter((q) => !q.hop), people.filter((q) => q.hop));
      const [px, py] = project(p[0] * RAD, p[1] * RAD);
      const [hx, hy] = [W / 2 + px * k, 14 + (TOPY - py) * k];
      return [{ code, name: ds.nationByCode.get(code)?.name ?? code, dots: group.circles.map(({ all, far, hop, x, y, r }) => ({ all, far, hop, x, y, r: r - 0.4 })), hop: people.every((q) => q.hop), hx, hy, x: hx, y: hy, r: group.all + 2.5 }];
    });
    homes.sort((a, b) => b.r - a.r);
    // Push overlapping groups apart; the smaller one gives way.
    for (let i = 0; i < 260; i++) {
      for (const a of homes) {
        a.x += (a.hx - a.x) * 0.03;
        a.y += (a.hy - a.y) * 0.03;
      }
      for (let p = 0; p < homes.length; p++)
        for (let q = p + 1; q < homes.length; q++) {
          const [a, b] = [homes[p], homes[q]];
          let [dx, dy] = [b.x - a.x, b.y - a.y];
          const d = Math.hypot(dx, dy) || 0.01;
          const lap = a.r + b.r + 2 - d;
          if (lap <= 0) continue;
          [dx, dy] = [(dx / d) * lap, (dy / d) * lap];
          const share = b.r ** 2 / (a.r ** 2 + b.r ** 2);
          a.x -= dx * share;
          a.y -= dy * share;
          b.x += dx * (1 - share);
          b.y += dy * (1 - share);
        }
      for (const a of homes) [a.x, a.y] = [Math.max(a.r, Math.min(W - a.r, a.x)), Math.max(a.r, a.y)];
    }
    return homes;
  }

  let W = $state(0);
  const cap = $derived(height ? ((height - 14) * 5.48) / (TOPY - LOWY) : Infinity);
  const H = $derived(Math.round(14 + (TOPY - LOWY) * (W / 5.48)));
  const homes = $derived.by(() => {
    void [stays, sizing];
    return W ? untrack(() => layout(W)) : [];
  });
  /** The stays of theirs that count at the moment. */
  const flights = $derived((d: Dot) => (suborbital ? d.all : d.far));
  /** When they first flew; never, for someone who is hidden. */
  const start = $derived((d: Dot) => flights(d)[0]?.start ?? Infinity);
  const keys = $derived(new Map(homes.flatMap((q) => q.dots.map((d) => [d, lens.ofPerson(d.hop ? d.all : flights(d))]))));
  /** Suborbital flyers come and go in their places. */
  // svelte-ignore state_referenced_locally
  const hops = new Tween(suborbital ? 1 : 0, { duration: still ? 0 : 600, easing: cubicOut });
  $effect(() => {
    hops.target = suborbital ? 1 : 0;
  });

  // ---- the year on show
  let t = $state<number | null>(null);
  const at = $derived(t === null ? end : Math.max(begin, Math.min(end, t)));
  let playing = $state(false);
  let raf = 0;
  function stop() {
    playing = false;
    cancelAnimationFrame(raf);
  }
  function play() {
    if (playing) return stop();
    if (at >= end - YEAR / 12) t = begin;
    playing = true;
    let last = performance.now();
    const pace = Math.max(1, (end - begin) / YEAR / 22);
    const tick = (ms: number) => {
      if (!playing) return;
      t = Math.min(end, at + ((ms - last) / 1000) * pace * YEAR);
      last = ms;
      if (t >= end) stop();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  $effect(() => () => cancelAnimationFrame(raf));
  const count = $derived.by(() => {
    let people = 0;
    let nations = 0;
    for (const q of homes) {
      const n = q.dots.reduce((a, d) => a + (start(d) <= at ? 1 : 0), 0);
      people += n;
      if (n) nations++;
    }
    return { people, nations };
  });

  let canvas = $state<HTMLCanvasElement>();
  let hover = $state<string | null>(null);
  const over = $derived(homes.find((q) => q.code === hover));
  // Dots grow in when the layout changes.
  let grown = $state(still ? 1 : 0);
  let seen = $state(false);
  $effect(() => {
    void homes;
    if (still || !seen) return;
    const t0 = performance.now();
    let id = 0;
    const tick = (ms: number) => {
      grown = Math.max(0, Math.min(1, (ms - t0) / 900));
      if (grown < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  });
  let root: HTMLElement;
  $effect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && ((seen = true), io.disconnect()), { rootMargin: '0px 0px -20% 0px' });
    io.observe(root);
    return () => io.disconnect();
  });

  $effect(() => {
    const ctx = prepare(canvas, W, H);
    if (!ctx) return;
    const k = W / 5.48;
    const s = Math.max(0.7, W / 1050);
    const part = hops.current;
    // Someone on their way out is still drawn.
    const since = (d: Dot) => (d.hop ? (part > 0 ? d.all[0].start : Infinity) : start(d));
    const flown = new Set(homes.filter((q) => q.dots.some((d) => since(d) <= at)).map((q) => q.code));
    const paths = { other: new Path2D(), flown: new Path2D(), over: new Path2D() };
    dots.forEach(([x, y], i) => {
      if (y < LOWY) return;
      const code = ground.codes[ground.nation[i]];
      const p = code && code === hover ? paths.over : code && flown.has(code) ? paths.flown : paths.other;
      p.rect(W / 2 + x * k - s, 14 + (TOPY - y) * k - s, 2 * s, 2 * s);
    });
    ctx.fillStyle = 'rgba(156,195,255,0.17)';
    ctx.fill(paths.other);
    ctx.fillStyle = 'rgba(156,195,255,0.4)';
    ctx.fill(paths.flown);
    ctx.fillStyle = GOLD;
    ctx.fill(paths.over);

    const e = cubicOut(grown);
    ctx.font = `500 ${W < 1000 ? 11 : 12}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const q of homes) {
      if (!flown.has(q.code)) continue;
      const shown = q.hop ? part : 1;
      ctx.globalAlpha = shown;
      if (Math.hypot(q.x - q.hx, q.y - q.hy) > q.r) {
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(q.hx, q.hy);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(6,9,18,0.82)';
      ctx.beginPath();
      const reach = (list: Dot[]) => Math.max(4, ...list.filter((d) => since(d) <= at).map((d) => Math.hypot(d.x, d.y) + d.r)) + 2;
      const inner = reach(q.hop ? q.dots : q.dots.filter((d) => !d.hop));
      ctx.arc(q.x, q.y, (inner + (reach(q.dots) - inner) * part) * e, 0, 7);
      ctx.fill();
      ctx.strokeStyle = q.code === hover ? '#fff' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = q.code === hover ? 1.6 : 0.8;
      ctx.stroke();
      for (const d of q.dots) {
        const from = since(d);
        if (from > at) continue;
        const key = keys.get(d)!;
        const r = d.r * (d.hop ? part : 1);
        // New arrivals pop in over their first months.
        const pop = still ? 1 : Math.min(1, 0.3 + (at - from) / (YEAR * 0.8));
        ctx.globalAlpha = highlight && highlight !== key ? 0.16 : 1;
        ctx.fillStyle = lens.cat(key).color;
        ctx.beginPath();
        ctx.arc(q.x + d.x * e, q.y + d.y * e, r * e * (at >= end ? 1 : pop + 0.8 * (1 - pop) * 2), 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // Names, largest group first, wherever one fits. Nations with only suborbital flyers choose last
    // and every group's room is kept, so that their coming and going moves no other name.
    const taken: [number, number, number, number][] = homes.filter((q) => q.hop || flown.has(q.code)).map((q) => [q.x - q.r, q.y - q.r, q.x + q.r, q.y + q.r]);
    for (const q of [...homes].sort((a, b) => Number(a.hop) - Number(b.hop))) {
      if (!flown.has(q.code)) continue;
      const half = ctx.measureText(q.name).width / 2 + 2;
      for (const [x, y] of [[q.x, q.y + q.r + 9], [q.x, q.y - q.r - 8], [q.x + q.r + half + 2, q.y], [q.x - q.r - half - 2, q.y]]) {
        const box: [number, number, number, number] = [x - half, y - 7, x + half, y + 7];
        if (box[0] < 0 || box[2] > W || box[1] < 0 || box[3] > H) continue;
        if (taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
        taken.push(box);
        ctx.globalAlpha = e * (q.hop ? part : 1);
        label(ctx, q.name, x, y, q.code === hover ? '#fff' : 'rgba(242,244,248,0.86)');
        ctx.globalAlpha = 1;
        break;
      }
    }
  });

  function find(e: PointerEvent | MouseEvent) {
    const r = canvas!.getBoundingClientRect();
    const [x, y] = [e.clientX - r.left, e.clientY - r.top];
    let best: string | null = null;
    let d = 10;
    for (const q of homes) {
      const gap = Math.hypot(q.x - x, q.y - y) - q.r;
      if (gap < d && q.dots.some((p) => start(p) <= at)) [d, best] = [gap, q.code];
    }
    hover = best;
  }
  const about = $derived.by(() => {
    if (!over) return null;
    const mine = over.dots.filter((d) => start(d) <= at);
    if (!mine.length) return null;
    const n = new Map<string, number>();
    for (const d of mine) n.set(keys.get(d)!, (n.get(keys.get(d)!) ?? 0) + 1);
    const flown = mine.flatMap(flights);
    const first = flown.reduce((a, s) => (s.start < a.start ? s : a));
    const days = flown.filter((s) => s.start <= at).reduce((a, s) => a + s.days, 0);
    return { people: mine.length, days, first, split: lens.cats.flatMap((c) => (n.get(c.key) ? [{ c, n: n.get(c.key)! }] : [])) };
  });
</script>

<div class="map" bind:this={root}>
  <div class="bar">
    <button class="play" onclick={play} aria-label={playing ? 'Pause' : 'Play the years'}>
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d={playing ? 'M2 1h3.5v12H2zM8.5 1H12v12H8.5z' : 'M2.5 1l10 6-10 6z'} fill="currentColor" /></svg>
    </button>
    <input type="range" min={begin} max={end} step={YEAR / 52} value={at} oninput={(e) => (stop(), (t = +e.currentTarget.value))} aria-label="Year" aria-valuetext={String(yearOf(at))} />
    <p class="now"><b>{yearOf(at)}</b> <span>{fmtInt(count.people)} {count.people === 1 ? 'person' : 'people'} from {count.nations} {count.nations === 1 ? 'nation' : 'nations'}</span></p>
    <div class="seg" role="group" aria-label="Size by">
      {#each SIZES as s (s.id)}<button class:on={sizing === s.id} aria-pressed={sizing === s.id} onclick={() => (sizing = s.id)}>{s.label}</button>{/each}
    </div>
  </div>
  <Swipe min={920} start={0.5}>
    {#snippet children(wide)}
      <div class="plot" bind:clientWidth={W} style:width="{Math.min(wide, cap)}px" style:height="{H}px">
        <canvas
          bind:this={canvas}
          role="img"
          aria-label="World map with one dot for each of {fmtInt(count.people)} people from {count.nations} nations who had flown by {yearOf(at)}."
          style:cursor={hover ? 'pointer' : 'default'}
          onpointermove={find}
          onpointerdown={find}
          onpointerleave={() => (hover = null)}
          onclick={(e) => (find(e), hover && e.detail > 0 && onpick?.(hover))}
        ></canvas>
        {#if over && about}
          <div class="tooltip-box tip" style:left="{Math.max(110, Math.min(W - 110, over.x))}px" style:top="{over.y > H * 0.5 ? over.y - over.r - 10 : over.y + over.r + 10}px" class:up={over.y > H * 0.5}>
            <b><Flag code={over.code} w={20} /> {over.name}</b>
            <div>{fmtInt(about.people)} {about.people === 1 ? 'person' : 'people'}, {fmtDays(about.days)} in space</div>
            <div>First: {about.first.person.name}, {yearOf(about.first.start)}</div>
            {#if lens.id !== 'none' && lens.id !== 'nationality'}
              {#each about.split as q (q.c.key)}<div class="row"><i style:background={q.c.color}></i>{q.c.label}<b>{q.n}</b></div>{/each}
            {/if}
          </div>
        {/if}
      </div>
    {/snippet}
  </Swipe>
</div>

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
    margin-bottom: 14px;
  }
  .bar input {
    flex: 1 1 160px;
    max-width: 420px;
    padding: 0;
    border: 0;
    background: none;
    accent-color: var(--gold);
  }
  .now {
    flex: 1 1 auto;
    margin: 0;
    color: var(--ink-2);
    font-size: 0.92rem;
    font-variant-numeric: tabular-nums;
  }
  .now b {
    margin-right: 6px;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 1.9rem;
    line-height: 1;
    color: var(--ink);
    vertical-align: -0.1em;
  }
  .plot {
    position: relative;
    margin: 0 auto;
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  .tip {
    position: absolute;
    z-index: 3;
    transform: translateX(-50%);
    min-width: 190px;
    white-space: nowrap;
  }
  .tip.up {
    transform: translate(-50%, -100%);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .row i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }
  .row b {
    margin-left: auto;
  }
  @media (max-width: 700px) {
    .bar input {
      flex-basis: 60%;
    }
  }
</style>
