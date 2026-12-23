<script lang="ts">
  /**
   * The years on show, shared by every view of the explorer: headcount through time under a window
   * to drag, to stretch by either end, or to nudge with the arrow keys. Dragging outside the window,
   * or anywhere while it covers everything, draws a new one.
   */
  import type { Snippet } from 'svelte';
  import type { Lens } from '$lib/data/lens';
  import type { Stay } from '$lib/data/types';
  import { prepare } from './canvas';
  import { headcounts, stepPaths } from './steps';

  interface Props {
    lens: Lens;
    stays: Stay[];
    /** First and last year chosen, both included. */
    from: number;
    to: number;
    min: number;
    max: number;
    presets?: { name: string; from: number; to: number }[];
    highlight?: string | null;
    /** Draw the years. Without them only the presets and the two inputs are left. */
    strip?: boolean;
    onchange: (from: number, to: number) => void;
    children?: Snippet;
  }
  let { lens, stays, from, to, min, max, presets = [], highlight = null, strip = true, onchange, children }: Props = $props();

  const H = 46;
  const n = $derived(max + 1 - min);
  const [A, B] = $derived([Date.UTC(min, 0, 1), Date.UTC(max + 1, 0, 1)]);
  let w = $state(0);
  const x = $derived((year: number) => ((year - min) / n) * w);
  let canvas = $state<HTMLCanvasElement>();
  const steps = $derived(headcounts(stays, lens));
  $effect(() => {
    const ctx = prepare(canvas, w, H);
    if (!ctx) return;
    const paths = stepPaths(steps, lens.cats.length, (t) => ((t - A) / (B - A)) * w, w, B, H, (H - 3) / steps.most);
    lens.cats.forEach((c, k) => {
      ctx.globalAlpha = highlight && highlight !== c.key ? 0.25 : 1;
      ctx.fillStyle = c.color;
      ctx.fill(paths[k]);
    });
    ctx.globalAlpha = 1;
  });

  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const set = (a: number, b: number) => (a !== from || b !== to) && onchange(a, b);
  const whole = $derived(from === min && to === max);

  let box = $state<HTMLElement>();
  type Drag = { kind: 'from' | 'to' | 'move' | 'draw'; at: number; from: number; to: number; px: number; moved: boolean };
  let drag = $state.raw<Drag | null>(null);
  const yearAt = (e: PointerEvent) => {
    const r = box!.getBoundingClientRect();
    return min + clamp((e.clientX - r.left) / r.width, 0, 1) * n;
  };
  function down(e: PointerEvent) {
    if (e.button > 0) return;
    const at = yearAt(e);
    const px = e.clientX - box!.getBoundingClientRect().left;
    const reach = e.pointerType === 'mouse' ? 8 : 18;
    const [da, db] = [Math.abs(px - x(from)), Math.abs(px - x(to + 1))];
    const kind = Math.min(da, db) <= reach ? (da < db ? 'from' : 'to') : whole || at < from || at > to + 1 ? 'draw' : 'move';
    drag = { kind, at, from, to, px: e.clientX, moved: false };
    box!.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!drag) return;
    if (!drag.moved && Math.abs(e.clientX - drag.px) < 4) return;
    drag.moved = true;
    const at = yearAt(e);
    if (drag.kind === 'from') set(clamp(Math.round(at), min, to), to);
    else if (drag.kind === 'to') set(from, clamp(Math.round(at) - 1, from, max));
    else if (drag.kind === 'draw') {
      const [a, b] = [Math.floor(drag.at), Math.floor(at)].sort((p, q) => p - q);
      set(clamp(a, min, max), clamp(b, min, max));
    } else {
      const shift = clamp(Math.round(at - drag.at), min - drag.from, max - drag.to);
      set(drag.from + shift, drag.to + shift);
    }
  }
  function up(e: PointerEvent) {
    // A click outside the window brings the window there.
    if (drag && !drag.moved && drag.kind === 'draw' && !whole && e.type === 'pointerup') {
      const span = to - from;
      const a = clamp(Math.round(drag.at - span / 2), min, max - span);
      set(a, a + span);
    }
    drag = null;
  }
  function key(e: KeyboardEvent, end: 'from' | 'to') {
    const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10, Home: -999, End: 999 }[e.key];
    if (!d) return;
    e.preventDefault();
    if (end === 'from') set(clamp(from + d, min, to), to);
    else set(from, clamp(to + d, from, max));
  }
  const ticks = $derived.by(() => {
    const step = w / (n / 10) > 42 ? 10 : 20;
    return Array.from({ length: Math.ceil(n / step) + 1 }, (_, i) => Math.ceil(min / step) * step + i * step).filter((y) => y <= max);
  });
  // The window's own years are printed at its ends; a decade label too close to one steps aside.
  const near = (y: number) => [from, to + 1].some((q) => Math.abs(x(y) - x(q)) < 40);
</script>

