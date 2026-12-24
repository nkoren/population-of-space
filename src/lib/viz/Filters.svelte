<script lang="ts">
  /** Every value of every breakdown, to keep only some of them. Opens over the page; the figure behind updates as you choose. */
  import { DIMENSIONS, UNKNOWN, orderOf, type Dimension } from '$lib/data/dimensions';
  import type { Filter } from '$lib/data/lens';
  import { orbital } from '$lib/data/time';
  import type { Dataset } from '$lib/data/types';
  import { fmtInt } from '$lib/format';
  import Flag from './Flag.svelte';

  interface Props {
    ds: Dataset;
    filter: Filter;
    /** Count suborbital flyers too. */
    suborbital: boolean;
    /** How many people the present choice leaves. */
    people: number;
    onpick: (dimension: string, key: string) => void;
    onclear: () => void;
  }
  let { ds, filter, suborbital, people, onpick, onclear }: Props = $props();
  let dialog: HTMLDialogElement;
  export const open = () => dialog.showModal();

  /** Values with the number of people who have each: nations by that number, the rest in their own order. */
  const values = (d: Dimension) => {
    const n = new Map<string, Set<string>>();
    const far = new Map<string, Set<string>>();
    for (const s of ds.stays)
      for (const m of orbital(s) ? [n, far] : [n]) (m.get(d.key(s)) ?? m.set(d.key(s), new Set()).get(d.key(s))!).add(s.person.id);
    const order = orderOf(d, ds);
    // Choosing a value that only suborbital flyers have brings them in, so it always counts them.
    const list = [...n].map(([key, who]) => ({ key, label: d.labelOf(key, ds), n: ((!suborbital && far.get(key)) || who).size }));
    if (d.id === 'nationality') return list.sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
    return list.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  };
  const groups = $derived(DIMENSIONS.filter((d) => d.id !== 'none').map((d) => ({ d, list: values(d) })));
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} aria-label="Filter" onclick={(e) => e.target === dialog && dialog.close()}>
  <div class="sheet">
    <header>
      <h2>Filter</h2>
      <button class="btn" onclick={onclear} disabled={!Object.values(filter).some((k) => k.length)}>Clear all</button>
      <button class="btn primary" onclick={() => dialog.close()}>Show {fmtInt(people)} {people === 1 ? 'person' : 'people'}</button>
    </header>
    {#each groups as g (g.d.id)}
      <fieldset>
        <legend>{g.d.label}</legend>
        <div class="chips">
          {#each g.list as v (v.key)}
            {@const on = !!filter[g.d.id]?.includes(v.key)}
            <button class:on aria-pressed={on} onclick={() => onpick(g.d.id, v.key)}>
              {#if (g.d.id === 'nationality' || g.d.id === 'launchNation') && v.key !== UNKNOWN}<Flag code={v.key} w={20} />{/if}
              {v.label} <span>{fmtInt(v.n)}</span>
            </button>
          {/each}
        </div>
      </fieldset>
    {/each}
  </div>
</dialog>

<style>
  dialog {
    width: min(860px, calc(100vw - 48px));
    max-height: min(760px, calc(100dvh - 80px));
    padding: 0;
    border: 1px solid var(--line-strong);
    border-radius: 18px;
    background: #0b0f1c;
    color: var(--ink);
    box-shadow: 0 30px 90px rgba(0, 0, 0, 0.7);
  }
  dialog::backdrop {
    background: rgba(4, 6, 13, 0.6);
  }
  .sheet {
    padding: 0 26px 26px;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 -26px;
    padding: 16px 26px 12px;
    background: linear-gradient(180deg, #0b0f1c 82%, rgba(11, 15, 28, 0));
  }
  h2 {
    margin: 0 auto 0 0;
    font-size: 1.9rem;
  }
  .btn:disabled {
    opacity: 0.4;
    cursor: default;
  }
  fieldset {
    margin: 0 0 18px;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 7px;
    padding: 0;
    font-size: 0.86rem;
    color: var(--ink-2);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chips button {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 33px;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: 17px;
    background: none;
    font-size: 0.86rem;
  }
  .chips button:hover {
    border-color: var(--ink-2);
  }
  .chips button.on {
    border-color: var(--ink);
    background: var(--ink);
    color: #0a0d18;
  }
  .chips span {
    font-size: 0.78rem;
    font-variant-numeric: tabular-nums;
    color: var(--ink-3);
  }
  .chips .on span {
    color: rgba(10, 13, 24, 0.66);
  }
  button:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 2px;
  }
  @media (max-width: 700px) {
    dialog {
      width: 100vw;
      max-width: none;
      max-height: 82dvh;
      margin: auto 0 0;
      border-width: 1px 0 0;
      border-radius: 18px 18px 0 0;
    }
    .sheet {
      padding: 0 20px 30px;
    }
    header {
      margin: 0 -20px;
      padding: 14px 20px 10px;
    }
    .chips button {
      height: 38px;
    }
  }
</style>
