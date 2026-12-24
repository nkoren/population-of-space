<script lang="ts">
  /**
   * A story's centrepiece. A sticky stage shows one instant and the headcount around it. Scrolling
   * the cards moves the instant from moment to moment; the timeline can also be dragged, stepped
   * with the arrow keys, or played. The story supplies what is on the stage and the cards.
   */
  import type { Snippet } from 'svelte';
  import { cubicInOut } from 'svelte/easing';
  import { Tween } from 'svelte/motion';
  import { DAY } from '$lib/data/load';
  import type { Lens } from '$lib/data/lens';
  import { STORY_ERAS, type Moment, type StoryEra } from '$lib/data/story';
  import { T0, YEAR, aboardAt, orbital, still, yearT } from '$lib/data/time';
  import type { Dataset, Stay } from '$lib/data/types';
  import { fmtDate } from '$lib/format';
  import Deck from './Deck.svelte';
  import Speed from './Speed.svelte';
  import { PLAY, speed } from './speed.svelte';
  import { Travel } from './travel.svelte';

  export interface Scene {
    t: number;
    aboard: Stay[];
    /** The span of time on show, mid-animation included. */
    from: number;
    to: number;
    /** The moment the reader has scrolled to, once the date is on it or about to be. */
    moment: Moment | null;
  }
  interface Props {
    ds: Dataset;
    lens: Lens;
    moments: Moment[];
    scene: Snippet<[Scene]>;
    readout: Snippet<[Scene]>;
    /** What leads a card, above its text. */
    lead?: Snippet<[Moment]>;
    today: Snippet;
    onera?: (id: string) => void;
  }
  let { ds, lens, moments: curated, scene, readout, lead, today, onera }: Props = $props();

  // svelte-ignore state_referenced_locally
  const data = ds;
  const END = data.dataEnd;
  type Era = StoryEra & { a: number; b: number };
  const eras: Era[] = STORY_ERAS.map((e) => ({ ...e, a: yearT(e.from), b: e.to === null ? END : yearT(e.to) }));
  const eraAt = (t: number) => [...eras].reverse().find((e) => t >= e.a) ?? eras[0];

  // ---- the cards: each era's opening, its moments, then today
  type Step = { key: string; t: number } & ({ kind: 'era'; era: Era } | { kind: 'moment'; moment: Moment; wiki?: string } | { kind: 'now' });
  // svelte-ignore state_referenced_locally
  const moments = curated.flatMap((m) => {
    const f = data.flightById.get(m.flight);
    if (!f) return [];
    const a = Date.parse(f.launch);
    const b = f.landing ? Date.parse(f.landing) : END;
    // Two days in, or halfway through shorter flights, so everyone aboard is counted.
    return [{ moment: m, launch: a, t: Math.min(a + 2 * DAY, (a + b) / 2), wiki: f.wiki }];
  });
  const steps: Step[] = [
    ...eras.flatMap((era): Step[] => [
      { kind: 'era', key: era.id, t: Date.parse(era.open), era },
      ...moments.filter((m) => m.launch >= era.a && m.launch < era.b).map((m): Step => ({ kind: 'moment', key: m.moment.flight, t: m.t, moment: m.moment, wiki: m.wiki })),
    ]),
    { kind: 'now', key: 'now', t: END },
  ];

  // ---- the instant on show
  let t = $state(steps[0].t);
  const clock = new Travel(
    () => t,
    (v) => (t = Math.min(END, v)),
  );
  $effect(() => () => clock.stop());
  const era = $derived(eraAt(t));
  // The photograph goes with the card being read, so it changes as the date sets off, not years later.
  const pictured = $derived(eraAt(clock.playing ? t : clock.goal).id);
  $effect(() => onera?.(pictured));
  const aboard = $derived(aboardAt(data.stays, t));
  const inOrbit = data.stays.filter(orbital);

  let active = $state(0);
  let whole = $state(false);
  const moment = $derived.by(() => {
    const s = steps[active];
    return s.kind === 'moment' && Math.abs(clock.goal - s.t) < DAY && Math.abs(t - s.t) < 2 * YEAR ? s.moment : null;
  });
  let pills: HTMLElement;
  $effect(() => {
    // Keep the current era's button in view when the row is wider than the screen.
    const b = pills.children[whole ? eras.length : eras.findIndex((e) => e.id === era.id)] as HTMLElement;
    pills.scrollTo({ left: b.offsetLeft - pills.offsetLeft - 12, behavior: smooth() });
  });
  function go(i: number) {
    active = i;
    const goal = steps[i].t;
    // From one card to the next, every year in between is shown. A jump past other cards may leave some out.
    const [a, b] = [Math.min(t, goal) + DAY, Math.max(t, goal) - DAY];
    clock.to(goal, { skip: steps.some((s) => s.t > a && s.t < b) });
  }
  const seek = (v: number) => clock.set(Math.max(T0, Math.min(END, v)));
  function play() {
    if (clock.playing) return clock.pause();
    if (t >= END - DAY) seek(T0);
    clock.to(END, { top: PLAY * speed.rate, play: true });
  }

  // ---- the span on show: one era, or everything
  const from = new Tween(eras[0].a, { duration: still ? 0 : 900, easing: cubicInOut });
  const to = new Tween(eras[0].b, { duration: still ? 0 : 900, easing: cubicInOut });
  $effect(() => {
    from.target = whole ? T0 : era.a;
    to.target = whole ? END : era.b;
  });
  const now = $derived<Scene>({ t, aboard, from: from.current, to: to.current, moment });

  // ---- scrolling: the card crossing the reading line sets the instant
  let vw = $state(1200);
  const narrow = $derived(vw < 900);
  let cards = $state<HTMLElement[]>([]);
  $effect(() => {
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) if (e.isIntersecting) go(Number((e.target as HTMLElement).dataset.i));
      },
      { rootMargin: narrow ? '-80% 0px -19.5% 0px' : '-50% 0px -49.5% 0px' },
    );
    cards.forEach((c) => c && io.observe(c));
    return () => io.disconnect();
  });
  const smooth = () => (still ? 'auto' : 'smooth');
  function jump(key: string) {
    const c = cards[steps.findIndex((s) => s.key === key)];
    if (!c) return;
    const r = c.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + r.top + r.height / 2 - window.innerHeight * (narrow ? 0.802 : 0.502), behavior: smooth() });
  }
  const split = (title: string) => {
    const i = title.indexOf(': ');
    return i < 0 ? { who: '', what: title } : { who: title.slice(0, i), what: title.slice(i + 2) };
  };
