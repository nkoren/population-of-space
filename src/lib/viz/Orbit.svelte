<script lang="ts">
  /** One instant: everyone in space around a globe, who they are, and the timeline that sets the date. */
  import type { Lens } from '$lib/data/lens';
  import { DAY } from '$lib/data/load';
  import { ageAt } from '$lib/data/people';
  import { T0, YEAR, aboardAt, whereAt } from '$lib/data/time';
  import type { Dataset, Stay } from '$lib/data/types';
  import { fmtDate } from '$lib/format';
  import Deck from './Deck.svelte';
  import Flag from './Flag.svelte';
  import Globe from './Globe.svelte';
  import Speed from './Speed.svelte';
  import { PLAY, speed } from './speed.svelte';
  import { Travel } from './travel.svelte';

  interface Props {
    ds: Dataset;
    stays: Stay[];
    lens: Lens;
    t: number;
    from: number;
    to: number;
    marks?: number[];
    highlight?: string | null;
    /** Of the globe's box. */
    height?: number;
  }
  let { ds, stays, lens, t = $bindable(), from, to, marks = [], highlight = null, height }: Props = $props();

  // A date outside the years on show moves to the nearest end of them.
  const at = $derived(Math.max(from, Math.min(to, t)));
  const aboard = $derived(aboardAt(stays, at));
  const crafts = $derived.by(() => {
    const by = new Map<string, { name: string; crew: Stay[] }>();
    for (const s of aboard) {
      const place = ds.destById.get(whereAt(s, at));
      // Only stations have an orbit of their own in the data.
      const craft = place?.inclination === undefined ? s.up : place;
      (by.get(craft.id) ?? by.set(craft.id, { name: craft.name, crew: [] }).get(craft.id)!).crew.push(s);
    }
    for (const c of by.values()) c.crew.sort((a, b) => lens.rank(lens.key(a)) - lens.rank(lens.key(b)) || a.start - b.start);
    return [...by.values()].sort((a, b) => b.crew.length - a.crew.length);
  });

  const clock = new Travel(
    () => at,
    (v) => (t = v),
  );
  $effect(() => () => clock.stop());
  /** Years per second. At 1× the whole span takes under a minute, whatever its length. */
  const top = () => Math.max(0.12, Math.min(PLAY, (to - from) / YEAR / 45)) * speed.rate;
  function play() {
    if (clock.playing) return clock.pause();
    if (at >= to - DAY) clock.set(from);
    clock.to(to, { top: top(), play: true });
  }
  const iso = (v: number) => new Date(v).toISOString().slice(0, 10);
  /** To the next launch or landing. */
  const events = $derived([...new Set(stays.flatMap((s) => (s.ongoing ? [s.start] : [s.start, s.end])))].filter((v) => v >= from && v <= to).sort((a, b) => a - b));
  function step(d: 1 | -1) {
    // Pressed again on the way, it goes on from where the last press was heading.
    const now = clock.moving && !clock.playing ? clock.goal : at;
    clock.to((d > 0 ? events.find((v) => v > now + 1) : events.filter((v) => v < now - 1).pop()) ?? (d > 0 ? to : from));
  }
</script>

