<script lang="ts">
  // Story: women in space. A sequence of linked, interactive views of one breakdown of the data.
  // Curated content (moments, eras, photographs) lives in $lib/data/women.ts.
  import type { Dataset } from '$lib/data/types';
  import { fmtDate, fmtInt, fmtPct } from '$lib/format';
  import { router } from '$lib/router.svelte';
  import { WOMEN_BACKDROPS, WOMEN_IN_SPACE_MOMENTS } from '$lib/data/women';
  import Backdrop from './women/Backdrop.svelte';
  import Presence from './women/Presence.svelte';
  import TimeMachine from './women/TimeMachine.svelte';
  import Swarm from './women/Swarm.svelte';
  import ShareByYear from './women/ShareByYear.svelte';
  import Nations from './women/Nations.svelte';

  let { ds }: { ds: Dataset } = $props();

  const women = $derived(ds.people.filter((p) => p.sex === 'F').length);
  const nations = $derived(new Set(ds.people.filter((p) => p.sex === 'F').map((p) => p.nationality[0])).size);

  // ---- the photograph follows the part of the page crossing mid-screen
  let part = $state<'hero' | 'machine' | 'after'>('hero');
  let era = $state('race');
  const backdrop = $derived(part === 'hero' ? 'race' : part === 'after' ? 'after' : era);
  const track = (node: HTMLElement, id: typeof part) => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (part = id), { rootMargin: '-50% 0px -49.5% 0px' });
    io.observe(node);
    return { destroy: () => io.disconnect() };
  };
</script>

<Backdrop current={backdrop} dim={part === 'after'} />

<article>
  <header class="container hero" use:track={'hero'}>
    <div class="title">
      <h1>Women in space</h1>
      <p><b>{fmtInt(women)}</b> of the <b>{fmtInt(ds.people.length)}</b> people who have flown above 100 km, as of {fmtDate(new Date(ds.dataEnd))}.</p>
    </div>
    <Presence {ds} />
  </header>

  <div class="container" use:track={'machine'}>
    <TimeMachine {ds} onera={(id) => (era = id)} />
  </div>

  <div class="container after" use:track={'after'}>
    <section>
      <h2>Every woman who has flown</h2>
      <p class="lede">{fmtInt(women)} people from {fmtInt(nations)} nations. Select a dot for details.</p>
      <Swarm {ds} />
    </section>

    <section>
      <h2>Share by year</h2>
      <p class="lede">Women as a percentage of each year’s total.</p>
      <ShareByYear {ds} />
    </section>

    <section>
      <h2>By nationality</h2>
      <p class="lede">Women as a percentage of each nation’s total time in space.</p>
      <Nations {ds} />
    </section>

    <footer>
      <p>
        Occupancy clocks and strips count orbital and lunar flights, not suborbital ones. The shortest are drawn at a
        minimum width. Sex is as recorded in the dataset; nationality is primary citizenship. Orbits on the globe are
        schematic.
      </p>
      <details>
        <summary>Photographs</summary>
        <ul>
          {#each WOMEN_BACKDROPS as b (b.id)}<li>{b.credit}</li>{/each}
          {#each WOMEN_IN_SPACE_MOMENTS.filter((m) => m.credit) as m (m.flight)}<li>{m.alt}: {m.credit}</li>{/each}
        </ul>
      </details>
      <div class="links">
        <a class="btn primary" href={router.href('explore', { m: 'population', by: 'sex', r: 'month', c: 'line' })}>Open in the explorer</a>
        <a class="btn" href={router.href('about')}>Methodology and sources</a>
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
  h1 {
    margin: 0;
    font-size: clamp(2.8rem, 6vw, 5rem);
    line-height: 1;
  }
  .title p {
    margin: 0;
    color: var(--ink-2);
  }
  .title b {
    color: var(--ink);
    font-weight: 600;
  }
  .after {
    max-width: 1240px;
    padding-top: 12vh;
    padding-bottom: 90px;
  }
  .after section {
    margin-bottom: clamp(80px, 13vh, 140px);
  }
  .after h2 {
    margin: 0 0 6px;
    font-size: clamp(2.2rem, 4.4vw, 3.4rem);
  }
  .lede {
    margin: 0 0 22px;
    color: var(--ink-2);
  }
  footer {
    padding-top: 24px;
    border-top: 1px solid var(--line);
  }
  footer p {
    max-width: 68ch;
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
    gap: 10px;
  }
  /* Segmented control shared by the three views below the time machine. */
  .after :global(.seg) {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    width: fit-content;
    padding: 3px;
    border: 1px solid var(--line);
    border-radius: 11px;
    background: rgba(8, 11, 22, 0.7);
  }
  .after :global(.seg button) {
    height: 34px;
    padding: 0 13px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ink-2);
    font-size: 0.88rem;
    font-weight: 500;
  }
  .after :global(.seg button:hover) {
    color: var(--ink);
  }
  .after :global(.seg button.on) {
    color: #0a0d18;
    background: var(--ink);
  }
  .after :global(.seg button:focus-visible) {
    outline: 2px solid var(--gold);
    outline-offset: 1px;
  }
</style>
