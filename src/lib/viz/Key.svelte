<script lang="ts">
  /**
   * The legend, and a control: hover a category to pick it out in the figure, click to keep only
   * that one, click more to add them.
   */
  import type { Lens } from '$lib/data/lens';
  import { fmtInt } from '$lib/format';
  import Flag from './Flag.svelte';

  interface Props {
    lens: Lens;
    /** Keys kept; none means everything is. */
    picked?: string[];
    /** How many of each there are. A category not listed is left out unless it is picked. */
    counts?: Map<string, number> | null;
    highlight?: string | null;
    onpick?: (key: string) => void;
    label?: string;
  }
  let { lens, picked = [], counts = null, highlight = $bindable(null), onpick, label = 'Legend' }: Props = $props();
  const list = $derived(lens.cats.filter((c) => !counts || counts.has(c.key) || picked.includes(c.key)));
</script>

{#if lens.cats.length > 1}
  <div class="key" role="group" aria-label={label}>
    {#each list as c (c.key)}
      <button
        class:on={picked.includes(c.key)}
        class:off={picked.length > 0 && !picked.includes(c.key)}
        class:lit={highlight === c.key}
        disabled={!onpick}
        aria-pressed={onpick ? picked.includes(c.key) : undefined}
        onclick={() => onpick?.(c.key)}
        onpointerenter={() => (highlight = c.key)}
        onpointerleave={() => (highlight = null)}
        onfocus={(e) => e.currentTarget.matches(':focus-visible') && (highlight = c.key)}
        onblur={() => (highlight = null)}
      >
        <i style:background={c.color}></i>
        {#if lens.id === 'nationality' && c.key.length === 2}<Flag code={c.key} w={18} />{/if}
        {c.label}
        {#if counts}<span>{fmtInt(counts.get(c.key) ?? 0)}</span>{/if}
      </button>
    {/each}
  </div>
{/if}

<style>
  .key {
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
    margin-left: -8px;
  }
  button {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 32px;
    padding: 0 8px;
    border: 1px solid transparent;
    border-radius: 16px;
    background: none;
    color: var(--ink);
    font-size: 0.86rem;
    white-space: nowrap;
    transition: background 0.15s, opacity 0.15s;
  }
  button:disabled {
    color: var(--ink);
    cursor: default;
  }
  button:hover,
  button.lit {
    background: var(--bg-muted);
  }
  button.on {
    border-color: var(--line-strong);
    background: rgba(255, 255, 255, 0.12);
  }
  button.off {
    opacity: 0.5;
  }
  button:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 1px;
  }
  i {
    flex: none;
    width: 11px;
    height: 11px;
    border-radius: 50%;
  }
  span {
    color: var(--ink-2);
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
  }
  @media (max-width: 700px) {
    .key {
      flex-wrap: nowrap;
      overflow-x: auto;
      scrollbar-width: none;
      margin: 0 calc(-1 * var(--gutter));
      padding: 0 calc(var(--gutter) - 11px);
    }
    button {
      flex: none;
      height: 36px;
      padding: 0 11px;
    }
  }
</style>
