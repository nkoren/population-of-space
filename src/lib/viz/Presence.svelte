<script lang="ts" module>
  import type { Stay } from '$lib/data/types';
  export interface PresenceRow {
    key: string;
    /** "Women" */
    label: string;
    /** "women": after "with" in a period that has them */
    some: string;
    /** "no women": the same in a gap */
    none: string;
    /** "one woman": after "at least" */
    one: string;
    color: string;
    flag?: string;
    stays: Stay[];
  }
</script>

<script lang="ts">
  /**
   * Lead figure of a story: for each group, a live clock since orbit was last empty of them (or
   * since the last of them came home), above a strip of every period since 1961 with at least one
   * of them in orbit. Hover, tap or arrow through the strips to read any period or gap.
   */
  import { fly } from 'svelte/transition';
  import { DAY } from '$lib/data/load';
  import { T0, YEAR, fmtSpan, orbital, spans, still, type Span } from '$lib/data/time';
  import type { Dataset } from '$lib/data/types';
  import { fmtDate, fmtDec1 } from '$lib/format';
  import Flag from './Flag.svelte';

  /** Three rows or more are set smaller, so the figure still fits one screen. */
  let { ds, rows: groups, title }: { ds: Dataset; rows: PresenceRow[]; title: string } = $props();

  // svelte-ignore state_referenced_locally
  const END = ds.dataEnd;
  const pos = (t: number) => ((t - T0) / (END - T0)) * 1000;
  const rows = $derived(
    groups.map((g) => {
      const all = spans(g.stays.filter(orbital), END);
      const last = all[all.length - 1];
      const on = all.filter((s) => s.on);
      return {
        ...g,
        all,
        up: !!last?.on,
        since: last?.from ?? END,
        total: on.reduce((a, s) => a + s.to - s.from, 0),
        // One path per strip: every occupied period as a bar, never thinner than a hairline.
        path: on.map((s) => `M${pos(s.from).toFixed(2)} 0h${Math.max(0.9, pos(s.to) - pos(s.from)).toFixed(2)}v1h-${Math.max(0.9, pos(s.to) - pos(s.from)).toFixed(2)}z`).join(''),
      };
    }),
  );
  const compact = $derived(rows.length > 2);

  let now = $state(Date.now());
  $effect(() => {
    const id = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(id);
  });
  const pad = (n: number) => String(n).padStart(2, '0');
  const roll = still ? 0 : 260;
  function digits(since: number) {
    let ms = Math.max(0, now - since);
    const take = (unit: number) => {
      const n = Math.floor(ms / unit);
      ms -= n * unit;
      return n;
    };
    const [y, d, h, m, s] = [YEAR, DAY, 3600e3, 60e3, 1e3].map(take);
    return [
      { n: String(y), unit: y === 1 ? 'year' : 'years' },
      { n: String(d), unit: d === 1 ? 'day' : 'days' },
      { n: pad(h), unit: 'hrs' },
      { n: pad(m), unit: 'min' },
      { n: pad(s), unit: 'sec' },
    ];
  }

  const ticks = [1961, 1970, 1980, 1990, 2000, 2010, 2020].map((y) => ({ y, x: pos(Date.UTC(y, 0, 1)) / 10 }));

  let hover = $state<{ row: number; i: number } | null>(null);
  const read = $derived<Span | null>(hover ? (rows[hover.row]?.all[hover.i] ?? null) : null);
  function find(row: number, e: PointerEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const px = (END - T0) / r.width;
    const t = T0 + (e.clientX - r.left) * px;
    const all = rows[row].all;
    // Prefer an occupied period within 3 px, so the thinnest bars can still be picked.
    let i = -1;
    let best = 3 * px;
    all.forEach((s, j) => {
      if (!s.on) return;
      const d = t < s.from ? s.from - t : t > s.to ? t - s.to : 0;
      if (d < best) [best, i] = [d, j];
    });
    if (i < 0) i = all.findIndex((s) => t >= s.from && t <= s.to);
    hover = i < 0 ? null : { row, i };
  }
  function onkey(row: number, e: KeyboardEvent) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const n = rows[row].all.length;
    const at = hover?.row === row ? hover.i : step > 0 ? -1 : n;
    hover = { row, i: Math.min(n - 1, Math.max(0, at + step)) };
  }
