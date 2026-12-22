<script lang="ts">
  /**
   * Lead figure: for each sex, a live clock since orbit was last empty of them, above a strip of
   * every period since 1961 with at least one of them in orbit. Hover, tap or arrow through the
   * strips to read any period or gap.
   */
  import { fly } from 'svelte/transition';
  import type { Dataset } from '$lib/data/types';
  import { DAY } from '$lib/data/load';
  import { fmtDate, fmtDec1, fmtInt } from '$lib/format';
  import { BLUE, PINK } from './colors';

  let { ds }: { ds: Dataset } = $props();

  const YEAR = 365.25 * DAY;
  // svelte-ignore state_referenced_locally
  const END = ds.dataEnd;
  const START = Date.UTC(1961, 0, 1);
  const pos = (t: number) => ((t - START) / (END - START)) * 1000;

  interface Span {
    from: number;
    to: number;
    on: boolean;
  }
  /** Alternating occupied / empty periods from the first flight to now. Suborbital hops excluded. */
  function spans(sex: 'M' | 'F'): Span[] {
    // svelte-ignore state_referenced_locally
    const iv = ds.stays
      .filter((s) => s.person.sex === sex && s.up.destination !== 'suborbital')
      .map((s) => [s.start, s.end])
      .sort((a, b) => a[0] - b[0]);
    const out: Span[] = [];
    for (const [a, b] of iv) {
      const last = out[out.length - 1];
      if (last && a <= last.to) last.to = Math.max(last.to, b);
      else {
        if (last) out.push({ from: last.to, to: a, on: false });
        out.push({ from: a, to: b, on: true });
      }
    }
    if (out.length && out[out.length - 1].to < END) out.push({ from: out[out.length - 1].to, to: END, on: false });
    return out;
  }
  const rows = (['F', 'M'] as const).map((k) => {
    const all = spans(k);
    const last = all[all.length - 1];
    const on = all.filter((s) => s.on);
    return {
      key: k,
      label: k === 'F' ? 'Women' : 'Men',
      one: k === 'F' ? 'woman' : 'man',
      color: k === 'F' ? PINK : BLUE,
      all,
      since: last?.on ? last.from : null,
      total: on.reduce((a, s) => a + s.to - s.from, 0),
      // One path per strip: every occupied period as a bar, never thinner than a hairline.
      path: on.map((s) => `M${pos(s.from).toFixed(2)} 0h${Math.max(0.9, pos(s.to) - pos(s.from)).toFixed(2)}v1h-${Math.max(0.9, pos(s.to) - pos(s.from)).toFixed(2)}z`).join(''),
    };
  });

  let now = $state(Date.now());
  $effect(() => {
    const id = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(id);
  });
  const pad = (n: number) => String(n).padStart(2, '0');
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
  const read = $derived(hover ? rows[hover.row].all[hover.i] : null);
  const length = (s: Span) => {
    const d = (s.to - s.from) / DAY;
    return d >= 730 ? `${fmtDec1(d / 365.25)} years` : d >= 2 ? `${fmtInt(d)} days` : d * 24 >= 2 ? `${fmtInt(d * 24)} hours` : `${fmtInt(d * 1440)} minutes`;
  };
  function find(row: number, e: PointerEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const px = (END - START) / r.width;
    const t = START + (e.clientX - r.left) * px;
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

<figure class="presence" aria-label="How long women and men have continuously been in orbit">
  {#each rows as r, ri (r.key)}
    <div class="row" style:--c={r.color} style:--delay="{ri * 250}ms">
      <div class="head">
        <span class="who">{r.label}</span>
        <span class="since">{r.since === null ? `No ${r.label.toLowerCase()} in orbit now` : `in orbit without a break since ${fmtDate(new Date(r.since))}`}</span>
      </div>
      {#if r.since !== null}
        <div class="digits" role="timer" aria-live="off">
          {#each digits(r.since) as d (d.unit)}
            <span class="part">
              <span class="num">
                {#each d.n.split('') as c, i (i)}
                  <span class="cell">{#key c}<span class="glyph" in:fly={{ y: '-0.45em', duration: 260 }} out:fly={{ y: '0.45em', duration: 260 }}>{c}</span>{/key}</span>
                {/each}
              </span>
              <span class="unit">{d.unit}</span>
            </span>
          {/each}
        </div>
      {/if}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div
        class="strip"
        role="application"
        tabindex="0"
        aria-label="Periods with at least one {r.one} in orbit, 1961 to today. Use the left and right arrow keys to read each one."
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
            <b>{length(read)}</b>
            {read.on ? `with ${r.label.toLowerCase()} in orbit` : `with no ${r.label.toLowerCase()} in orbit`}
            <span>{fmtDate(new Date(read.from))} – {read.to >= END ? 'now' : fmtDate(new Date(read.to))}</span>
          </div>
        {/if}
      </div>
      <p class="total">At least one {r.one} in orbit for <b>{fmtDec1(r.total / YEAR)}</b> years in total</p>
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
    font-family: var(--font-display);
    font-size: 1.6rem;
    line-height: 1.1;
  }
  .who::before {
    content: '';
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 10px;
    border-radius: 50%;
    background: var(--c);
    box-shadow: 0 0 14px var(--c);
    vertical-align: 0.18em;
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
  @media (max-width: 600px) {
    .digits {
      font-size: clamp(2.2rem, 11.4vw, 3.4rem);
      column-gap: 0.28em;
    }
    .axis span:nth-child(even):not(.end) {
      display: none;
    }
    .axis span:nth-child(7) {
      display: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .strip svg {
      animation: none;
    }
  }
</style>
