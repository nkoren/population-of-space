<script lang="ts">
  /** Everyone in space today, with the lens's own fact about each: age, nation, or days aboard. */
  import type { Lens } from '$lib/data/lens';
  import { DAY } from '$lib/data/load';
  import { ageAt } from '$lib/data/people';
  import type { Dataset, Stay } from '$lib/data/types';
  import Flag from '$lib/viz/Flag.svelte';

  let { ds, stays, lens }: { ds: Dataset; stays: Stay[]; lens: Lens } = $props();
  const list = $derived(
    [...stays]
      .map((s) => ({ s, age: ageAt(s.person, ds.dataEnd) }))
      .sort((a, b) => (lens.id === 'age' ? (b.age ?? 0) - (a.age ?? 0) : lens.rank(lens.key(a.s)) - lens.rank(lens.key(b.s)) || a.s.start - b.s.start)),
  );
</script>

<ul>
  {#each list as { s, age } (s.person.id)}
    <li>
      <i style:background={lens.cat(lens.key(s)).color}></i>
      <Flag code={s.person.nationality[0]} w={26} />
      <span>
        <b>{s.person.name}</b>
        <small>{ds.nationByCode.get(s.person.nationality[0])?.name}{age === null ? '' : `, ${Math.floor(age)}`} · day {Math.floor((ds.dataEnd - s.start) / DAY) + 1}</small>
      </span>
    </li>
  {/each}
</ul>

<style>
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 7px 0;
    border-bottom: 1px solid var(--line);
  }
  i {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }
  b,
  small {
    display: block;
    line-height: 1.35;
  }
  b {
    font-weight: 500;
  }
  small {
    font-size: 0.8rem;
    color: var(--ink-2);
  }
</style>
