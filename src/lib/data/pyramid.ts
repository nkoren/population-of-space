// Population pyramids: the average number of people in space over a period, by age and sex. Age is
// age on the day, so someone who has a birthday in orbit is counted on both sides of it. Pure.
import { bornTime } from './load';
import { T0, YEAR, yearOf } from './time';
import type { Stay } from './types';

/** Five-year age bands, from `YOUNGEST`; the last is open-ended. */
export const STEP = 5;
export const YOUNGEST = 20;
export const BANDS = 12;

export interface Pyramid {
  key: string;
  label: string;
  /** average number of people in space at any moment, per age band, youngest first */
  F: number[];
  M: number[];
  /** the two added up */
  total: number;
  /** different people behind the averages */
  people: number;
}

function pyramid(stays: Stay[], from: number, to: number, key: string, label: string): Pyramid {
  const out: Pyramid = { key, label, F: Array(BANDS).fill(0), M: Array(BANDS).fill(0), total: 0, people: 0 };
  const seen = new Set<string>();
  for (const s of stays) {
    const born = bornTime(s.person.born);
    const [a, b] = [Math.max(s.start, from), Math.min(s.end, to)];
    if (born === null || b <= a) continue;
    seen.add(s.person.id);
    const band = (t: number) => Math.max(0, Math.min(BANDS - 1, Math.floor(((t - born) / YEAR - YOUNGEST) / STEP)));
    for (let i = band(a); i <= band(b); i++) {
      const lo = i === 0 ? a : Math.max(a, born + (YOUNGEST + i * STEP) * YEAR);
      const hi = i === BANDS - 1 ? b : Math.min(b, born + (YOUNGEST + (i + 1) * STEP) * YEAR);
      out[s.person.sex][i] += Math.max(0, hi - lo) / (to - from);
    }
  }
  out.total = [...out.F, ...out.M].reduce((x, y) => x + y, 0);
  out.people = seen.size;
  return out;
}

/** One pyramid a decade, the first from 1961 and the last up to `end`, then one for all of it. */
export function pyramids(stays: Stay[], end: number): Pyramid[] {
  const out: Pyramid[] = [];
  for (let y = 1960; y <= yearOf(end); y += 10) {
    const [from, to] = [Math.max(T0, Date.UTC(y, 0, 1)), Math.min(end, Date.UTC(y + 10, 0, 1))];
    if (to > from) out.push(pyramid(stays, from, to, String(y), Date.UTC(y + 10, 0, 1) > end ? `${y}s so far` : `${y}s`));
  }
  return [...out, pyramid(stays, T0, end, 'all', '1961 to today')];
}
