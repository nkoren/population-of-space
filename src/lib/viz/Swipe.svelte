<script lang="ts">
  /**
   * Keeps a wide figure at a readable width on narrow screens: it scrolls sideways edge to edge
   * instead of being squeezed. `start` says which part is in view first; `over` stays put on top,
   * for the value axis.
   */
  import type { Snippet } from 'svelte';
  interface Props {
    min: number;
    start?: number | 'end';
    /** Whether the figure is wider than the screen just now. */
    swiping?: boolean;
    children: Snippet<[number, boolean]>;
    over?: Snippet;
  }
  let { min, start = 'end', swiping = $bindable(false), children, over }: Props = $props();
  // `room` is measured outside the element whose margins depend on it.
  let room = $state(0);
  let w = $state(0);
  let el: HTMLElement;
  $effect.pre(() => {
    swiping = room > 0 && min > room;
  });
  const wide = $derived(swiping ? Math.max(min, w) : w);
  let placed = false;
  $effect(() => {
    if (!swiping || !w || placed) return;
    placed = true;
    el.scrollLeft = start === 'end' ? wide : (wide - w) * start;
  });
</script>

<div bind:clientWidth={room}>
  <div class="swipe" class:swiping>
    <div class="scroller scroll-x" bind:this={el} bind:clientWidth={w}>
      <div style:width="{wide}px">{#if w}{@render children(wide, swiping)}{/if}</div>
    </div>
    {#if swiping}{@render over?.()}{/if}
  </div>
</div>

<style>
  .swipe {
    position: relative;
  }
  .swiping {
    margin: 0 calc(-1 * var(--gutter));
  }
  .scroller {
    overscroll-behavior-x: contain;
  }
  .swiping::after,
  .swiping::before {
    content: '';
    position: absolute;
    z-index: 2;
    top: 0;
    bottom: 0;
    width: 22px;
    pointer-events: none;
  }
  .swiping::after {
    right: 0;
    background: linear-gradient(270deg, rgba(6, 8, 15, 0.85), rgba(6, 8, 15, 0));
  }
  .swipe :global(.held) {
    position: absolute;
    z-index: 3;
    left: 6px;
    transform: translateY(-50%);
    padding: 1px 4px;
    border-radius: 4px;
    background: rgba(6, 8, 15, 0.72);
    font-family: var(--font-mono);
    font-size: 11px;
    line-height: 1.2;
    color: var(--ink-2);
    pointer-events: none;
  }
  .swiping::before {
    left: 0;
    background: linear-gradient(90deg, rgba(6, 8, 15, 0.85), rgba(6, 8, 15, 0));
  }
</style>