</script>

<svelte:window bind:innerWidth={vw} />

<div class="machine">
  <div class="stage">
    <div class="view">
      {@render scene(now)}
      <div class="readout">
        <div class="date">{fmtDate(new Date(t))}</div>
        <div class="counted" class:fast={clock.fast}>{@render readout(now)}</div>
      </div>
    </div>

    <div class="console">
      <div class="bar">
        <button class="play" onclick={play} aria-label={clock.playing ? 'Pause' : 'Play from this date'}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d={clock.playing ? 'M2 1h3.5v12H2zM8.5 1H12v12H8.5z' : 'M2.5 1l10 6-10 6z'} fill="currentColor" /></svg>
        </button>
        <Speed onpick={() => clock.pace(PLAY * speed.rate)} />
        <div class="eras scroll-x" bind:this={pills}>
          {#each eras as e (e.id)}
            <button class:on={!whole && era.id === e.id} onclick={() => ((whole = false), jump(e.id))}>{e.name}</button>
          {/each}
          <button class:on={whole} aria-pressed={whole} onclick={() => (whole = !whole)}>All years</button>
        </div>
      </div>
      <Deck
        {lens}
        stays={inOrbit}
        {t}
        from={from.current}
        to={to.current}
        marks={moments.map((m) => m.launch)}
        onplay={play}
        onseek={(v) => {
          // Stay inside the era on show, so the axis holds still under the pointer.
          seek(whole ? v : Math.max(era.a, Math.min(era.b - DAY, v)));
        }}
      />
    </div>
  </div>

  <div class="cards">
    {#each steps as s, i (s.key)}
      <section class="step {s.kind}" class:active={i === active} data-i={i} bind:this={cards[i]}>
        {#if s.kind === 'era'}
          <p class="kicker">{Math.floor(s.era.from)}–{s.era.to === null ? 'today' : Math.floor(s.era.to)}</p>
          <h2>{s.era.name}</h2>
          <p class="blurb">{s.era.blurb}</p>
        {:else if s.kind === 'moment'}
          {@const p = split(s.moment.title)}
          <a class="card" href={s.wiki} target="_blank" rel="noopener">
            {#if s.moment.image}<img src={s.moment.image} alt={s.moment.alt} title={s.moment.credit} loading="lazy" decoding="async" style:object-position={s.moment.focus} />{/if}
            <span class="text">
              {@render lead?.(s.moment)}
              {#if p.who}<span class="name">{p.who}</span>{/if}
              <span class="what" class:lead={!p.who}>{p.what}</span>
              <span class="sub">{s.moment.sub}</span>
            </span>
          </a>
        {:else}
          <p class="kicker">Today</p>
          <h2>In space now</h2>
          {@render today()}
        {/if}
      </section>
    {/each}
  </div>
</div>

<style>
  .machine {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(300px, 380px);
    gap: 40px;
    align-items: start;
  }
  .stage {
    position: sticky;
    top: 0;
    height: 100vh;
    height: 100svh;
    display: flex;
    flex-direction: column;
    padding: 20px 0 34px;
  }
  .view {
    position: relative;
    flex: 1;
    min-height: 0;
    background: radial-gradient(closest-side, rgba(4, 6, 13, 0.85) 0%, rgba(4, 6, 13, 0.6) 60%, rgba(4, 6, 13, 0) 100%);
  }
  .readout {
    position: absolute;
    left: 0;
    top: 6px;
    pointer-events: none;
    text-shadow: 0 1px 8px rgba(4, 6, 13, 0.9);
  }
  .date {
    font-family: var(--font-display);
    font-size: clamp(1.7rem, 3.2vw, 2.8rem);
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }
  .counted {
    transition: opacity 0.25s;
  }
  .counted.fast {
    opacity: 0;
  }
  .console {
    padding: 12px 16px 6px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: rgba(8, 11, 22, 0.86);
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 8px;
  }
  .eras {
    display: flex;
    gap: 2px;
  }
  .eras button {
    flex: none;
    height: 34px;
    padding: 0 8px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ink-2);
    font-size: 0.82rem;
    font-weight: 500;
  }
  .eras button:hover {
    color: var(--ink);
    background: var(--bg-muted);
  }
  .eras button.on {
    color: var(--ink);
    background: rgba(255, 255, 255, 0.13);
  }
  .eras button:focus-visible,
  .card:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 2px;
  }

  .step {
    min-height: 52vh;
    display: flex;
    flex-direction: column;
    justify-content: center;
    opacity: 0.38;
    transition: opacity 0.4s;
  }
  .step.active,
  .step:focus-within {
    opacity: 1;
  }
  .step.era {
    min-height: 70vh;
  }
  .step.now {
    min-height: 112vh;
  }
  .step h2 {
    font-size: clamp(2.2rem, 3.4vw, 3.1rem);
    margin: 0 0 8px;
  }
  .step .kicker {
    margin: 0 0 8px;
  }
  .blurb {
    margin: 0;
    font-size: 1.05rem;
    color: var(--ink-2);
  }
  .card {
    display: block;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: rgba(8, 11, 22, 0.88);
    backdrop-filter: none;
    color: var(--ink);
    transition: border-color 0.2s, transform 0.2s;
  }
  .card:hover {
    border-color: var(--gold);
    transform: translateY(-2px);
  }
  .card img {
    display: block;
    width: 100%;
    height: 210px;
    object-fit: cover;
    object-position: 50% 22%;
  }
  .text {
    display: block;
    padding: 16px 18px 18px;
  }
  .name,
  .what,
  .sub {
    display: block;
  }
  .name,
  .what.lead {
    font-family: var(--font-display);
    font-size: 1.55rem;
    line-height: 1.15;
  }
  .what:not(.lead) {
    margin-top: 4px;
    font-size: 1rem;
    line-height: 1.4;
  }
  .sub {
    margin-top: 8px;
    font-size: 0.84rem;
    color: var(--ink-2);
  }

  @media (max-width: 899px) {
    .machine {
      display: block;
    }
    .stage {
      z-index: 2;
      height: 62svh;
      margin: 0 calc(-1 * var(--gutter));
      padding: 0;
      background: #050811;
      border-bottom: 1px solid var(--line);
    }
    .view {
      background: none;
    }
    .readout {
      left: 14px;
      top: 10px;
    }
    .date {
      font-size: 1.5rem;
    }
    .console {
      padding: 6px 12px 2px;
      border: 0;
      border-radius: 0;
      background: none;
    }
    .bar {
      margin-bottom: 4px;
    }
    .step,
    .step.era {
      min-height: 40svh;
    }
    .step.now {
      min-height: 0;
      padding: 60px 0 30px;
    }
    .card {
      display: flex;
    }
    .card img {
      flex: none;
      width: 104px;
      height: auto;
      min-height: 128px;
    }
    .name,
    .what.lead {
      font-size: 1.3rem;
    }
    .text {
      padding: 12px 14px;
    }
    .what:not(.lead) {
      font-size: 0.92rem;
    }
  }
  @media (max-height: 700px) and (min-width: 900px) {
    .card img {
      height: 150px;
    }
  }
</style>
