<script lang="ts">
  /**
   * Date across, age up: one thread per person from first launch to last landing, bright while they
   * were in space. A date draws a line down the chart and names everyone aboard at their age.
   * Demographers call this a Lexis diagram. Drawn on canvas; hover or tap a thread to read it.
   */
  import { DAY, bornTime } from '$lib/data/load';
  import type { Lens } from '$lib/data/lens';
  import { surname } from '$lib/data/people';
  import { YEAR, yearOf } from '$lib/data/time';
  import type { Dataset, Person, Stay } from '$lib/data/types';
  import { fmtDays } from '$lib/format';
  import Flag from './Flag.svelte';
  import Swipe from './Swipe.svelte';
  import { DIM, FONT, INK, MONO, label, prepare } from './canvas';

  interface Props {
    ds: Dataset;
    stays: Stay[];
    lens: Lens;
    from: number;
    to: number;
    /** Date to read the ages at. What comes after it is dimmed. */
    t?: number | null;
    highlight?: string | null;
    /** Average age of those in orbit, one point a year. */
    mean?: boolean;
    /**
     * Fill the positioned parent, over a timeline that already carries the years: line up with it,
     * and leave room for the date. Otherwise the figure has a height of its own.
     */
    stage?: boolean;
    height?: number;
  }
  let { ds, stays, lens, from, to, t = null, highlight = null, mean = false, stage = false, height = 480 }: Props = $props();

  let canvas = $state<HTMLCanvasElement>();
  let swiping = $state(false);
  let w = $state(0);
  let h = $state(0);

  interface Thread {
    person: Person;
    born: number;
    stays: Stay[];
  }
  const threads = $derived.by(() => {
    const by = new Map<string, Thread>();
    for (const s of stays) {
      const born = bornTime(s.person.born);
      if (born === null) continue;
      const had = by.get(s.person.id);
      if (had) had.stays.push(s);
      else by.set(s.person.id, { person: s.person, born, stays: [s] });
    }
    return [...by.values()];
  });
  const missing = $derived(new Set(stays.filter((s) => s.person.born === null).map((s) => s.person.id)).size);
  const range = $derived.by(() => {
    let [lo, hi] = [30, 60];
    for (const q of threads) for (const s of q.stays) [lo, hi] = [Math.min(lo, s.age!), Math.max(hi, s.age!)];
    return [Math.floor(lo) - 3, Math.ceil(hi) + 3];
  });
  /** Average age aboard by year, weighted by time. */
  const average = $derived.by(() => {
    if (!mean) return [];
    const acc = new Map<number, [number, number]>();
    for (const q of threads)
      for (const s of q.stays) {
        if (s.up.destination === 'suborbital') continue;
        for (let y = yearOf(s.start); y <= yearOf(s.end); y++) {
          const [a, b] = [Math.max(s.start, Date.UTC(y, 0, 1)), Math.min(s.end, Date.UTC(y + 1, 0, 1))];
          if (b <= a) continue;
          const e = acc.get(y) ?? acc.set(y, [0, 0]).get(y)!;
          e[0] += b - a;
          e[1] += ((b - a) * ((a + b) / 2 - q.born)) / YEAR;
        }
      }
    return [...acc].sort((a, b) => a[0] - b[0]).map(([y, [d, v]]) => ({ y, t: Math.min(Date.UTC(y, 6, 1), ds.dataEnd), age: v / d }));
  });

  const M = $derived(stage ? (w < 600 ? { l: 12, r: 12, t: 92, b: 6 } : { l: 17, r: 17, t: 112, b: 10 }) : { l: swiping ? 12 : 30, r: 14, t: 8, b: 26 });
  const X = $derived((v: number) => M.l + ((v - from) / (to - from)) * (w - M.l - M.r));
  const Y = $derived((age: number) => h - M.b - ((age - range[0]) / (range[1] - range[0])) * (h - M.t - M.b));

  let over = $state.raw<Thread | null>(null);
  let at = $state({ x: 0, y: 0 });

  $effect(() => {
    const ctx = prepare(canvas, w, h);
    if (!ctx) return;
    const small = w < 600;
    ctx.textBaseline = 'middle';
    // Ages and years.
    ctx.font = `11px ${MONO}`;
    ctx.lineWidth = 1;
    for (let a = Math.ceil(range[0] / 10) * 10; a <= range[1]; a += 10) {
      const y = Math.round(Y(a)) + 0.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.beginPath();
      ctx.moveTo(M.l, y);
      ctx.lineTo(w - M.r, y);
      ctx.stroke();
      ctx.fillStyle = DIM;
      ctx.textAlign = 'right';
      if (!stage && !swiping) ctx.fillText(String(a), M.l - 8, y);
    }
    const years = (to - from) / YEAR;
    const step = [1, 2, 5, 10].find((s) => ((w - M.l) / years) * s > 46) ?? 20;
    ctx.textAlign = 'center';
    if (!stage) for (let y = Math.ceil(yearOf(from) / step) * step; Date.UTC(y, 0, 1) < to; y += step) {
      const x = X(Date.UTC(y, 0, 1));
      if (x < M.l + 8 || x > w - M.r - 8) continue;
      ctx.fillText(String(y), x, h - 9);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(M.l, 0, w - M.l, h - M.b + 1);
    ctx.clip();
    // Threads between flights, then the flights themselves, batched by colour.
    const faint = new Path2D();
    const past = new Map<string, Path2D>();
    const later = new Map<string, Path2D>();
    const wide = Math.max(1.6, Math.min(3.4, 1.4 + 26 / years));
    for (const q of threads) {
      const [a, b] = [q.stays[0].start, q.stays[q.stays.length - 1].end];
      if (b < from || a > to) continue;
      if (q.stays.length > 1) {
        const stop = t === null ? b : Math.min(b, Math.max(a, t));
        faint.moveTo(X(a), Y((a - q.born) / YEAR));
        faint.lineTo(X(stop), Y((stop - q.born) / YEAR));
      }
      for (const s of q.stays) {
        if (s.end < from || s.start > to) continue;
        const key = lens.key(s);
        const put = (map: typeof past, u: number, v: number) => {
          const p = map.get(key) ?? map.set(key, new Path2D()).get(key)!;
          const [x0, x1] = [X(u), X(v)];
          p.moveTo(x0, Y((u - q.born) / YEAR));
          // At least a round dot, so a flight of minutes still shows.
          p.lineTo(Math.max(x1, x0 + 0.01), Y((v - q.born) / YEAR));
        };
        if (t === null || s.end <= t) put(past, s.start, s.end);
        else if (s.start > t) put(later, s.start, s.end);
        else {
          put(past, s.start, t);
          put(later, t, s.end);
        }
      }
    }
    ctx.strokeStyle = 'rgba(200,215,245,0.17)';
    ctx.lineWidth = 0.8;
    ctx.stroke(faint);
    ctx.lineCap = 'round';
    ctx.lineWidth = wide;
    const quiet = over ? 0.45 : 1;
    for (const [map, a] of [[later, 0.16], [past, 1]] as const)
      for (const [key, p] of map) {
        ctx.globalAlpha = a * quiet * (highlight && highlight !== key ? 0.15 : 1);
        ctx.strokeStyle = lens.cat(key).color;
        ctx.stroke(p);
      }
    ctx.globalAlpha = 1;

    if (average.length > 1) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#000';
      ctx.shadowBlur = 5;
      ctx.beginPath();
      let prev = -9;
      for (const p of average) {
        if (t !== null && p.t > t) break;
        if (p.y === prev + 1) ctx.lineTo(X(p.t), Y(p.age));
        else ctx.moveTo(X(p.t), Y(p.age));
        prev = p.y;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    if (over) {
      const [a, b] = [over.stays[0].start, over.stays[over.stays.length - 1].end];
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(X(a), Y((a - over.born) / YEAR));
      ctx.lineTo(X(b), Y((b - over.born) / YEAR));
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = wide + 2.4;
      ctx.beginPath();
      for (const s of over.stays) {
        ctx.moveTo(X(s.start), Y((s.start - over.born) / YEAR));
        ctx.lineTo(Math.max(X(s.end), X(s.start) + 0.01), Y((s.end - over.born) / YEAR));
      }
      ctx.stroke();
    }
    ctx.restore();

    if (stage) {
      // Here the ages sit on their lines, so that the plot can start where the timeline does. They
      // move to the far end when the date line is on top of them.
      const right = t !== null && X(t) < M.l + 40;
      ctx.font = `11px ${MONO}`;
      ctx.textAlign = right ? 'right' : 'left';
      for (let a = Math.ceil(range[0] / 10) * 10; a <= range[1]; a += 10) label(ctx, String(a), right ? w - M.r : M.l, Y(a) - 7, DIM);
    }

    // The date, and who is aboard at what age.
    if (t !== null) {
      const x = X(t);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, M.t);
      ctx.lineTo(x, h - M.b);
      ctx.stroke();
      const up = threads
        .flatMap((q) => {
          const s = q.stays.find((s) => s.start <= t && (s.ongoing || s.end > t));
          return s ? [{ q, s, age: (t - q.born) / YEAR, y: 0 }] : [];
        })
        .sort((a, b) => b.age - a.age);
      const line = Math.min(small ? 12 : 16, (h - M.t - M.b) / Math.max(1, up.length));
      ctx.font = `500 ${Math.min(small ? 11 : 13, line * 0.9)}px ${FONT}`;
      // Labels keep a line apart: push down from the top, then back up from the bottom.
      up.forEach((p, i) => (p.y = Math.max(Y(p.age), i ? up[i - 1].y + line : M.t + 6)));
      for (let i = up.length - 1; i >= 0; i--) up[i].y = Math.min(up[i].y, i === up.length - 1 ? h - M.b - 4 : up[i + 1].y - line);
      const left = x > w * 0.66;
      const dir = left ? -1 : 1;
      ctx.textAlign = left ? 'right' : 'left';
      for (const p of up) {
        const y = Y(p.age);
        const color = lens.cat(lens.key(p.s)).color;
        ctx.globalAlpha = highlight && highlight !== lens.key(p.s) ? 0.3 : 1;
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + dir * 6, y);
        ctx.lineTo(x + dir * 18, p.y);
        ctx.stroke();
        ctx.shadowColor = color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, small ? 4 : 5, 0, 7);
        ctx.fill();
        ctx.shadowBlur = 0;
        label(ctx, `${surname(p.q.person)} ${Math.floor(p.age)}`, x + dir * 22, p.y, INK);
      }
      ctx.globalAlpha = 1;
    }
  });

  function find(e: PointerEvent) {
    const r = canvas!.getBoundingClientRect();
    const [x, y] = [e.clientX - r.left, e.clientY - r.top];
    const when = from + ((x - M.l) / (w - M.l - M.r)) * (to - from);
    const slack = (6 / (w - M.l - M.r)) * (to - from);
    let best: Thread | null = null;
    let d = 11;
    for (const q of threads) {
      const [a, b] = [q.stays[0].start, q.stays[q.stays.length - 1].end];
      if (when < a - slack || when > b + slack) continue;
      const near = q.stays.some((s) => when > s.start - slack && when < s.end + slack);
      const gap = Math.abs(Y((when - q.born) / YEAR) - y) + (near ? 0 : 4);
      if (gap < d) [d, best] = [gap, q];
    }
    over = best;
    at = { x, y };
  }
  const ages = $derived([10, 20, 30, 40, 50, 60, 70, 80, 90].filter((a) => a >= range[0] && a <= range[1]));
  const summary = $derived(`Age of each person in space by date, ${yearOf(from)} to ${yearOf(to)}. ${threads.length} people.`);
