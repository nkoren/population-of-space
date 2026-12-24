<script lang="ts">
  // Story: nations in space. Curated content (moments and photographs) lives in $lib/data/nations.ts;
  // everything else on the page is computed from the dataset.
  import { lensFor } from '$lib/data/lens';
  import { NATION_BACKDROPS, NATION_MOMENTS } from '$lib/data/nations';
  import { orbital, spans } from '$lib/data/time';
  import type { Dataset } from '$lib/data/types';
  import { fmtDate, fmtInt } from '$lib/format';
  import Compare from '$lib/viz/Compare.svelte';
  import Flag from '$lib/viz/Flag.svelte';
  import Flows from '$lib/viz/Flows.svelte';
  import Globe from '$lib/viz/Globe.svelte';
  import Key from '$lib/viz/Key.svelte';
  import Presence from '$lib/viz/Presence.svelte';
  import Pyramid from '$lib/viz/Pyramid.svelte';
  import Share from '$lib/viz/Share.svelte';
  import TimeMachine, { type Scene } from '$lib/viz/TimeMachine.svelte';
  import WorldMap from '$lib/viz/WorldMap.svelte';
  import type { Moment } from '$lib/data/story';
  import Aboard from './Aboard.svelte';
  import Story from './Story.svelte';

  let { ds }: { ds: Dataset } = $props();
  // svelte-ignore state_referenced_locally
  const data = ds;
  const lens = lensFor(data, 'nationality');
  const rocket = lensFor(data, 'launchNation');
  const name = (c: string) => data.nationByCode.get(c)?.name ?? c;

  const byNation = new Map<string, typeof data.stays>();
  for (const s of data.stays) {
    const c = lens.raw(s);
    (byNation.get(c) ?? byNation.set(c, []).get(c)!).push(s);
  }
  // Nations in orbit at this moment, longest unbroken run first.
  const present = [...byNation]
    .flatMap(([code, stays]) => {
      const last = spans(stays.filter(orbital), data.dataEnd).pop();
      return last?.on ? [{ code, stays, since: last.from }] : [];
    })
    .sort((a, b) => a.since - b.since || b.stays.length - a.stays.length)
    .slice(0, 5)
    .map(({ code, stays }) => ({
      key: code,
      label: name(code),
      some: `someone from ${name(code)}`,
      none: `nobody from ${name(code)}`,
      one: `one person from ${name(code)}`,
      color: lens.cat(lens.key(stays[0])).color,
      flag: code,
      stays,
    }));

  // Counts of people leave out suborbital flights until the reader asks for them. The map also adds
  // up time, which takes them in.
  let suborbital = $state(false);
  let mapped = $state<boolean | null>(null);
  let sizing = $state<'people' | 'days'>('people');
  const hops = $derived(mapped ?? sizing === 'days');
  const reached = data.stays.filter(orbital);
  const shown = $derived(suborbital ? data.stays : reached);

  // Land lights up on the globe as nations get their first person into space.
  const firsts = [...byNation].map(([code, stays]) => ({ code, t: stays[0].start })).sort((a, b) => a.t - b.t);
  const flownBy = firsts.map((_, i) => new Set(firsts.slice(0, i + 1).map((f) => f.code)));
  const nobody = new Set<string>();
  const flown = (t: number) => flownBy[firsts.filter((f) => f.t <= t).length - 1] ?? nobody;
  const tally = (stays: typeof data.stays) => {
    const n = new Map<string, number>();
    for (const s of stays) n.set(lens.raw(s), (n.get(lens.raw(s)) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]);
  };
  const up = data.stays.filter((s) => s.ongoing);
  // Only three nations have had enough people up, for long enough, to have a pyramid of their own.
  const LARGE = ['US', 'RU', 'CN'];
  const populations = [
    { key: 'all', label: 'Everyone', stays: data.stays },
    ...LARGE.map((c) => ({ key: c, label: name(c), stays: byNation.get(c) ?? [] })),
    { key: 'rest', label: 'All others', stays: data.stays.filter((s) => !LARGE.includes(lens.raw(s))) },
  ];
  // The map's legend: hover to pick out one launcher, click to keep it.
  let lit = $state<string | null>(null);
  let kept = $state<string | null>(null);
  const flagsOf = (m: Moment) => m.flags ?? (m.nation ? [m.nation] : []);