<div class="orbit" style:--tall={height ? `${height}px` : null}>
  <div class="view">
    <Globe {ds} {stays} t={at} {lens} {highlight} flags={lens.id === 'nationality'} />
    <div class="readout">
      <div class="date">{fmtDate(new Date(at))}</div>
      <p class:fast={clock.fast}><b>{aboard.length}</b> {aboard.length === 1 ? 'person' : 'people'} in space</p>
    </div>
  </div>
  <div class="aboard" class:fast={clock.fast} role="region" aria-label="In space on this date">
    {#each crafts as c (c.name)}
      <h3>{c.name} <span>{c.crew.length}</span></h3>
      <ul>
        {#each c.crew as s (s.person.id)}
          {@const age = ageAt(s.person, at)}
          <li class:dim={highlight !== null && highlight !== lens.key(s)}>
            <i style:background={lens.cat(lens.key(s)).color}></i>
            <Flag code={s.person.nationality[0]} w={21} />
            {#if s.person.wiki}<a href={s.person.wiki} target="_blank" rel="noopener">{s.person.name}</a>{:else}<b>{s.person.name}</b>{/if}
            <small>{age === null ? '' : `${Math.floor(age)} · `}day {Math.floor((at - s.start) / DAY) + 1}</small>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="none">Nobody on this date.</p>
    {/each}
  </div>
  <div class="console">
    <div class="bar">
      <button class="play" onclick={play} aria-label={clock.playing ? 'Pause' : 'Play from this date'}>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d={clock.playing ? 'M2 1h3.5v12H2zM8.5 1H12v12H8.5z' : 'M2.5 1l10 6-10 6z'} fill="currentColor" /></svg>
      </button>
      <button class="btn step" onclick={() => step(-1)} aria-label="Previous launch or landing">
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M9 2 4 7l5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <button class="btn step" onclick={() => step(1)} aria-label="Next launch or landing">
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="m5 2 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <Speed onpick={() => clock.pace(top())} />
      <input type="date" aria-label="Go to a date" min={iso(Math.max(T0, from))} max={iso(to)} value={iso(at)} onchange={(e) => e.currentTarget.value && clock.set(Math.max(from, Math.min(to, Date.parse(`${e.currentTarget.value}T12:00:00Z`))))} />
    </div>
    <Deck {lens} {stays} t={at} {from} {to} {marks} {highlight} height={96} onplay={play} onseek={(v) => clock.set(v)} />
  </div>
</div>

<style>
  .orbit {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 310px;
    gap: 14px 36px;
  }
  .view {
    position: relative;
    height: var(--tall, 430px);
  }
  .readout {
    position: absolute;
    left: 0;
    top: 0;
    pointer-events: none;
    text-shadow: 0 1px 8px rgba(4, 6, 13, 0.9);
  }
  .date {
    font-family: var(--font-display);
    font-size: 2.3rem;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }
  .readout p {
    margin: 4px 0 0;
    color: var(--ink-2);
  }
  .readout b {
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 1.7rem;
    color: var(--ink);
  }
  .readout p,
  .aboard {
    transition: opacity 0.25s;
  }
  .fast {
    opacity: 0;
  }
  .aboard {
    grid-row: 1 / span 2;
    grid-column: 2;
    max-height: calc(var(--tall, 430px) + 130px);
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--line-strong) transparent;
  }
  h3 {
    margin: 0 0 2px;
    font-size: 1.25rem;
  }
  ul + h3 {
    margin-top: 16px;
  }
  h3 span {
    color: var(--ink-2);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 9px;
    min-height: 32px;
    border-bottom: 1px solid var(--line);
    font-size: 0.9rem;
    transition: opacity 0.2s;
  }
  li.dim {
    opacity: 0.35;
  }
  li i {
    flex: none;
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }
  li a {
    color: var(--ink);
  }
  li a:hover {
    color: var(--gold);
  }
  li small {
    margin-left: auto;
    font-size: 0.8rem;
    white-space: nowrap;
    color: var(--ink-2);
  }
  .none {
    color: var(--ink-2);
  }
  .console {
    grid-column: 1;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 18px;
    align-items: center;
  }
  .bar {
    display: grid;
    grid-template-columns: repeat(4, auto);
    gap: 8px;
    align-items: center;
    justify-items: start;
  }
  .step {
    width: 36px;
    padding: 0;
    justify-content: center;
  }
  .bar input {
    grid-column: 1 / -1;
    width: 100%;
    height: 36px;
    padding: 0 8px;
    font-size: 0.86rem;
  }
  @media (max-width: 900px) {
    .orbit {
      grid-template-columns: minmax(0, 1fr);
    }
    .view {
      height: 300px;
      margin: 0 calc(-1 * var(--gutter));
    }
    .readout {
      left: var(--gutter);
    }
    .date {
      font-size: 1.7rem;
    }
    .console {
      order: 2;
      grid-template-columns: minmax(0, 1fr);
      gap: 10px;
    }
    .bar {
      display: flex;
    }
    .bar input {
      width: auto;
      margin-left: auto;
      font-size: 16px;
    }
    .aboard {
      grid-area: auto;
      order: 3;
      max-height: none;
    }
  }
</style>