</script>

{#snippet plot()}
  <div class="lexis" bind:clientWidth={w} bind:clientHeight={h}>
    <canvas bind:this={canvas} role="img" aria-label={summary} style:cursor={over ? 'pointer' : 'default'} onpointermove={find} onpointerdown={find} onpointerleave={() => (over = null)}></canvas>
    {#if over}
      <div class="tooltip-box tip" style:left="{at.x > w / 2 ? 'auto' : `${at.x + 16}px`}" style:right="{at.x > w / 2 ? `${w - at.x + 16}px` : 'auto'}" style:top="{Math.max(0, Math.min(h - 60 - Math.min(8, over.stays.length) * 20, at.y - 30))}px">
        <b><Flag code={over.person.nationality[0]} w={18} /> {over.person.name}</b>
        {#each over.stays.slice(0, 8) as s (s.start)}
          <div><span>{s.up.name}, {yearOf(s.start)}</span><span>aged {Math.floor(s.age!)} · {fmtDays((s.end - s.start) / DAY)}</span></div>
        {/each}
      </div>
    {/if}
    {#if missing && t === null}<p class="missing">{missing} {missing === 1 ? 'person has' : 'people have'} no published birth date and {missing === 1 ? 'is' : 'are'} not drawn.</p>{/if}
  </div>
{/snippet}

{#if stage}
  {@render plot()}
{:else}
  <Swipe min={Math.min(1000, ((to - from) / YEAR) * 15 + 26)} bind:swiping>
    {#snippet children(wide)}<div class="frame" style:width="{wide}px" style:height="{height}px">{@render plot()}</div>{/snippet}
    {#snippet over()}{#each ages as a (a)}<span class="held" style:top="{Y(a)}px">{a}</span>{/each}{/snippet}
  </Swipe>
{/if}

<style>
  .frame {
    position: relative;
  }
  .lexis {
    position: absolute;
    inset: 0;
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    touch-action: pan-x pan-y;
  }
  .tip {
    position: absolute;
    z-index: 3;
    white-space: nowrap;
  }
  .tip b {
    display: block;
    margin-bottom: 2px;
  }
  .tip div {
    display: flex;
    justify-content: space-between;
    gap: 18px;
    font-size: 0.8rem;
  }
  .missing {
    position: absolute;
    left: 40px;
    top: 8px;
    margin: 0;
    font-size: 0.78rem;
    color: var(--ink-3);
    pointer-events: none;
  }
</style>