</script>

<figure class="presence" class:compact aria-label={title}>
  {#each rows as r, ri (r.key)}
    <div class="row" class:absent={!r.up} style:--c={r.color} style:--delay="{ri * (compact ? 120 : 250)}ms">
      <div class="head">
        <span class="who">{#if r.flag}<Flag code={r.flag} w={compact ? 26 : 34} />{:else}<i></i>{/if}{r.label}</span>
        <span class="since">{r.up ? 'in orbit without a break since' : 'last in orbit'} {fmtDate(new Date(r.since))}</span>
      </div>
      <div class="digits" role="timer" aria-live="off">
        {#each digits(r.since) as d (d.unit)}
          <span class="part">
            <span class="num">
              {#each d.n.split('') as c, i (i)}
                <span class="cell">{#key c}<span class="glyph" in:fly={{ y: '-0.45em', duration: roll }} out:fly={{ y: '0.45em', duration: roll }}>{c}</span>{/key}</span>
              {/each}
            </span>
            <span class="unit">{d.unit}</span>
          </span>
        {/each}
      </div>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div
        class="strip"
        role="application"
        tabindex="0"
        aria-label="Periods with at least {r.one} in orbit, 1961 to today. Use the left and right arrow keys to read each one."
        onpointermove={(e) => find(ri, e)}
        onpointerdown={(e) => find(ri, e)}
        onpointerleave={() => (hover = null)}
        onkeydown={(e) => onkey(ri, e)}
        onblur={() => (hover = null)}
      >
        <svg viewBox="0 0 1000 1" preserveAspectRatio="none" aria-hidden="true">
          <path d={r.path} fill={r.color} />
          {#if hover?.row === ri && read}
            <rect class="sel" x={pos(read.from)} width={Math.max(1.4, pos(read.to) - pos(read.from))} y="0" height="1" fill={read.on ? '#fff' : 'rgba(255,255,255,0.16)'} />
          {/if}
        </svg>
        {#if hover?.row === ri && read}
          {@const x = (pos(read.from) + pos(read.to)) / 20}
          <div class="tip" style:left="{x}%" style:--shift="{-x}%">
            <b>{fmtSpan(read.to - read.from)}</b>
            with {read.on ? r.some : r.none} in orbit
            <span>{fmtDate(new Date(read.from))} – {read.to >= END ? 'now' : fmtDate(new Date(read.to))}</span>
          </div>
        {/if}
      </div>
      {#if !compact}<p class="total">At least {r.one} in orbit for <b>{fmtDec1(r.total / YEAR)}</b> years in total</p>{/if}
    </div>
  {/each}
  <div class="axis" aria-hidden="true">
    {#each ticks as t (t.y)}<span style:left="{t.x}%">{t.y}</span>{/each}
    <span class="end">now</span>
  </div>
</figure>

<style>
  .presence {
    margin: 0;
  }
  .row + .row {
    margin-top: clamp(18px, 3vh, 30px);
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 12px;
  }
  .who {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-family: var(--font-display);
    font-size: 1.6rem;
    line-height: 1.1;
  }
  .who i {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--c);
    box-shadow: 0 0 14px var(--c);
  }
  .since,
  .total {
    font-size: 0.88rem;
    color: var(--ink-2);
  }
  .digits {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 0.34em;
    font-family: var(--font-display);
    font-size: clamp(2.5rem, 8.2vw, 6.6rem);
    line-height: 1.02;
    margin: 2px 0 8px;
  }
  .absent .digits {
    color: var(--ink-2);
  }
  .part {
    white-space: nowrap;
  }
  .num {
    display: inline-flex;
  }
  /* Every figure gets the same cell, so the row does not jitter as it ticks. */
  .cell {
    position: relative;
    display: inline-grid;
    width: 0.5em;
    justify-items: center;
    overflow: hidden;
  }
  .glyph {
    grid-area: 1 / 1;
  }
  .unit {
    font-family: var(--font-mono);
    font-size: max(0.62rem, 0.13em);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-2);
    margin-left: 0.5em;
  }
  .strip {
    position: relative;
    height: clamp(30px, 5vh, 46px);
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.055);
    cursor: crosshair;
    touch-action: pan-y;
  }
  .strip:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 3px;
  }
  .strip svg {
    display: block;
    width: 100%;
    height: 100%;
    filter: drop-shadow(0 0 7px color-mix(in srgb, var(--c) 45%, transparent));
    clip-path: inset(0 0 0 0);
    animation: reveal 1.8s cubic-bezier(0.2, 0.7, 0.2, 1) var(--delay) backwards;
  }
  @keyframes reveal {
    from {
      clip-path: inset(0 100% 0 0);
    }
  }
  .tip {
    position: absolute;
    z-index: 3;
    bottom: calc(100% + 8px);
    transform: translateX(var(--shift));
    padding: 8px 12px;
    border: 1px solid var(--line-strong);
    border-radius: 9px;
    background: rgba(10, 13, 24, 0.94);
    font-size: 0.85rem;
    white-space: nowrap;
    color: var(--ink-2);
    pointer-events: none;
  }
  .tip b,
  .total b {
    color: var(--ink);
    font-weight: 600;
  }
  .tip span {
    display: block;
    font-size: 0.78rem;
  }
  .total {
    margin: 7px 0 0;
  }
  .axis {
    position: relative;
    height: 18px;
    margin-top: 10px;
    font-family: var(--font-mono);
    font-size: 0.7rem;
    color: var(--ink-2);
  }
  .axis span {
    position: absolute;
  }
  .axis .end {
    right: 0;
  }

  /* Three rows or more: name and clock share a line. */
  .compact .row + .row {
    margin-top: clamp(12px, 2vh, 20px);
  }
  .compact .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: end;
    gap: 0 24px;
  }
  .compact .head {
    display: block;
    padding-bottom: 8px;
  }
  .compact .who {
    font-size: clamp(1.4rem, 2.1vw, 1.9rem);
  }
  .compact .since {
    display: block;
    margin-top: 2px;
  }
  .compact .digits {
    font-size: clamp(1.9rem, 4.7vw, 3.9rem);
    flex-wrap: nowrap;
    margin: 0 0 4px;
  }
  .compact .strip {
    grid-column: 1 / -1;
    height: clamp(18px, 2.8vh, 26px);
  }

  @media (max-width: 760px) {
    .compact .row {
      display: block;
    }
    .compact .head {
      padding-bottom: 0;
    }
    .compact .digits {
      font-size: clamp(1.7rem, 8.3vw, 2.6rem);
      column-gap: 0.26em;
      margin: 0 0 5px;
    }
    .compact .unit {
      font-size: 0.6rem;
      letter-spacing: 0.02em;
      margin-left: 0.3em;
    }
  }
  @media (max-width: 600px) {
    .presence:not(.compact) .digits {
      font-size: clamp(2.2rem, 11.4vw, 3.4rem);
      column-gap: 0.28em;
    }
    .axis span:nth-child(even):not(.end),
    .axis span:nth-child(7) {
      display: none;
    }
  }
  @media (max-width: 380px) {
    .compact .digits {
      font-size: 7.2vw;
      column-gap: 0.2em;
    }
    .compact .unit {
      font-size: 0.55rem;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .strip svg {
      animation: none;
    }
  }
</style>
