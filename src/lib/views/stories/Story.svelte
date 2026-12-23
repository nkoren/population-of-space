<script lang="ts">
  /** The frame every story shares: photographs that follow the reader, lead figure, timeline, further views, notes. */
  import type { Snippet } from 'svelte';
  import type { Backdrop as Photo, Moment } from '$lib/data/story';
  import type { Dataset } from '$lib/data/types';
  import { fmtDate } from '$lib/format';
  import { router } from '$lib/router.svelte';
  import Backdrop from '$lib/viz/Backdrop.svelte';

  interface Props {
    ds: Dataset;
    photos: Photo[];
    moments: Moment[];
    /** Lens the closing link opens the explorer with. */
    by: string;
    title: Snippet;
    hero: Snippet;
    /** Gets a callback for the era on show, so the photograph can follow it. */
    machine: Snippet<[(id: string) => void]>;
    after: Snippet;
    notes: Snippet;
  }
  let { ds, photos, moments, by, title, hero, machine, after, notes }: Props = $props();

  // ---- the photograph follows the part of the page crossing mid-screen
  let part = $state<'hero' | 'machine' | 'after'>('hero');
  let era = $state('race');
  const backdrop = $derived(part === 'hero' ? 'race' : part === 'after' ? 'after' : era);
  const track = (node: HTMLElement, id: typeof part) => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (part = id), { rootMargin: '-50% 0px -49.5% 0px' });
    io.observe(node);
    return { destroy: () => io.disconnect() };
  };
  const pictured = $derived(moments.filter((m) => m.credit));
</script>

<Backdrop {photos} current={backdrop} dim={part === 'after'} />

<article>
  <header class="container hero" use:track={'hero'}>
    <div class="title">{@render title()}</div>
    {@render hero()}
  </header>

  <div class="container" use:track={'machine'}>{@render machine((id) => (era = id))}</div>

  <div class="container after" use:track={'after'}>
    {@render after()}
    <footer>
      <p>{@render notes()}</p>
      <details>
        <summary>Photographs</summary>
        <ul>
          {#each photos as b (b.id)}<li>{b.credit}</li>{/each}
          {#each pictured as m (m.flight + m.title)}<li>{m.alt}: {m.credit}</li>{/each}
        </ul>
      </details>
      <div class="links">
        <a class="btn primary" href={router.href('explore', { by })}>Open in the explorer</a>
        <a class="btn" href={router.href('about')}>Methodology and sources</a>
        <span>Data through {fmtDate(new Date(ds.dataEnd))}</span>
      </div>
    </footer>
  </div>
</article>

<style>
  article {
    position: relative;
    z-index: 1;
  }
  .hero {
    min-height: calc(100vh - 72px);
    min-height: calc(100svh - 72px);
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: clamp(20px, 4vh, 44px);
    padding-top: 16px;
    padding-bottom: 48px;
  }
  .title {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 6px 40px;
  }
  .title :global(h1) {
    margin: 0;
    font-size: clamp(2.8rem, 6vw, 5rem);
    line-height: 1;
  }
  .title :global(p) {
    margin: 0;
    color: var(--ink-2);
  }
  .title :global(b) {
    color: var(--ink);
    font-weight: 600;
  }
  /* The stage's own words, set by each story. */
  article :global(.counts) {
    margin: 6px 0 0;
    font-size: 1rem;
    color: var(--ink-2);
  }
  article :global(.counts b) {
    margin-left: 14px;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 2rem;
    line-height: 1;
    color: var(--ink);
  }
  article :global(.counts b[style]) {
    padding-left: 18px;
    background: radial-gradient(circle, var(--c) 5px, transparent 5.6px) 0 50% / 12px 100% no-repeat;
  }
  article :global(.counts b:first-child) {
    margin-left: 0;
  }
  article :global(.names) {
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
    font-size: 0.86rem;
    line-height: 1.5;
    color: var(--ink-2);
  }
  .after {
    max-width: 1240px;
    padding-top: 12vh;
    padding-bottom: 90px;
  }
  .after :global(section) {
    margin-bottom: clamp(80px, 13vh, 140px);
  }
  .after :global(h2) {
    margin: 0 0 6px;
    font-size: clamp(2.2rem, 4.4vw, 3.4rem);
  }
  .after :global(.lede) {
    margin: 0 0 22px;
    color: var(--ink-2);
  }
  footer {
    padding-top: 24px;
    border-top: 1px solid var(--line);
  }
  footer p {
    max-width: 72ch;
    font-size: 0.86rem;
    color: var(--ink-2);
  }
  details {
    margin-bottom: 20px;
    font-size: 0.86rem;
    color: var(--ink-2);
  }
  summary {
    cursor: pointer;
  }
  details ul {
    margin: 8px 0 0;
    padding-left: 18px;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .links span {
    margin-left: auto;
    font-size: 0.86rem;
    color: var(--ink-2);
  }
  @media (max-width: 899px) {
    article :global(.names) {
      display: none;
    }
  }
</style>
