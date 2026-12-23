<script lang="ts">
  /**
   * Exact headcounts through time, one colour per category, and the slider that sets the date.
   * Two sexes are drawn either side of an axis on one shared scale; any other lens is stacked.
   */
  import { DAY } from '$lib/data/load';
  import type { Lens } from '$lib/data/lens';
  import { YEAR, yearOf } from '$lib/data/time';
  import type { Stay } from '$lib/data/types';
  import { fmtDate } from '$lib/format';
  import { GOLD, prepare } from './canvas';
  import { headcounts, stepPaths } from './steps';

  interface Props {
    lens: Lens;
    /** Whose headcount to draw. */
    stays: Stay[];
    t: number;
    from: number;
    to: number;
    /** Instants marked with a diamond on the axis. */
    marks?: number[];
    height?: number;
    highlight?: string | null;
    onseek: (t: number) => void;
    /** Space bar. */
    onplay?: () => void;
  }
  let { lens, stays, t, from, to, marks = [], height = 150, highlight = null, onseek, onplay }: Props = $props();

  const TOP = 6;
  const mirror = $derived(lens.id === 'sex');
  const steps = $derived(headcounts(stays, lens));
  const unit = $derived((height - TOP - 4) / (mirror ? Math.max(1, steps.peak[0] + (steps.peak[1] ?? 0)) : steps.most));
  const axis = $derived(mirror ? TOP + steps.peak[0] * unit : height);

  let canvas: HTMLCanvasElement;
  let w = $state(600);
  const x = $derived((v: number) => ((v - from) / (to - from)) * w);
  $effect(() => {
    const ctx = prepare(canvas, w, height);
    if (!ctx) return;
    const paths = stepPaths(steps, lens.cats.length, x, w, to, axis, unit, mirror);
    lens.cats.forEach((c, k) => {
      ctx.globalAlpha = highlight && highlight !== c.key ? 0.22 : 1;
      ctx.fillStyle = c.color;
      ctx.fill(paths[k]);
    });
    ctx.globalAlpha = 1;
  });

  const ticks = $derived.by(() => {
    const span = (to - from) / YEAR;
    const step = [1, 2, 5, 10].find((s) => (w / span) * s > 46) ?? 20;
    const out: number[] = [];
    for (let y = Math.ceil((yearOf(from) + (from > Date.UTC(yearOf(from), 0, 1) ? 1 : 0)) / step) * step; Date.UTC(y, 0, 1) < to; y += step) out.push(y);
    return out;
  });

  let box: HTMLElement;
  let dragging = $state(false);
  function scrub(e: PointerEvent) {
    const r = box.getBoundingClientRect();
    onseek(Math.max(from, Math.min(to, from + ((e.clientX - r.left) / r.width) * (to - from))));
  }
  function onkey(e: KeyboardEvent) {
    const days = { ArrowRight: 30, ArrowLeft: -30, PageUp: 365, PageDown: -365 }[e.key];
    if (days) onseek(t + days * DAY);
    else if (e.key === 'Home') onseek(from);
    else if (e.key === 'End') onseek(to);
    else if (e.key === ' ' && onplay) onplay();
    else return;
    e.preventDefault();
  }
  const now = $derived.by(() => {
    let i = steps.at.length - 1;
    while (i >= 0 && steps.at[i] > t) i--;
    return i < 0 ? '' : lens.cats.map((c, k) => (steps.n[i][k] ? `${c.label} ${steps.n[i][k]}` : '')).filter(Boolean).join(', ');
  });
</script>

<div
  class="deck"
  class:dragging
  bind:this={box}
  bind:clientWidth={w}
  role="slider"
  tabindex="0"
  aria-label="Date"
  aria-valuemin={yearOf(from)}
  aria-valuemax={yearOf(to)}
  aria-valuenow={yearOf(t)}
  aria-valuetext="{fmtDate(new Date(t))}. In orbit: {now || 'nobody'}"
  onpointerdown={(e) => {
    dragging = true;
    box.setPointerCapture(e.pointerId);
    scrub(e);
  }}
  onpointermove={(e) => dragging && scrub(e)}
  onpointerup={() => (dragging = false)}
  onpointercancel={() => (dragging = false)}
  onkeydown={onkey}
>
  <canvas bind:this={canvas} style:height="{height}px"></canvas>
  <svg width={w} height={height + 20} aria-hidden="true">
    <line x1="0" x2={w} y1={axis} y2={axis} class="axis" class:mirror />
    {#each ticks as y (y)}
      {@const tx = x(Date.UTC(y, 0, 1))}
      <text x={tx} y={height + 15} text-anchor={tx < 14 ? 'start' : tx > w - 14 ? 'end' : 'middle'}>{y}</text>
    {/each}
    {#each marks as m, i (i)}
      {@const mx = x(m)}
      {#if mx >= 0 && mx <= w}<path d="M{mx} {axis - 4.5}l4.5 4.5-4.5 4.5-4.5-4.5z" fill={GOLD} stroke="#0a0d18" stroke-width="1.5" />{/if}
    {/each}
    <line x1={x(t)} x2={x(t)} y1="0" y2={height} class="head" />
    <circle cx={x(t)} cy={axis} r="5.5" fill="#fff" stroke="#0a0d18" stroke-width="2" />
  </svg>
  {#if mirror}
    <span class="side" style:top="2px">{lens.cats[0].label}</span>
    <span class="side" style:bottom="20px">{lens.cats[1]?.label}</span>
  {/if}
</div>

<style>
  .deck {
    position: relative;
    cursor: ew-resize;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
    border-radius: 4px;
    overflow: hidden;
  }
  .deck:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 2px;
  }
  canvas {
    position: absolute;
    inset: 0 0 auto;
    width: 100%;
  }
  svg {
    position: relative;
    display: block;
  }
  text {
    fill: var(--ink-2);
    font-family: var(--font-mono);
    font-size: 11px;
  }
  .axis {
    stroke: var(--line-strong);
  }
  .axis.mirror {
    stroke: #0a0d18;
    stroke-width: 2;
  }
  .head {
    stroke: #fff;
    stroke-width: 1.5;
  }
  .side {
    position: absolute;
    left: 4px;
    font-size: 0.72rem;
    color: var(--ink);
    text-shadow: 0 0 4px #000, 0 0 4px #000;
    pointer-events: none;
  }
</style>
