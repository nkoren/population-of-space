<script lang="ts">
  /**
   * The story's centrepiece. A sticky stage shows who was in space at one instant (globe) and the
   * headcount around it (timeline). Scrolling the cards moves the instant from moment to moment;
   * the timeline can also be dragged, stepped with the arrow keys, or played.
   */
  import { Tween } from 'svelte/motion';
  import { cubicInOut } from 'svelte/easing';
  import type { Dataset, Stay } from '$lib/data/types';
  import { DAY } from '$lib/data/load';
  import { fmtDate } from '$lib/format';
  import { WOMEN_ERAS, WOMEN_IN_SPACE_MOMENTS, type Moment, type StoryEra } from '$lib/data/women';
  import Globe from './Globe.svelte';
  import { BLUE, GOLD, PINK } from './colors';

  let { ds, onera }: { ds: Dataset; onera?: (id: string) => void } = $props();

  // svelte-ignore state_referenced_locally
  const data = ds;
  const YEAR = 365.25 * DAY;
  const yearT = (y: number) => Date.UTC(1961, 0, 1) + (y - 1961) * YEAR;
  const END = data.dataEnd;
  const eras = WOMEN_ERAS.map((e) => ({ ...e, a: yearT(e.from), b: e.to === null ? END : yearT(e.to) }));
  const eraAt = (t: number) => [...eras].reverse().find((e) => t >= e.a) ?? eras[0];

  // ---- the cards: each era's opening, its moments, then today
  type Step = { key: string; t: number } & ({ kind: 'era'; era: (typeof eras)[number] } | { kind: 'moment'; moment: Moment; wiki?: string } | { kind: 'now' });
  const moments = WOMEN_IN_SPACE_MOMENTS.flatMap((m) => {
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
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const time = new Tween(steps[0].t, { duration: 900, easing: cubicInOut });
  const t = $derived(time.current);
  const era = $derived(eraAt(t));
  $effect(() => onera?.(era.id));
  const aboard = $derived(data.stays.filter((s) => s.start <= t && (s.ongoing || s.end > t)));
  const women = $derived(aboard.filter((s) => s.person.sex === 'F'));
  const men = $derived(aboard.length - women.length);

  let active = $state(0);
  let playing = $state(false);
  let pills: HTMLElement;
  $effect(() => {
    // Keep the current era's button in view when the row is wider than the screen.
    const b = pills.children[whole ? eras.length : eras.findIndex((e) => e.id === era.id)] as HTMLElement;
    pills.scrollTo({ left: b.offsetLeft - pills.offsetLeft - 12, behavior: smooth() });
  });
  function go(i: number) {
    active = i;
    stop();
    void time.set(steps[i].t, { duration: still ? 0 : Math.min(1400, 500 + Math.abs(steps[i].t - time.current) / YEAR * 60) });
  }
  const seek = (v: number) => void time.set(Math.max(eras[0].a, Math.min(END, v)), { duration: 0 });

  let raf = 0;
  function stop() {
    playing = false;
    cancelAnimationFrame(raf);
  }
  function play() {
    if (playing) return stop();
    if (time.current >= END - DAY) seek(eras[0].a);
    playing = true;
    let last = performance.now();
    const tick = (ms: number) => {
      if (!playing) return;
      seek(time.current + ((ms - last) / 1000) * 1.4 * YEAR);
      last = ms;
      if (time.current >= END) stop();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  $effect(() => () => cancelAnimationFrame(raf));

  // ---- scrolling: the card crossing the reading line sets the instant
  let vw = $state(1200);
  const narrow = $derived(vw < 900);
  let cards = $state<HTMLElement[]>([]);
  $effect(() => {
    const line = narrow ? '-80% 0px -19.5% 0px' : '-50% 0px -49.5% 0px';
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) if (e.isIntersecting) go(Number((e.target as HTMLElement).dataset.i));
      },
      { rootMargin: line },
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

  // ---- timeline: exact headcounts, women below the axis and men above on one shared scale.
  // The whole span is one path; changing era only changes the transform.
  const CH = 150;
  const TOP = 6;
  const paths = (() => {
    const run = (stays: Stay[]) => {
      const ev = stays.flatMap((s) => (s.ongoing ? [[s.start, 1]] : [[s.start, 1], [s.end, -1]])).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
      let n = 0;
      let max = 0;
      const pts: [number, number][] = [];
      for (const [at, d] of ev) {
        n += d;
        max = Math.max(max, n);
        if (pts.length && pts[pts.length - 1][0] === at) pts[pts.length - 1][1] = n;
        else pts.push([at, n]);
      }
      return { pts, max };
    };
    const orbital = data.stays.filter((s) => s.up.destination !== 'suborbital');
    const M = run(orbital.filter((s) => s.person.sex === 'M'));
    const F = run(orbital.filter((s) => s.person.sex === 'F'));
    const u = (CH - TOP - 4) / (M.max + F.max);
    const axis = TOP + M.max * u;
    const X = (v: number) => ((v - eras[0].a) / DAY).toFixed(2);
    const area = (pts: [number, number][], dir: 1 | -1) => `M0 ${axis}` + pts.map(([at, n]) => `H${X(at)}V${(axis + dir * n * u).toFixed(2)}`).join('') + `H${X(END)}V${axis}Z`;
    return { men: area(M.pts, -1), women: area(F.pts, 1), axis, u };
  })();
  let cw = $state(600);
  const from = new Tween(eras[0].a, { duration: still ? 0 : 900, easing: cubicInOut });
  const to = new Tween(eras[0].b, { duration: still ? 0 : 900, easing: cubicInOut });
  let whole = $state(false);
  $effect(() => {
    from.target = whole ? eras[0].a : era.a;
    to.target = whole ? END : era.b;
  });
  const x = $derived((v: number) => ((v - from.current) / (to.current - from.current)) * cw);
  const ticks = $derived.by(() => {
    const span = (to.current - from.current) / YEAR;
    const step = [1, 2, 5, 10].find((s) => (cw / span) * s > 46) ?? 20;
    const out: number[] = [];
    for (let y = Math.ceil((1961 + (from.current - eras[0].a) / YEAR) / step) * step; Date.UTC(y, 0, 1) < to.current; y += step) out.push(y);
    return out;
  });
  let chart: HTMLElement;
  let dragging = $state(false);
  function scrub(e: PointerEvent) {
    stop();
    const r = chart.getBoundingClientRect();
    const v = from.current + ((e.clientX - r.left) / r.width) * (to.current - from.current);
    // Stay inside the era on show, so the axis holds still under the pointer.
    seek(whole ? v : Math.max(era.a, Math.min(era.b - DAY, v)));
  }
  function onkey(e: KeyboardEvent) {
    const step = { ArrowRight: 30, ArrowLeft: -30, PageUp: 365, PageDown: -365 }[e.key];
    if (step) seek(time.current + step * DAY);
    else if (e.key === 'Home') seek(eras[0].a);
    else if (e.key === 'End') seek(END);
    else if (e.key === ' ') play();
    else return;
    if (e.key !== ' ') stop();
    e.preventDefault();
  }
  const NAMES = 6;
  const split = (title: string) => {
    const i = title.indexOf(': ');
    return i < 0 ? { who: '', what: title } : { who: title.slice(0, i), what: title.slice(i + 2) };
  };
</script>

<svelte:window bind:innerWidth={vw} />

<div class="machine">
  <div class="stage">
    <div class="view">
      <Globe {ds} {aboard} />
      <div class="readout">
        <div class="date">{fmtDate(new Date(t))}</div>
        <div class="counts">
          <span style:--c={PINK}><b>{women.length}</b> {women.length === 1 ? 'woman' : 'women'}</span>
          <span style:--c={BLUE}><b>{men}</b> {men === 1 ? 'man' : 'men'}</span>
        </div>
        <ul class="names" aria-label="Women in space on this date">
          {#each women.slice(0, NAMES) as s (s.person.id)}<li>{s.person.name}</li>{/each}
          {#if women.length > NAMES}<li>and {women.length - NAMES} more</li>{/if}
        </ul>
      </div>
    </div>

    <div class="deck">
      <div class="bar">
        <button class="play" onclick={play} aria-label={playing ? 'Pause' : 'Play from this date'}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d={playing ? 'M2 1h3.5v12H2zM8.5 1H12v12H8.5z' : 'M2.5 1l10 6-10 6z'} fill="currentColor" /></svg>
        </button>
        <div class="eras scroll-x" bind:this={pills}>
          {#each eras as e (e.id)}
            <button class:on={!whole && era.id === e.id} onclick={() => ((whole = false), jump(e.id))}>{e.name}</button>
          {/each}
          <button class:on={whole} aria-pressed={whole} onclick={() => (whole = !whole)}>All years</button>
        </div>
      </div>
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <div
        class="chart"
        class:dragging
        bind:this={chart}
        bind:clientWidth={cw}
        role="slider"
        tabindex="0"
        aria-label="Date. Men in orbit are drawn above the axis, women below."
        aria-valuemin={1961}
        aria-valuemax={new Date(END).getUTCFullYear()}
        aria-valuenow={new Date(t).getUTCFullYear()}
        aria-valuetext="{fmtDate(new Date(t))}: {women.length} women, {men} men in space"
        onpointerdown={(e) => {
          dragging = true;
          chart.setPointerCapture(e.pointerId);
          scrub(e);
        }}
        onpointermove={(e) => dragging && scrub(e)}
        onpointerup={() => (dragging = false)}
        onpointercancel={() => (dragging = false)}
        onkeydown={onkey}
      >
        <svg width={cw} height={CH + 20} aria-hidden="true">
          <g transform="translate({x(eras[0].a)} 0) scale({(cw * DAY) / (to.current - from.current)} 1)">
            <path d={paths.men} fill={BLUE} />
            <path d={paths.women} fill={PINK} />
          </g>
          <line x1="0" x2={cw} y1={paths.axis} y2={paths.axis} class="axis" />
          {#each ticks as y (y)}
            {@const tx = x(Date.UTC(y, 0, 1))}
            <text x={tx} y={CH + 15} text-anchor={tx < 14 ? 'start' : tx > cw - 14 ? 'end' : 'middle'}>{y}</text>
          {/each}
          {#each moments as m (m.moment.flight)}
            {@const mx = x(m.launch)}
            {#if mx >= 0 && mx <= cw}<path d="M{mx} {paths.axis - 4.5}l4.5 4.5-4.5 4.5-4.5-4.5z" fill={GOLD} stroke="#0a0d18" stroke-width="1.5" />{/if}
          {/each}
          <line x1={x(t)} x2={x(t)} y1="0" y2={CH} class="head" />
          <circle cx={x(t)} cy={paths.axis} r="5.5" fill="#fff" stroke="#0a0d18" stroke-width="2" />
        </svg>
        <span class="side men">Men</span>
        <span class="side women">Women</span>
      </div>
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
              {#if p.who}<span class="name">{p.who}</span>{/if}
              <span class="what" class:lead={!p.who}>{p.what}</span>
              <span class="sub">{s.moment.sub}</span>
            </span>
          </a>
        {:else}
          <p class="kicker">Today</p>
          <h2>In space now</h2>
          <ul class="crew">
            {#each data.stays.filter((q) => q.ongoing).sort((a, b) => a.person.sex.localeCompare(b.person.sex) || a.start - b.start) as q (q.person.id)}
              <li style:--c={q.person.sex === 'F' ? PINK : BLUE}>
                <a href={q.person.wiki} target="_blank" rel="noopener">{q.person.name}</a>
                <span>{data.nationByCode.get(q.person.nationality[0])?.name} · day {Math.floor(q.days) + 1}</span>
              </li>
            {/each}
          </ul>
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
  .counts {
    display: flex;
    gap: 16px;
    margin-top: 6px;
    color: var(--ink-2);
  }
  .counts span::before,
  .crew li::before {
    content: '';
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 7px;
    border-radius: 50%;
    background: var(--c);
  }
  .counts b {
    color: var(--ink);
    font-weight: 600;
  }
  .names {
    list-style: none;
    margin: 10px 0 0;
    padding: 0;
    font-size: 0.88rem;
    line-height: 1.5;
  }
  .deck {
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
  .play {
    flex: none;
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border: 0;
    border-radius: 50%;
    background: var(--ink);
    color: #0a0d18;
  }
  .play:hover {
    background: var(--gold);
  }
  .eras {
    display: flex;
    gap: 2px;
  }
  .eras button {
    flex: none;
    height: 34px;
    padding: 0 12px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ink-2);
    font-size: 0.86rem;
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
  .play:focus-visible,
  .eras button:focus-visible,
  .chart:focus-visible,
  .card:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 2px;
  }
  .chart {
    position: relative;
    cursor: ew-resize;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
    border-radius: 4px;
    overflow: hidden;
  }
  .chart svg {
    display: block;
  }
  .chart text {
    fill: var(--ink-2);
    font-family: var(--font-mono);
    font-size: 11px;
  }
  .axis {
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
  .side.men {
    top: 2px;
  }
  .side.women {
    bottom: 20px;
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
  .text span {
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
  .crew {
    list-style: none;
    margin: 8px 0 0;
    padding: 0;
  }
  .crew li {
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
  }
  .crew a {
    color: var(--ink);
    font-weight: 500;
  }
  .crew a:hover {
    color: var(--gold);
  }
  .crew span {
    display: block;
    margin-left: 16px;
    font-size: 0.82rem;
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
    .counts {
      flex-direction: column;
      gap: 0;
      margin-top: 3px;
      font-size: 0.88rem;
    }
    .names {
      margin-top: 5px;
      font-size: 0.74rem;
      line-height: 1.4;
      color: var(--ink-2);
      max-width: 34vw;
    }
    .deck {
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
