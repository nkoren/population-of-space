<script lang="ts">
  // Renders an Aggregate as a stacked area, multi-line or 100%-share chart and morphs smoothly
  // whenever the aggregate changes, including across breakdowns and resolutions, by resampling
  // the outgoing frame onto the incoming time axis before tweening. On narrow screens it keeps a
  // readable width and swipes sideways under a fixed value axis.
  import { scaleUtc, scaleLinear } from 'd3-scale';
  import { area, line, curveLinear, curveStepAfter } from 'd3-shape';
  import { bisector } from 'd3-array';
  import { Tween } from 'svelte/motion';
  import { cubicOut } from 'svelte/easing';
  import type { Aggregate, Resolution, Series } from '$lib/data/engine';
  import type { Moment } from '$lib/data/story';
  import { still } from '$lib/data/time';
  import { fmtValue, fmtCompact, fmtYear, fmtMonth, fmtDateTime } from '$lib/format';
  import Swipe from '$lib/viz/Swipe.svelte';
  import { utcFormat } from 'd3-time-format';

  export type ChartMode = 'stacked' | 'line' | 'share';

  interface Props {
    agg: Aggregate;
    mode?: ChartMode;
    height?: number;
    unit?: string;
    /** draw the low/high headcount band around each line (line mode, binned resolutions) */
    bands?: boolean;
    /** Series to bring forward. */
    highlight?: string | null;
    /** Events marked with a diamond on the time axis. */
    marks?: { t: number; moment: Moment }[];
    /** Narrowest the plot may get before it swipes sideways instead. */
    min?: number;
    /** Called when the user pans the years by dragging, or zooms with a pinch or ctrl + wheel. */
    onrange?: (from: number, to: number) => void;
    /** Inclusive [min, max] years the range may cover; pans keep their span within these. */
    yearBounds?: [number, number];
  }
  let { agg, mode = 'stacked', height = 420, unit = '', bands = true, highlight = null, marks = [], min = 0, onrange, yearBounds }: Props = $props();

  interface Frame {
    x: number[];
    xEnd: number[];
    res: Resolution;
    series: Series[];
  }
  const toFrame = (a: Aggregate): Frame => ({ x: a.x, xEnd: a.xEnd, res: a.resolution, series: a.series });

  /** Step-after lookup of an old series onto a new time axis. Bins outside the old axis's
   *  span (revealed by a pan or zoom-out) take their value from `fill`, so newly-visible data
   *  is simply there rather than rising up from zero. */
  function resample(oldX: number[], oldXEnd: number[], vals: number[], newX: number[], fill: number[]): number[] {
    const bis = bisector<number, number>((d) => d).right;
    const end = oldXEnd[oldXEnd.length - 1] ?? -Infinity;
    return newX.map((t, j) => {
      const i = bis(oldX, t) - 1;
      if (i < 0 || t >= end) return fill[j];
      return vals[Math.min(i, vals.length - 1)];
    });
  }
  function interpolateFrame(a: Frame, b: Frame) {
    const sameAxis = a.x.length === b.x.length && a.x[0] === b.x[0] && a.x[a.x.length - 1] === b.x[b.x.length - 1];
    const aByKey = new Map(a.series.map((s) => [s.key, s]));
    const bKeys = new Set(b.series.map((s) => s.key));
    const zeros = new Array(b.x.length).fill(0);
    type Band = { min: number[]; max: number[] };
    interface Merged {
      meta: Series;
      from: number[];
      to: number[];
      band: { min: { from: number[]; to: number[] }; max: { from: number[]; to: number[] } } | null;
    }
    const merged: Merged[] = [];
    const onto = (vals: number[], target: number[]) => (sameAxis ? vals : resample(a.x, a.xEnd, vals, b.x, target));
    // A band tweens from the outgoing band (resampled), or grows out of the line when there was none.
    const bandOf = (prev: Series | undefined, target: Band | undefined, fromVals: number[]) =>
      target
        ? {
            min: { from: prev?.band ? onto(prev.band.min, target.min) : fromVals, to: target.min },
            max: { from: prev?.band ? onto(prev.band.max, target.max) : fromVals, to: target.max },
          }
        : null;
    for (const s of b.series) {
      const prev = aByKey.get(s.key);
      const from = prev ? onto(prev.values, s.values) : zeros;
      merged.push({ meta: s, from, to: s.values, band: bandOf(prev, s.band, from) });
    }
    for (const s of a.series) {
      if (bKeys.has(s.key)) continue;
      merged.push({ meta: { ...s, values: zeros, band: undefined }, from: onto(s.values, zeros), to: zeros, band: null });
    }
    const lerp = (from: number[], to: number[], t: number) => from.map((v, i) => v + (to[i] - v) * t);
    return (t: number): Frame => ({
      x: b.x,
      xEnd: b.xEnd,
      res: b.res,
      series: merged.map((m) => ({
        ...m.meta,
        values: lerp(m.from, m.to, t),
        band: m.band ? { min: lerp(m.band.min.from, m.band.min.to, t), max: lerp(m.band.max.from, m.band.max.to, t) } : undefined,
      })),
    });
  }

  function yMaxOf(f: Frame, m: ChartMode): number {
    if (m === 'share') return 1;
    let max = 0;
    for (let i = 0; i < f.x.length; i++) {
      if (m === 'stacked') max = Math.max(max, f.series.reduce((a, s) => a + s.values[i], 0));
      else for (const s of f.series) max = Math.max(max, s.values[i], m === 'line' && s.band ? s.band.max[i] : 0);
    }
    return max > 0 ? scaleLinear().domain([0, max]).nice(5).domain()[1] : 1;
  }
  const tween = new Tween<Frame>(toFrame(agg), { duration: still ? 0 : 700, easing: cubicOut, interpolate: interpolateFrame });
  const yTween = new Tween(yMaxOf(toFrame(agg), mode), { duration: still ? 0 : 700, easing: cubicOut });
  $effect(() => {
    const f = toFrame(agg);
    tween.target = f;
    yTween.target = yMaxOf(f, mode);
  });

  // ------------------------------------------------------------ layout
  let width = $state(800);
  let swiping = $state(false);
  const margin = $derived({ top: 12, right: swiping ? 12 : 2, bottom: 32, left: swiping ? 12 : 44 });
  const innerW = $derived(Math.max(10, width - margin.left - margin.right));
  const innerH = $derived(height - margin.top - margin.bottom);

  const frame = $derived(tween.current);
  const step = $derived(frame.res === 'exact');
  // Draw bins at their midpoints, events at their instant. The first and last bins are
  // pinned to the ends of the range instead, so the selected years are the chart's exact
  // left and right bounds and the curve neither plateaus nor stops short of the edge.
  const px = $derived.by(() => {
    if (step) return frame.x;
    const n = frame.x.length;
    return frame.x.map((x, i) => (n > 1 && i === 0 ? x : n > 1 && i === n - 1 ? frame.xEnd[i] : (x + frame.xEnd[i]) / 2));
  });
  const xScale = $derived(
    scaleUtc()
      .domain([frame.x[0] ?? 0, frame.xEnd[frame.xEnd.length - 1] ?? 1])
      .range([0, innerW]),
  );
  const yScale = $derived(scaleLinear().domain([0, yTween.current]).range([innerH, 0]));

  // Series worth drawing (exiting ones fade to nothing then vanish).
  const live = $derived(frame.series.filter((s) => s.values.some((v) => v > 1e-6)));
  const totals = $derived(frame.x.map((_, i) => frame.series.reduce((a, s) => a + s.values[i], 0)));
  const norm = $derived((i: number, v: number) => (mode === 'share' ? (totals[i] > 0 ? v / totals[i] : 0) : v));

  interface Layer {
    s: Series;
    y0: number[];
    y1: number[];
  }
  const layers = $derived.by((): Layer[] => {
    const n = frame.x.length;
    const base = new Array<number>(n).fill(0);
    return live.map((s) => {
      const y0 = base.slice();
      const y1 = s.values.map((v, i) => {
        const val = norm(i, v);
        const top = mode === 'line' ? val : base[i] + val;
        if (mode !== 'line') base[i] = top;
        return top;
      });
      return { s, y0: mode === 'line' ? y1 : y0, y1 };
    });
  });

  const idx = $derived(frame.x.map((_, i) => i));

  const EPS = 1e-9;
  /** Drawing grid for the binned (non-step) resolutions: every bin midpoint plus every bin
   *  boundary, shared by all series so the stacked layers meet exactly. Between midpoints a
   *  series is interpolated linearly, except that a series which is zero on either side of
   *  a boundary is pinned to zero at that boundary, so a bump stays inside the bins that
   *  actually contain it (e.g. no women in space in 1962 just because there were in 1963).
   *  Series are stacked and share-normalised on this grid, so the layers are consistent by
   *  construction. */
  interface GridLayer {
    s: Series;
    y0: number[];
    y1: number[];
  }
  const grid = $derived.by((): { t: number[]; layers: GridLayer[] } => {
    const n = frame.x.length;
    const t: number[] = [];
    const vals: number[][] = live.map(() => []);
    for (let i = 0; i < n; i++) {
      if (i > 0) {
        const b = frame.x[i];
        const k = (b - px[i - 1]) / (px[i] - px[i - 1]);
        t.push(b);
        live.forEach((s, j) => {
          const a = s.values[i - 1];
          const c = s.values[i];
          vals[j].push(a <= EPS || c <= EPS ? 0 : a + (c - a) * k);
        });
      }
      t.push(px[i]);
      live.forEach((s, j) => vals[j].push(s.values[i]));
    }
    const m = t.length;
    const tot = new Array<number>(m).fill(0);
    for (const v of vals) for (let g = 0; g < m; g++) tot[g] += v[g];
    const base = new Array<number>(m).fill(0);
    const layers = live.map((s, j) => {
      const y0 = base.slice();
      const y1 = vals[j].map((v, g) => {
        const val = mode === 'share' ? (tot[g] > 0 ? v / tot[g] : 0) : v;
        const top = mode === 'line' ? val : base[g] + val;
        if (mode !== 'line') base[g] = top;
        return top;
      });
      return { s, y0: mode === 'line' ? y1 : y0, y1 };
    });
    return { t, layers };
  });
  const gridIdx = $derived(grid.t.map((_, g) => g));

  function areaPath(l: Layer, gl: GridLayer | undefined) {
    if (step || !gl) {
      return (
        area<number>()
          .x((i) => xScale(px[i]))
          .y0((i) => yScale(l.y0[i]))
          .y1((i) => yScale(l.y1[i]))
          .curve(curveStepAfter)(idx) ?? ''
      );
    }
    return (
      area<number>()
        .x((g) => xScale(grid.t[g]))
        .y0((g) => yScale(gl.y0[g]))
        .y1((g) => yScale(gl.y1[g]))
        .curve(curveLinear)(gridIdx) ?? ''
    );
  }
  /** Hairline along a layer's top edge, only where the layer is non-zero. In event mode this
   *  keeps very short flights (minutes-long suborbital hops) visible as 1px ticks even when
   *  their filled area is far narrower than a pixel. */
  function edgePath(l: Layer) {
    // Built by hand rather than with a step curve: a step's vertical connectors would run the
    // full height of the stack, painting this layer's colour over the layers beneath it. Here
    // each non-zero interval gets its top edge plus verticals spanning only its own thickness.
    const v = l.s.values;
    const n = idx.length;
    let d = '';
    for (let i = 0; i < n; i++) {
      if (v[i] <= 1e-6) continue;
      const x0 = xScale(px[i]);
      const x1 = i + 1 < n ? xScale(px[i + 1]) : innerW;
      const top = yScale(l.y1[i]);
      const bot = yScale(l.y0[i]);
      d += `M${x0},${bot}V${top}H${x1}V${bot}`;
    }
    return d;
  }
  /** A line is only drawn where the series has data: bins with nothing in them are gaps,
   *  not a flat line along zero. */
  function linePath(l: Layer, gl: GridLayer | undefined) {
    if (step || !gl) {
      // Built by hand: each run of non-zero events is one step subpath that rises from the
      // axis at its first event and drops back to it at its end. Runs of zero draw nothing.
      // The window clips stays in progress at its edges, so the series reads as zero at its
      // very first and last instants; those are not real rises or drops, so no vertical there.
      const v = l.y1;
      const n = idx.length;
      const zero = yScale(0);
      const atEdge = (x: number) => x <= 0.5 || x >= innerW - 0.5;
      let d = '';
      let open = false;
      for (let i = 0; i < n; i++) {
        const x0 = xScale(px[i]);
        const x1 = i + 1 < n ? xScale(px[i + 1]) : innerW;
        if (v[i] <= EPS) {
          if (open && !atEdge(x0)) d += `V${zero}`;
          open = false;
          continue;
        }
        const y = yScale(v[i]);
        if (!open) d += atEdge(x0) ? `M${x0},${y}` : `M${x0},${zero}V${y}`;
        else d += `V${y}`;
        d += `H${x1}`;
        open = true;
      }
      return d;
    }
    // A zero next to a non-zero point is kept: it is the bin boundary a bump rises from or
    // falls to. A zero flanked by zeros is a gap.
    const y = gl.y1;
    return (
      line<number>()
        .defined((g) => y[g] > EPS || (g > 0 && y[g - 1] > EPS) || (g + 1 < y.length && y[g + 1] > EPS))
        .x((g) => xScale(grid.t[g]))
        .y((g) => yScale(gl.y1[g]))
        .curve(curveLinear)(gridIdx) ?? ''
    );
  }

  // Low/high headcount envelope around each line (population metric at binned resolutions),
  // drawn in the line's own colour and with the same gaps as the line.
  const showBands = $derived(bands && mode === 'line' && !step);
  function bandPath(l: Layer) {
    const b = l.s.band;
    if (!b || !showBands) return '';
    return (
      area<number>()
        .defined((i) => l.y1[i] > EPS)
        .x((i) => xScale(px[i]))
        .y0((i) => yScale(b.min[i]))
        .y1((i) => yScale(b.max[i]))
        .curve(curveLinear)(idx) ?? ''
    );
  }

  const yTicks = $derived(yScale.ticks(5));
  const xTicks = $derived.by(() => {
    const end = xScale.domain()[1].getTime();
    return xScale.ticks(Math.max(2, Math.floor(innerW / 62))).filter((t) => t.getTime() < end);
  });
  // Tick labels: the year at January, the month name at other month starts, day-of-month within a month.
  const fmtMon = utcFormat('%b');
  const fmtDay = utcFormat('%-d %b');
  const fmtXTick = (t: Date) => (t.getUTCMonth() === 0 && t.getUTCDate() === 1 ? fmtYear(t) : t.getUTCDate() === 1 ? fmtMon(t) : fmtDay(t));
  const fmtY = $derived((v: number) => (mode === 'share' ? `${Math.round(v * 100)}%` : fmtCompact(v)));

  // ------------------------------------------------------------ hover
  let hoverI = $state<number | null>(null);
  const bisX = bisector<number, number>((d) => d).center;
  function onMove(e: PointerEvent) {
    const rect = (e.currentTarget as SVGElement).getBoundingClientRect();
    const x = e.clientX - rect.left - margin.left;
    if (x < 0 || x > innerW || frame.x.length === 0) {
      hoverI = null;
      return;
    }
    const t = xScale.invert(x).getTime();
    hoverI = step ? Math.max(0, bisector<number, number>((d) => d).right(frame.x, t) - 1) : bisX(px, t);
  }
  function onKey(e: KeyboardEvent) {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const n = frame.x.length;
    if (!d || !n) return;
    e.preventDefault();
    hoverI = Math.max(0, Math.min(n - 1, (hoverI ?? (d > 0 ? -1 : n)) + d));
  }

  // ------------------------------------------------------------ range gestures
  // Drag pans; ctrl + wheel (which is also what a trackpad pinch sends) and a two-finger pinch
  // zoom. A plain wheel scrolls the page. All of them read the range from the target aggregate (not the tweened frame) so quick successive inputs
  // accumulate instead of recomputing against a mid-animation axis.
  const curRange = () => {
    if (agg.x.length === 0) return null;
    const from = new Date(agg.x[0]).getUTCFullYear();
    const to = new Date(agg.xEnd[agg.xEnd.length - 1] - 1).getUTCFullYear();
    return { from, to, span: to - from + 1 };
  };
  /** Clamp to yearBounds. keepSpan slides the whole window back inside (for pans); otherwise
   *  the two ends are clamped independently (for zooms). Returns null if the range collapses. */
  function emitRange(nf: number, nt: number, keepSpan: boolean) {
    if (!onrange) return;
    nf = Math.round(nf);
    nt = Math.round(nt);
    const [lo, hi] = yearBounds ?? [-Infinity, Infinity];
    if (keepSpan) {
      const s = nt - nf;
      if (nf < lo) (nf = lo), (nt = lo + s);
      if (nt > hi) (nt = hi), (nf = hi - s);
    }
    nf = Math.max(lo, nf);
    nt = Math.min(hi, nt);
    if (nf > nt) return;
    onrange(nf, nt);
  }
  /** Pointer x as a fraction of the plot width, clamped to [0, 1]. */
  const fracOf = (el: Element, clientX: number) => {
    const rect = el.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - rect.left - margin.left) / innerW));
  };

  // Svelte registers wheel handlers as passive, so attach one by hand to be able to
  // preventDefault and keep the page from scrolling.
  let svgEl = $state<SVGSVGElement | null>(null);
  $effect(() => {
    const el = svgEl;
    if (!el || !onrange) return;
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY === 0 || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const r = curRange();
      if (!r) return;
      // The pointer's position decides which end moves: far right shrinks from the start,
      // far left from the end, the middle both equally.
      const f = fracOf(el, e.clientX);
      const d = Math.max(1, Math.round(r.span * 0.15));
      const dFrom = Math.round(d * f);
      const dTo = d - dFrom;
      const dir = e.deltaY < 0 ? 1 : -1; // wheel up = zoom in
      emitRange(r.from + dir * dFrom, r.to - dir * dTo, false);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  // Drag (mouse or one finger) pans; two fingers pinch-zoom around their midpoint and pan
  // with it. The svg has touch-action: pan-y so vertical swipes still scroll the page.
  type Gesture = { from: number; to: number; span: number; f0: number; d0: number };
  const pointers = new Map<number, number>(); // pointerId -> clientX
  let gesture: Gesture | null = null;
  let dragging = $state(false);
  const pinchState = (el: Element) => {
    const xs = [...pointers.values()];
    const c = xs.reduce((a, b) => a + b, 0) / xs.length;
    const d = xs.length > 1 ? Math.abs(xs[0] - xs[1]) : 0;
    return { f: fracOf(el, c), d };
  };
  function startGesture(el: Element) {
    const r = curRange();
    if (!r) return;
    const { f, d } = pinchState(el);
    gesture = { ...r, f0: f, d0: d };
  }
  function onPointerDown(e: PointerEvent) {
    onMove(e);
    if (!onrange || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const el = e.currentTarget as SVGSVGElement;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events have no capturable pointer */
    }
    pointers.set(e.pointerId, e.clientX);
    if (pointers.size <= 2) startGesture(el);
    dragging = true;
    if (e.pointerType === 'mouse') e.preventDefault(); // no text selection while dragging
  }
  function onPointerMove(e: PointerEvent) {
    onMove(e);
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, e.clientX);
    const el = e.currentTarget as SVGSVGElement;
    const g = gesture;
    const { f, d } = pinchState(el);
    if (pointers.size >= 2 && g.d0 > 0) {
      // Pinch: keep the year that was under the fingers' midpoint under it, at the new span.
      const span = Math.max(1, Math.round((g.span * g.d0) / Math.max(1, d)));
      const yearAtCenter = g.from + g.f0 * g.span;
      const nf = yearAtCenter - f * span;
      emitRange(nf, nf + span - 1, true);
    } else {
      // Pan: the content follows the pointer, so dragging right moves the window earlier.
      const shift = -(f - g.f0) * g.span;
      emitRange(g.from + shift, g.to + shift, true);
    }
  }
  function onPointerUp(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    const el = e.currentTarget as SVGSVGElement;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    // A finger lifting mid-pinch restarts the gesture from the remaining pointer(s).
    if (pointers.size > 0) startGesture(el);
    else {
      gesture = null;
      dragging = false;
    }
  }

  const labelFor = $derived((i: number) => {
    const t = frame.x[i];
    if (frame.res === 'year') return fmtYear(new Date(t));
    if (frame.res === 'month') return fmtMonth(new Date(t));
    return fmtDateTime(new Date(t));
  });
  const tooltipRows = $derived.by(() => {
    if (hoverI === null) return [];
    const i = hoverI;
    return live
      .map((s) => ({ s, v: s.values[i], share: totals[i] > 0 ? s.values[i] / totals[i] : 0 }))
      .filter((r) => r.v > 1e-6)
      .sort((a, b) => b.v - a.v);
  });
  const tooltipLeft = $derived(hoverI === null ? 0 : xScale(px[hoverI]) + margin.left);
  const flip = $derived(tooltipLeft > width * 0.6);

  // ------------------------------------------------------------ moments
  const placed = $derived(marks.map((m) => ({ ...m, x: xScale(m.t) + margin.left })).filter((m) => m.x >= margin.left && m.x <= width - margin.right));
  let on = $state<string | null>(null);
  const shown = $derived(placed.find((m) => m.moment.flight === on));
  let marksEl = $state<HTMLElement>();
  /** One tab stop for all of them; the arrow keys go from one to the next. */
  function onMarkKey(e: KeyboardEvent, i: number) {
    if (e.key === 'Escape') return void (on = null);
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    (marksEl?.children[i + d] as HTMLElement | undefined)?.focus();
  }
  const summary = $derived(`${agg.metric.label} by ${agg.resolution === 'exact' ? 'launch and landing' : agg.resolution}, ${agg.series.map((q) => q.label).join(', ')}.`);
</script>

{#if frame.x.length === 0 || live.length === 0}
  <div class="empty" style:height="{height}px">No data for this selection.</div>
{:else}
  <Swipe {min} bind:swiping>
    {#snippet children(wide)}
      <div class="chart" style:width="{wide}px" bind:clientWidth={width}>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <svg
          bind:this={svgEl}
          {width}
          {height}
          class:pannable={!!onrange}
          class:dragging
          tabindex="0"
          onpointerdown={onPointerDown}
          onpointermove={onPointerMove}
          onpointerup={onPointerUp}
          onpointercancel={onPointerUp}
          onpointerleave={() => (hoverI = null)}
          onkeydown={onKey}
          onblur={() => (hoverI = null)}
          role="application"
          aria-label="{summary} Use the left and right arrow keys to read each point."
        >
          <g transform="translate({margin.left},{margin.top})">
            {#each yTicks as t (t)}
              <line class="grid" x1="0" x2={innerW} y1={yScale(t)} y2={yScale(t)} />
              {#if !swiping}<text x="-9" y={yScale(t)} dy="0.32em" text-anchor="end">{fmtY(t)}</text>{/if}
            {/each}
            {#each xTicks as t (+t)}
              <text x={xScale(t)} y={innerH + 24} text-anchor="middle">{fmtXTick(t)}</text>
            {/each}
            <line class="axis" x1="0" x2={innerW} y1={innerH} y2={innerH} />

            <!-- bands sit under every line so no envelope covers another series' stroke -->
            {#if showBands}
              {#each layers as l (l.s.key)}
                {#if l.s.band}
                  <path class="band" d={bandPath(l)} fill={l.s.color} opacity={highlight !== null && highlight !== l.s.key ? 0.05 : 0.2} />
                {/if}
              {/each}
            {/if}

            {#each layers as l, li (l.s.key)}
              {@const dim = highlight !== null && highlight !== l.s.key}
              {@const gl = grid.layers[li]}
              {#if mode === 'line'}
                <path class="line" d={linePath(l, gl)} stroke={l.s.color} opacity={dim ? 0.2 : 1} />
              {:else}
                <path class="area" d={areaPath(l, gl)} fill={l.s.color} opacity={dim ? 0.22 : 0.94} />
                {#if step}
                  <path class="edge" d={edgePath(l)} stroke={l.s.color} opacity={dim ? 0.22 : 1} />
                {/if}
              {/if}
            {/each}

            {#if hoverI !== null && px[hoverI] !== undefined}
              <line class="rule" x1={xScale(px[hoverI])} x2={xScale(px[hoverI])} y1="0" y2={innerH} />
              {#each layers as l (l.s.key)}
                {#if l.s.values[hoverI] > 1e-6}
                  <circle cx={xScale(px[hoverI])} cy={yScale(l.y1[hoverI])} r="3.5" fill={l.s.color} class="dot" />
                {/if}
              {/each}
            {/if}
          </g>
        </svg>

        {#if placed.length}
          <div class="marks" bind:this={marksEl} style:top="{margin.top + innerH}px" role="group" aria-label="Moments">
            {#each placed as m, i (m.moment.flight)}
              <button
                style:left="{m.x}px"
                class:on={on === m.moment.flight}
                tabindex={(on ?? placed[0].moment.flight) === m.moment.flight ? 0 : -1}
                aria-label="{m.moment.title}. {m.moment.sub}"
                onpointerenter={() => (on = m.moment.flight)}
                onpointerleave={(e) => e.pointerType === 'mouse' && (on = null)}
                onfocus={() => (on = m.moment.flight)}
                onblur={() => (on = null)}
                onkeydown={(e) => onMarkKey(e, i)}
              ></button>
            {/each}
          </div>
        {/if}

        {#if shown}
          <div class="tooltip-box moment" style:left="{Math.max(130, Math.min(width - 130, shown.x))}px" style:bottom="{height - margin.top - innerH + 14}px">
            {#if shown.moment.image}<img src={shown.moment.image} alt="" style:object-position={shown.moment.focus ?? '50% 22%'} />{/if}
            <b>{shown.moment.title}</b>
            <span>{shown.moment.sub}</span>
            {#if shown.moment.credit}<small>{shown.moment.credit}</small>{/if}
          </div>
        {:else if hoverI !== null && tooltipRows.length && !dragging}
          <div class="tooltip-box tip" style:left="{tooltipLeft}px" style:top="{margin.top}px" class:flip>
            <b>{labelFor(hoverI)}</b>
            {#each tooltipRows.slice(0, 12) as r (r.s.key)}
              <div class="row">
                <i style:background={r.s.color}></i>
                <span>{r.s.label}</span>
                <b>{fmtValue(r.v)}</b>
                {#if live.length > 1 && mode !== 'line'}<em>{Math.round(r.share * 100)}%</em>{/if}
                {#if showBands && r.s.band}<em>{fmtValue(r.s.band.min[hoverI])}–{fmtValue(r.s.band.max[hoverI])}</em>{/if}
              </div>
            {/each}
            {#if live.length > 1}<div class="row total"><i></i><span>Total</span><b>{fmtValue(totals[hoverI])}</b>{#if mode !== 'line' || showBands}<em></em>{/if}</div>{/if}
            {#if unit}<div class="unit">{unit}</div>{/if}
          </div>
        {/if}
      </div>
    {/snippet}
    {#snippet over()}{#each yTicks as t (t)}<span class="held" style:top="{margin.top + yScale(t)}px">{fmtY(t)}</span>{/each}{/snippet}
  </Swipe>
{/if}

<style>
  .chart {
    position: relative;
  }
  svg {
    display: block;
    overflow: visible;
    touch-action: pan-x pan-y;
  }
  svg:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 4px;
    border-radius: 4px;
  }
  svg.pannable {
    cursor: grab;
    touch-action: pan-y; /* vertical swipes scroll the page; horizontal ones and pinches pan and zoom */
    user-select: none;
    -webkit-user-select: none;
  }
  svg.dragging {
    cursor: grabbing;
  }
  .grid {
    stroke: var(--chart-grid);
    stroke-width: 1;
  }
  .axis {
    stroke: var(--line-strong);
  }
  text {
    fill: var(--ink-2);
    font-family: var(--font-mono);
    font-size: 11px;
  }
  .area,
  .band,
  .line {
    transition: opacity 0.2s;
  }
  .edge {
    fill: none;
    stroke-width: 1;
    shape-rendering: crispEdges;
    pointer-events: none;
  }
  .band {
    pointer-events: none;
  }
  .line {
    fill: none;
    stroke-width: 2.2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .rule {
    stroke: var(--ink-2);
    stroke-width: 1;
    pointer-events: none;
  }
  .dot {
    stroke: #0a0d18;
    stroke-width: 1.5;
    pointer-events: none;
  }
  .empty {
    display: grid;
    place-items: center;
    color: var(--ink-2);
  }
  .marks {
    position: absolute;
    left: 0;
  }
  .marks button {
    position: absolute;
    width: 20px;
    height: 24px;
    margin: -12px 0 0 -10px;
    padding: 0;
    border: 0;
    background: none;
  }
  .marks button::before {
    content: '';
    position: absolute;
    left: 6px;
    top: 8px;
    width: 8px;
    height: 8px;
    transform: rotate(45deg);
    background: var(--gold);
    box-shadow: 0 0 0 1.5px #0a0d18;
    transition: scale 0.15s;
  }
  .marks button.on::before {
    scale: 1.5;
  }
  .marks button:focus-visible {
    outline: none;
  }
  .marks button:focus-visible::before {
    box-shadow: 0 0 0 2px #0a0d18, 0 0 0 4px #fff;
  }
  .tip,
  .moment {
    position: absolute;
    z-index: 3;
  }
  .tip {
    min-width: 190px;
    transform: translateX(12px);
  }
  .tip.flip {
    transform: translateX(calc(-100% - 12px));
  }
  .row {
    display: grid;
    grid-template-columns: 9px 1fr auto auto;
    gap: 8px;
    align-items: center;
    white-space: nowrap;
  }
  .row i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }
  .row b {
    font-variant-numeric: tabular-nums;
  }
  .row em {
    min-width: 2.4em;
    font-style: normal;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .row.total {
    margin-top: 4px;
    padding-top: 4px;
    border-top: 1px solid var(--line);
  }
  .unit {
    font-size: 0.76rem;
    color: var(--ink-3);
  }
  .moment {
    width: 240px;
    transform: translateX(-50%);
  }
  .moment img {
    display: block;
    width: calc(100% + 26px);
    height: 120px;
    margin: -9px -13px 9px;
    border-radius: 9px 9px 0 0;
    object-fit: cover;
  }
  .moment b,
  .moment span,
  .moment small {
    display: block;
    line-height: 1.4;
  }
  .moment small {
    margin-top: 5px;
    font-size: 0.7rem;
    color: var(--ink-3);
  }
</style>
