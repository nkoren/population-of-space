import type { Lens } from '$lib/data/lens';
import type { Stay } from '$lib/data/types';

export interface Steps {
  /** Instants at which the headcount changes. */
  at: number[];
  /** From each instant, how many of each category of the lens. */
  n: number[][];
  /** Most of each category at once, and of everyone. */
  peak: number[];
  most: number;
}

/** Exact headcount through time, one column per category. */
export function headcounts(stays: Stay[], lens: Lens): Steps {
  const events = stays
    .flatMap((s) => {
      const k = lens.rank(lens.key(s));
      return s.ongoing ? [[s.start, k, 1]] : [[s.start, k, 1], [s.end, k, -1]];
    })
    .sort((a, b) => a[0] - b[0] || b[2] - a[2]);
  const now = lens.cats.map(() => 0);
  const peak = lens.cats.map(() => 0);
  const at: number[] = [];
  const n: number[][] = [];
  let most = 0;
  for (const [when, k, d] of events) {
    now[k] += d;
    peak[k] = Math.max(peak[k], now[k]);
    most = Math.max(most, now.reduce((a, b) => a + b, 0));
    if (at[at.length - 1] === when) n[n.length - 1] = now.slice();
    else {
      at.push(when);
      n.push(now.slice());
    }
  }
  return { at, n, peak, most: Math.max(1, most) };
}

/**
 * Stacked bars, one path per category. `mirror` puts the first category above the axis and the
 * second below it. No bar is thinner than a pixel, so a flight of a few hours still shows.
 */
export function stepPaths(s: Steps, cats: number, x: (t: number) => number, w: number, to: number, axis: number, unit: number, mirror = false): Path2D[] {
  const px = Math.min(2, window.devicePixelRatio || 1);
  const snap = (v: number) => Math.round(v * px) / px;
  const paths = Array.from({ length: cats }, () => new Path2D());
  for (let i = 0; i < s.at.length; i++) {
    const [p, q] = [x(s.at[i]), x(s.at[i + 1] ?? to)];
    if (q < 0 || p > w) continue;
    const a = snap(Math.max(0, p));
    const b = Math.max(a + 1 / px, snap(Math.min(w, q)));
    let base = axis;
    for (let k = 0; k < cats; k++) {
      const tall = s.n[i][k] * unit;
      if (!tall) continue;
      if (mirror) paths[k].rect(a, k ? axis : axis - tall, b - a, tall);
      else paths[k].rect(a, (base -= tall), b - a, tall);
    }
  }
  return paths;
}
