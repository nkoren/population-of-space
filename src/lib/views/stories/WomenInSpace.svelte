<script lang="ts">
  // Story: women in space. A sequence of linked, interactive views of one breakdown of the data.
  // Curated content (moments and photographs) lives in $lib/data/women.ts.
  import { lensFor } from '$lib/data/lens';
  import { orbital } from '$lib/data/time';
  import type { Dataset, Stay } from '$lib/data/types';
  import { WOMEN_BACKDROPS, WOMEN_IN_SPACE_MOMENTS } from '$lib/data/women';
  import { fmtDate, fmtInt } from '$lib/format';
  import Compare from '$lib/viz/Compare.svelte';
  import Globe from '$lib/viz/Globe.svelte';
  import People from '$lib/viz/People.svelte';
  import Presence from '$lib/viz/Presence.svelte';
  import Pyramid from '$lib/viz/Pyramid.svelte';
  import Share from '$lib/viz/Share.svelte';
  import TimeMachine, { type Scene } from '$lib/viz/TimeMachine.svelte';
  import Aboard from './Aboard.svelte';
  import Story from './Story.svelte';

  let { ds }: { ds: Dataset } = $props();
  // svelte-ignore state_referenced_locally
  const lens = lensFor(ds, 'sex');
  const [F, M] = [lens.cat('F'), lens.cat('M')];
  const of = (sex: string) => ds.stays.filter((s) => s.person.sex === sex);
  // svelte-ignore state_referenced_locally
  const [women, men] = [of('F'), of('M')];
  // svelte-ignore state_referenced_locally
  const reached = ds.stays.filter(orbital);
  const heads = (stays: Stay[]) => new Set(stays.map((s) => s.person.id)).size;
  // Counts of people leave out suborbital flights until the reader asks for them.
  let suborbital = $state(false);
  const shown = $derived(suborbital ? ds.stays : reached);
  const flyers = $derived(shown.filter((s) => s.person.sex === 'F'));
  // svelte-ignore state_referenced_locally
  const up = ds.stays.filter((s) => s.ongoing);

  let everyone = $state(false);
</script>

<Story {ds} photos={WOMEN_BACKDROPS} moments={WOMEN_IN_SPACE_MOMENTS} by="sex">
  {#snippet title()}
    <h1>Women in space</h1>
    <p><b>{fmtInt(heads(reached.filter((s) => s.person.sex === 'F')))}</b> of the <b>{fmtInt(heads(reached))}</b> people who have reached orbit, as of {fmtDate(new Date(ds.dataEnd))}.</p>
  {/snippet}
  {#snippet hero()}
    <Presence
      {ds}
      title="Time since orbit was last empty of women and of men"
      rows={[
        { key: 'F', label: 'Women', some: 'women', none: 'no women', one: 'one woman', color: F.color, stays: women },
        { key: 'M', label: 'Men', some: 'men', none: 'no men', one: 'one man', color: M.color, stays: men },
      ]}
    />
  {/snippet}
  {#snippet machine(onera: (id: string) => void)}
    <TimeMachine {ds} {lens} moments={WOMEN_IN_SPACE_MOMENTS} {onera}>
      {#snippet scene(now: Scene)}<Globe {ds} stays={ds.stays} t={now.t} {lens} />{/snippet}
      {#snippet readout(now: Scene)}
        {@const f = now.aboard.filter((s) => s.person.sex === 'F')}
        <p class="counts"><b style:--c={F.color}>{f.length}</b> {f.length === 1 ? 'woman' : 'women'} <b style:--c={M.color}>{now.aboard.length - f.length}</b> {now.aboard.length - f.length === 1 ? 'man' : 'men'}</p>
        <ul class="names">{#each f.slice(0, 6) as s (s.person.id)}<li>{s.person.name}</li>{/each}{#if f.length > 6}<li>and {f.length - 6} more</li>{/if}</ul>
      {/snippet}
      {#snippet today()}<Aboard {ds} stays={up} {lens} />{/snippet}
    </TimeMachine>
  {/snippet}
  {#snippet after()}
    <section>
      <h2>Every woman who has {suborbital ? 'flown' : 'reached orbit'}</h2>
      <p class="lede">{fmtInt(heads(flyers))} people from {fmtInt(new Set(flyers.map((s) => s.person.nationality[0])).size)} nations. Select a dot for details.</p>
      <People {ds} stays={everyone ? ds.stays : women} {suborbital} {lens} groupBy={lensFor(ds, 'nationality')} noun={everyone ? 'people' : 'women'}>
        {#snippet extra()}<label class="check"><input type="checkbox" bind:checked={suborbital} /> Suborbital flights</label>
          <label class="check"><input type="checkbox" bind:checked={everyone} /> Add men for scale</label>{/snippet}
      </People>
    </section>
    <section>
      <h2>Share by year</h2>
      <p class="lede">Women as a percentage of each year’s total.</p>
      <Share {ds} stays={ds.stays} {lens} focus="F" legend={false} />
    </section>
    <section>
      <h2>Age and sex</h2>
      <p class="lede">The average population of space in each decade, by age on the day.</p>
      <Pyramid {ds} stays={ds.stays} />
    </section>
    <section>
      <h2>By nationality</h2>
      <p class="lede">Women as a percentage of each nation’s total time in space.</p>
      <label class="check alone"><input type="checkbox" bind:checked={suborbital} /> Suborbital flights</label>
      <Compare {ds} stays={shown} lens={lensFor(ds, 'nationality')} split="sex" focus="F" sort="days" limit={16} />
    </section>
  {/snippet}
  {#snippet notes()}
    Occupancy clocks and strips count orbital and lunar flights, not suborbital ones. The shortest are drawn at a minimum
    width. Population pyramids average the people in space at every moment of a decade, so a long stay counts for more than a short one. Sex is as recorded in the dataset; nationality is primary citizenship. On the globe, each orbit round the
    Earth has its real tilt, and suborbital flights rise from their launch sites. Distances are not to scale.
  {/snippet}
</Story>