</script>

<Story {ds} photos={NATION_BACKDROPS} moments={NATION_MOMENTS} by="nationality">
  {#snippet title()}
    <h1>Nations in space</h1>
    <p>People from <b>{fmtInt(new Set(reached.map(lens.raw)).size)}</b> nations have reached orbit, as of {fmtDate(new Date(ds.dataEnd))}.</p>
  {/snippet}
  {#snippet hero()}
    <Presence {ds} title="How long each nation now in orbit has been there without a break" rows={present} />
  {/snippet}
  {#snippet machine(onera: (id: string) => void)}
    <TimeMachine {ds} {lens} moments={NATION_MOMENTS} {onera}>
      {#snippet scene(now: Scene)}<Globe {ds} stays={ds.stays} t={now.t} {lens} flags flown={flown(now.t)} face={now.moment?.nation ?? null} />{/snippet}
      {#snippet readout(now: Scene)}
        {@const n = tally(now.aboard)}
        <p class="counts"><b>{n.length}</b> {n.length === 1 ? 'nation' : 'nations'} <b>{now.aboard.length}</b> {now.aboard.length === 1 ? 'person' : 'people'}</p>
        <ul class="names">{#each n as [c, k] (c)}<li><Flag code={c} w={20} />&ensp;{name(c)} {k}</li>{/each}</ul>
      {/snippet}
      {#snippet lead(m: Moment)}<span class="flags">{#each flagsOf(m) as c (c)}<Flag code={c} w={flagsOf(m).length > 3 ? 36 : 54} />{/each}</span>{/snippet}
      {#snippet today()}<Aboard {ds} stays={up} {lens} />{/snippet}
    </TimeMachine>
  {/snippet}
  {#snippet after()}
    <section>
      <h2>Everyone, at home</h2>
      <p class="lede">One dot per person, coloured by whose rocket first took them up.</p>
      <div class="key"><Key lens={rocket} picked={kept ? [kept] : []} bind:highlight={lit} onpick={(k) => (kept = kept === k ? null : k)} /><label class="check"><input type="checkbox" bind:checked={() => hops, (v) => (mapped = v)} /> Suborbital flights</label></div>
      <WorldMap {ds} stays={ds.stays} suborbital={hops} bind:sizing lens={rocket} highlight={lit ?? kept} />
    </section>
    <section>
      <h2>First flights</h2>
      <p class="lede">{suborbital ? 'Each nation’s first person in space, and every period in orbit since. Rings are suborbital flights.' : 'Each nation’s first person in orbit, and every period there since.'}</p>
      <label class="check alone"><input type="checkbox" bind:checked={suborbital} /> Suborbital flights</label>
      <Compare {ds} stays={shown} {lens} />
    </section>
    <section>
      <h2>Whose rocket</h2>
      <p class="lede">Seats by the traveller’s nationality, left, and the nation that launched them, right.</p>
      <label class="check alone"><input type="checkbox" bind:checked={suborbital} /> Suborbital flights</label>
      <Flows {ds} stays={shown} />
    </section>
    <section>
      <h2>Share by year</h2>
      <p class="lede">Each nation’s percentage of the year’s total. Select one to see it on its own.</p>
      <Share {ds} stays={ds.stays} {lens} />
    </section>
    <section>
      <h2>Age and sex</h2>
      <p class="lede">The average population of space in each decade, by age on the day. Select a nation to see its own.</p>
      <Pyramid {ds} stays={ds.stays} groups={populations} />
    </section>
  {/snippet}
  {#snippet notes()}
    Nationality is primary citizenship. Soviet cosmonauts are listed under the successor state the dataset gives them:
    Russia, Ukraine or Belarus. Occupancy clocks and strips count orbital and lunar flights, not suborbital ones. The
    shortest are drawn at a minimum width. Population pyramids average the people in space at every moment of a decade, so a long stay counts for more than a short one. On the globe, each orbit round the Earth has its real tilt, and suborbital
    flights rise from their launch sites. Distances are not to scale.
  {/snippet}
</Story>

<style>
  .flags {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    margin-bottom: 12px;
  }
  .key {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 20px;
    margin-bottom: 12px;
  }
</style>
