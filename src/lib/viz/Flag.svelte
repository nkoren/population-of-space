<script lang="ts">
  /** A small flag from the shared sprite, or from its own SVG if the sprite lacks it. Decorative. */
  import { img } from '$lib/eras';
  import { FLAG_COLS } from './flags.gen';
  import { FLAG_ROWS, SPRITE, flagIndex } from './flags';
  let { code, w = 24 }: { code: string; w?: number } = $props();
  const i = $derived(flagIndex(code));
  const bg = $derived(
    i < 0
      ? `url(${img(`flags/${code.toLowerCase()}.svg`)}) center / cover`
      : `url(${SPRITE}) ${((i % FLAG_COLS) / (FLAG_COLS - 1)) * 100}% ${(Math.floor(i / FLAG_COLS) / (FLAG_ROWS - 1)) * 100}% / ${FLAG_COLS * 100}% ${FLAG_ROWS * 100}%`,
  );
</script>

<span class="flag" style:width="{w}px" style:height="{Math.round((w * 2) / 3)}px" style:background={bg} aria-hidden="true"></span>

<style>
  .flag {
    display: inline-block;
    flex: none;
    border-radius: 2px;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14);
    vertical-align: middle;
  }
</style>
