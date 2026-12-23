// Small facts about a person that several views need.
import { bornTime } from './load';
import { YEAR } from './time';
import type { Person } from './types';

/** Family name, for labels: first in Chinese and Korean names, last (with any particle) elsewhere. */
export function surname(p: Person): string {
  const w = p.name.split(' ');
  if (['CN', 'KR'].includes(p.nationality[0])) return w[0];
  const i = w.findIndex((x, j) => j > 0 && /^(van|vande|von|de|di)$/i.test(x));
  if (i > 0) return w.slice(i).join(' ');
  return /^(jr|sr|ii|iii|iv)\.?$/i.test(w[w.length - 1]) && w.length > 2 ? w[w.length - 2] : w[w.length - 1];
}

/** Age in years at an instant, or null if no birth date is published. */
export function ageAt(p: Person, t: number): number | null {
  const b = bornTime(p.born);
  return b === null ? null : (t - b) / YEAR;
}

/** Youngest and oldest they can have been: a birth date may be known only to the year or month. */
export function ageSpan(p: Person, t: number): [number, number] | null {
  if (!p.born) return null;
  const [y, m, d] = p.born.split('-').map(Number);
  const first = Date.UTC(y, (m || 1) - 1, d || 1);
  const last = d ? first : m ? Date.UTC(y, m, 0) : Date.UTC(y, 11, 31);
  return [(t - last) / YEAR, (t - first) / YEAR];
}