<div class="brush" role="group" aria-label="Years on show">
  <div class="row">
    <div class="presets scroll-x">
      {#each [{ name: 'All years', from: min, to: max }, ...presets] as p (p.name)}
        <button class:on={from === p.from && to === p.to} aria-pressed={from === p.from && to === p.to} onclick={() => set(p.from, p.to)}>{p.name}</button>
      {/each}
    </div>
    <div class="side">
      <span class="years">
        <input type="number" {min} max={to} value={from} aria-label="First year" onchange={(e) => set(clamp(Math.round(+e.currentTarget.value) || min, min, to), to)} />
        to
        <input type="number" min={from} {max} value={to} aria-label="Last year" onchange={(e) => set(from, clamp(Math.round(+e.currentTarget.value) || max, from, max))} />
      </span>
      {@render children?.()}
    </div>
  </div>
  {#if strip}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="track" class:whole class:dragging={drag !== null} bind:this={box} bind:clientWidth={w} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} ondblclick={() => set(min, max)}>
      <canvas bind:this={canvas} style:height="{H}px"></canvas>
      <div class="veil" style:left="0" style:width="{x(from)}px" style:height="{H}px"></div>
      <div class="veil" style:right="0" style:width="{w - x(to + 1)}px" style:height="{H}px"></div>
      <div class="window" style:left="{x(from)}px" style:width="{x(to + 1) - x(from)}px" style:height="{H}px"></div>
      {#each [{ end: 'from', at: from, v: from, label: 'First year' }, { end: 'to', at: to + 1, v: to, label: 'Last year' }] as const as h (h.end)}
        <div class="handle" role="slider" tabindex="0" aria-label={h.label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={h.v} style:left="{x(h.at)}px" style:height="{H}px" onkeydown={(e) => key(e, h.end)}></div>
      {/each}
      {#each ticks as y (y)}{#if !near(y)}<span class="tick" style:left="{x(y)}px" style:top="{H + 5}px">{y}</span>{/if}{/each}
      <span class="tick end" class:first={x(from) < 18} style:left="{x(from)}px" style:top="{H + 5}px">{from}</span>
      {#if to !== from}<span class="tick end" class:last={x(to + 1) > w - 18} style:left="{x(to + 1)}px" style:top="{H + 5}px">{to}</span>{/if}
    </div>
  {/if}
</div>

<style>
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px 20px;
  }
  .presets {
    display: flex;
    gap: 2px;
    margin-left: -10px;
  }
  .presets button {
    flex: none;
    height: 30px;
    padding: 0 10px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ink-2);
    font-size: 0.84rem;
    font-weight: 500;
  }
  .presets button:hover {
    color: var(--ink);
    background: var(--bg-muted);
  }
  .presets button.on {
    color: var(--ink);
    background: rgba(255, 255, 255, 0.13);
  }
  .side,
  .years {
    display: flex;
    align-items: center;
    gap: 18px;
    flex: none;
  }
  .years {
    gap: 7px;
    font-size: 0.84rem;
    color: var(--ink-2);
  }
  .years input {
    width: 58px;
    height: 30px;
    padding: 0 6px;
    text-align: center;
    font-family: var(--font-mono);
    font-size: 0.82rem;
    color: var(--ink);
    appearance: textfield;
    -moz-appearance: textfield;
  }
  .years input::-webkit-inner-spin-button {
    display: none;
  }
  .track {
    position: relative;
    height: 66px;
    margin-top: 8px;
    cursor: grab;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }
  .track.whole {
    cursor: crosshair;
  }
  .track.dragging {
    cursor: grabbing;
  }
  canvas {
    display: block;
    width: 100%;
    border-radius: 3px;
  }
  .veil,
  .window,
  .handle {
    position: absolute;
    top: 0;
  }
  .veil {
    background: rgba(7, 9, 17, 0.8);
  }
  .window {
    border-block: 1px solid rgba(255, 255, 255, 0.45);
    background: rgba(255, 255, 255, 0.045);
    pointer-events: none;
  }
  .handle {
    width: 16px;
    margin-left: -8px;
    cursor: ew-resize;
  }
  .handle::before {
    content: '';
    position: absolute;
    left: 6px;
    top: 0;
    bottom: 0;
    width: 4px;
    border-radius: 2px;
    background: #fff;
  }
  .handle:focus-visible {
    outline: none;
  }
  .handle:focus-visible::before {
    background: var(--gold);
    box-shadow: 0 0 0 3px rgba(240, 198, 116, 0.35);
  }
  .tick {
    position: absolute;
    transform: translateX(-50%);
    font-family: var(--font-mono);
    font-size: 11px;
    line-height: 1.2;
    color: var(--ink-3);
    pointer-events: none;
  }
  .tick.end {
    color: var(--ink);
  }
  .tick.first {
    transform: none;
    left: 0 !important;
  }
  .tick.last {
    transform: none;
    left: auto !important;
    right: 0;
  }
  button:focus-visible,
  input:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 1px;
  }
  @media (max-width: 1100px) {
    .row {
      flex-direction: column;
      align-items: stretch;
    }
    .side {
      justify-content: space-between;
    }
    .years input {
      height: 36px;
      font-size: 16px;
      width: 66px;
    }
    .presets button {
      height: 36px;
    }
  }
</style>
