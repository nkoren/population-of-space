<script lang="ts">
  /**
   * Fixed full-viewport photograph behind the story. The incoming image fades in over two seconds
   * on top of the outgoing one, which stays opaque beneath it, so the crossfade never dips to
   * black. An image is only requested once its part of the story is current or next.
   */
  import { fade } from 'svelte/transition';
  import { img } from '$lib/eras';
  import type { Backdrop } from '$lib/data/story';
  import { still } from '$lib/data/time';

  interface Props {
    photos: Backdrop[];
    current: string;
    dim?: boolean;
    /** Print the photograph's credit in the corner. Otherwise the page must. */
    credited?: boolean;
  }
  let { photos: ALL, current, dim = false, credited = true }: Props = $props();
  const FADE_MS = 2000;
  let shown = $state('');
  let previous = $state<string | null>(null);
  let wanted = $state<string[]>([]);
  $effect(() => {
    const id = current;
    const i = ALL.findIndex((b) => b.id === id);
    // Current photo now; the next one a moment later so it never competes with first paint.
    if (!wanted.includes(id)) wanted = [...wanted, id];
    const next = ALL[i + 1]?.id;
    const preload = setTimeout(() => {
      if (next && !wanted.includes(next)) wanted = [...wanted, next];
    }, 1500);
    if (shown !== id) {
      previous = shown || null;
      shown = id;
    }
    const clear = setTimeout(() => (previous = null), FADE_MS);
    return () => {
      clearTimeout(preload);
      clearTimeout(clear);
    };
  });
  const credit = $derived(ALL.find((b) => b.id === current)?.credit ?? '');
  const src = (b: Backdrop, w: number) => img(`${b.path}-${w}.webp`);
</script>

<div class="backdrop" aria-hidden="true">
  {#each ALL as b (b.id)}
    {#if wanted.includes(b.id)}
      <img
        src={src(b, 1600)}
        srcset="{src(b, 800)} 800w, {src(b, 1600)} 1600w"
        sizes="100vw"
        alt=""
        decoding="async"
        class:on={b.id === shown}
        class:under={b.id === previous}
        style:object-position={b.pos}
      />
    {/if}
  {/each}
  <div class="dim" class:dark={dim}></div>
  <div class="scrim"></div>
</div>
{#if credited}
  {#key credit}<p class="backdrop-credit" transition:fade={{ duration: still ? 0 : FADE_MS }}>{credit}</p>{/key}
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
  }
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    filter: saturate(0.9);
  }
  img.under {
    opacity: 1;
    z-index: 1;
  }
  img.on {
    opacity: 1;
    z-index: 2;
    transition: opacity 2s ease-in-out;
  }
  .dim,
  .scrim {
    position: absolute;
    inset: 0;
    z-index: 3;
  }
  .dim {
    background: #04060d;
    opacity: 0.42;
    transition: opacity 0.8s ease;
  }
  .dim.dark {
    opacity: 0.74;
  }
  /* Darkens toward the reading column, with an orbital sunrise along the bottom edge. */
  .scrim {
    background:
      linear-gradient(90deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.35) 25%, rgba(0, 0, 0, 0.45) 50%, rgba(0, 0, 0, 0.35) 75%, rgba(0, 0, 0, 0) 100%),
      linear-gradient(179deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 64, 0.2) 80%, rgba(0, 0, 255, 0.5) 95%, rgba(255, 64, 128, 0.7) 98.5%, rgba(255, 255, 128, 0.9) 99.5%, #fff 100%),
      linear-gradient(150deg, rgba(0, 0, 0, 0.5) 0%, rgba(0, 0, 64, 0.4) 80%, rgba(0, 0, 255, 0.55) 95%, rgba(255, 64, 128, 0.6) 98.5%, rgba(255, 255, 128, 0.8) 99.5%, #fff 100%);
  }
  .backdrop-credit {
    position: fixed;
    right: 12px;
    bottom: 12px;
    z-index: 2;
    margin: 0;
    font-size: 0.7rem;
    padding: 3px 8px;
    border-radius: 6px;
    background: rgba(4, 6, 13, 0.94);
    color: var(--ink-2);
    text-align: right;
    max-width: 60vw;
    pointer-events: none;
  }
  @media (max-width: 900px) {
    .backdrop-credit {
      display: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    img.on {
      transition: none;
    }
  }
</style>
