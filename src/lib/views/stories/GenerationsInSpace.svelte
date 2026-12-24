<script lang="ts">
  // Story: generations in space. Curated content (moments and photographs) lives in
  // $lib/data/generations.ts; everything else on the page is computed from the dataset.
  import { GENERATION_BACKDROPS, GENERATION_MOMENTS } from '$lib/data/generations';
  import { lensFor } from '$lib/data/lens';
  import { ageAt, ageSpan } from '$lib/data/people';
  import type { Moment } from '$lib/data/story';
  import { orbital } from '$lib/data/time';
  import type { Dataset, Stay } from '$lib/data/types';
  import { fmtDate, fmtDec1, fmtInt } from '$lib/format';
  import AgeRange from '$lib/viz/AgeRange.svelte';
  import Compare from '$lib/viz/Compare.svelte';
  import Key from '$lib/viz/Key.svelte';
  import Lexis from '$lib/viz/Lexis.svelte';
  import People from '$lib/viz/People.svelte';
  import Presence from '$lib/viz/Presence.svelte';
  import Pyramid from '$lib/viz/Pyramid.svelte';
  import Share from '$lib/viz/Share.svelte';
  import TimeMachine, { type Scene } from '$lib/viz/TimeMachine.svelte';
  import Aboard from './Aboard.svelte';
  import Story from './Story.svelte';

  let { ds }: { ds: Dataset } = $props();
  // svelte-ignore state_referenced_locally
  const data = ds;
  const lens = lensFor(data, 'age');
  const dated = data.stays.filter((s) => s.age !== null);
  const ages = dated.map((s) => s.age!);
  const missing = new Set(data.stays.filter((s) => s.age === null).map((s) => s.person.id)).size;

  // A partly known birth date can straddle two bands. Such a flight is left out of the clocks.
  const sure = (s: Stay) => {
    const [a, b] = ageSpan(s.person, s.start)!;
    return Math.floor(a / 10) === Math.floor(b / 10) || a >= 60;
  };
  const unsure = dated.filter((s) => s.up.destination !== 'suborbital' && !sure(s));
  const BANDS: Record<string, string> = { 'under-30': 'under 30', '30s': 'in their 30s', '40s': 'in their 40s', '50s': 'in their 50s', '60-plus': '60 or over' };
  const rows = Object.entries(BANDS).map(([key, aged]) => ({
    key,
    label: lens.cat(key).label,
    some: `someone ${aged} at launch`,
    none: `nobody ${aged} at launch`,
    one: `one person ${aged} at launch`,
    color: lens.cat(key).color,
    stays: dated.filter((s) => lens.key(s) === key && sure(s)),
  }));

  const mean = (stays: Stay[], t: number) => {
    const list = stays.flatMap((s) => ageAt(s.person, t) ?? []);
    return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
  };
  const up = data.stays.filter((s) => s.ongoing);
  // The legend of the dots: hover to pick out one age group, click to keep it.
  let lit = $state<string | null>(null);
  let kept = $state<string | null>(null);
  // Counts of people leave out suborbital flights until the reader asks for them.
  let suborbital = $state(false);
  const agesOf = (m: Moment) => (m.ages ?? []).flatMap((id) => data.stays.find((s) => s.person.id === id && s.up.id === m.flight)?.age ?? []);
</script>

