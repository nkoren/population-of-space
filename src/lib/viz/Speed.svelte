<script lang="ts">
  /** Picks how fast a timeline plays. */
  import { still } from '$lib/data/time';
  import { SPEEDS, speed } from './speed.svelte';

  /** `onpick` hears of a new speed once it is set, so that what is playing can take it up. */
  let { onpick }: { onpick?: () => void } = $props();
</script>

{#if !still}
  <select bind:value={() => speed.rate, (v) => ((speed.rate = v), onpick?.())} aria-label="Playback speed" title="Playback speed">
    {#each SPEEDS as s (s.rate)}<option value={s.rate} aria-label={s.name}>{s.label}</option>{/each}
  </select>
{/if}

<style>
  select {
    flex: none;
    appearance: none;
    width: 44px;
    height: 36px;
    padding: 0;
    text-align: center;
    text-align-last: center;
    font-size: 0.86rem;
    cursor: pointer;
  }
  select:hover {
    border-color: var(--gold);
  }
  select:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 2px;
  }
  option {
    background: #0a0d18;
  }
  @media (max-width: 900px) {
    /* Below 16px, iPhones zoom in on it. */
    select {
      font-size: 16px;
    }
  }
</style>