<Story {ds} photos={GENERATION_BACKDROPS} moments={GENERATION_MOMENTS} by="age">
  {#snippet title()}
    <h1>Generations in space</h1>
    <p>Ages at launch run from <b>{Math.floor(Math.min(...ages))}</b> to <b>{Math.floor(Math.max(...ages))}</b>, as of {fmtDate(new Date(ds.dataEnd))}.</p>
  {/snippet}
  {#snippet hero()}
    <Presence {ds} title="Time since orbit was last empty of each age group, by age at launch" {rows} />
  {/snippet}
  {#snippet machine(onera: (id: string) => void)}
    <TimeMachine {ds} {lens} moments={GENERATION_MOMENTS} {onera}>
      {#snippet scene(now: Scene)}<Lexis {ds} stays={ds.stays} {lens} from={now.from} to={now.to} t={now.t} stage />{/snippet}
      {#snippet readout(now: Scene)}
        {@const m = mean(now.aboard, now.t)}
        <p class="counts"><b>{now.aboard.length}</b> {now.aboard.length === 1 ? 'person' : 'people'}{#if m !== null} <b>{fmtDec1(m)}</b> average age{/if}</p>
      {/snippet}
      {#snippet lead(m: Moment)}<span class="ages">{#each agesOf(m) as a, i (i)}{#if i}<small>and</small>{/if}{Math.floor(a)}{/each}</span>{/snippet}
      {#snippet today()}<Aboard {ds} stays={up} {lens} />{/snippet}
    </TimeMachine>
  {/snippet}
  {#snippet after()}
    <section>
      <h2>Everyone, by age</h2>
      <p class="lede">Age at first flight. Select a dot for details.</p>
      <div class="key"><Key {lens} bind:highlight={lit} onpick={(k) => (kept = kept === k ? null : k)} picked={kept ? [kept] : []} label="Age at first flight" /></div>
      <People {ds} stays={ds.stays} {suborbital} {lens} mode="age" groupBy={lensFor(ds, 'birthDecade')} highlight={lit ?? kept}>
        {#snippet extra()}<label class="check"><input type="checkbox" bind:checked={suborbital} /> Suborbital flights</label>{/snippet}
      </People>
    </section>
    <section>
      <h2>Year by year</h2>
      <p class="lede">Ages at launch of everyone who flew each year.</p>
      <AgeRange {ds} stays={ds.stays} {lens} />
    </section>
    <section>
      <h2>Age and sex</h2>
      <p class="lede">The average population of space in each decade, by age on the day.</p>
      <Pyramid {ds} stays={ds.stays} />
    </section>
    <section>
      <h2>Share by year</h2>
      <p class="lede">Each age group’s percentage of the year’s total. Select one to see it on its own.</p>
      <Share {ds} stays={dated} lens={lens} />
    </section>
    <section>
      <h2>By nationality</h2>
      <p class="lede">Time in space, divided by age at launch.</p>
      <label class="check alone"><input type="checkbox" bind:checked={suborbital} /> Suborbital flights</label>
      <Compare {ds} stays={suborbital ? dated : dated.filter(orbital)} lens={lensFor(ds, 'nationality')} split="age" sort="days" limit={16} />
    </section>
  {/snippet}
  {#snippet notes()}
    Age groups are by age at launch, except in the population pyramids, which go by age on the day. Population pyramids average the people in space at every moment of a decade, so a long stay counts for more than a short one. {fmtInt(missing)} people, all but a few of them suborbital passengers, have no published
    birth date and are left out of figures about age. {#each unsure as s (s.start + s.person.id)}{s.person.name} ({s.up.name}) has only a birth
    year on record and was {Math.floor(ageSpan(s.person, s.start)![0])} or {Math.floor(ageSpan(s.person, s.start)![1])}, so the clocks do not count that flight. {/each}Occupancy clocks and strips count orbital and
    lunar flights only. The shortest are drawn at a minimum width.
  {/snippet}
</Story>

<style>
  .key {
    margin-bottom: 14px;
  }
  .ages {
    display: flex;
    align-items: baseline;
    gap: 0.16em;
    margin: -6px 0 4px;
    font-family: var(--font-display);
    font-size: 4.6rem;
    line-height: 0.95;
  }
  .ages small {
    font-family: var(--font-body);
    font-size: 0.95rem;
    color: var(--ink-2);
  }
  @media (max-width: 899px) {
    .ages {
      font-size: 3.4rem;
    }
  }
</style>
