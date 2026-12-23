// A lens is a dimension prepared for drawing: a fixed list of categories, each with a colour that
// stays the same whatever the filter, the dates or the view. Every chart on the site takes one.
import { NATION_COLORS, OTHER, PICKED_COLORS, dimensionById, fixedColor, orderOf, type Dimension } from './dimensions';
import type { Dataset, Stay } from './types';

export interface Category {
  key: string;
  label: string;
  color: string;
}
export interface Lens extends Dimension {
  cats: Category[];
  cat: (key: string) => Category;
  /** Position in `cats`, for sorting. */
  rank: (key: string) => number;
  /** The key before long tails are folded: every nation, not only the ones with a colour. */
  raw: (s: Stay) => string;
  /** One category for a person, from their stays in order: that of the first, or whether they flew again. */
  ofPerson: (stays: Stay[]) => string;
}

const cache = new WeakMap<Dataset, Map<string, Lens>>();

/**
 * @param picked raw keys a filter singles out. Nations outside the nine with a colour of their own
 *   are drawn as "Other nations" unless they are among these.
 */
export function lensFor(ds: Dataset, id: string, picked: string[] = []): Lens {
  const dim = dimensionById(id);
  const nations = dim.id === 'nationality';
  const extra = nations ? picked.filter((k) => k !== OTHER && !NATION_COLORS[k]).slice(0, PICKED_COLORS.length) : [];
  const lenses = cache.get(ds) ?? cache.set(ds, new Map()).get(ds)!;
  const name = [dim.id, ...extra].join(' ');
  const had = lenses.get(name);
  if (had) return had;

  const fold = nations ? (k: string) => (NATION_COLORS[k] || extra.includes(k) ? k : OTHER) : (k: string) => k;
  const present = new Set(ds.stays.map((s) => fold(dim.key(s))));
  const order = [...orderOf(dim, ds).filter((k) => k !== OTHER), OTHER].filter((k) => present.delete(k));
  const cats = [...order, ...present].map((key) => ({
    key,
    label: key === OTHER ? 'Other nations' : dim.labelOf(key, ds),
    color: dim.color?.(key) ?? (extra.includes(key) ? PICKED_COLORS[extra.indexOf(key)] : (fixedColor(key) ?? fixedColor(OTHER)!)),
  }));
  const by = new Map(cats.map((c, i) => [c.key, { c, i }]));
  const cat = (k: string) => by.get(k)?.c ?? { key: k, label: k === OTHER ? 'Other nations' : dim.labelOf(k, ds), color: fixedColor(OTHER)! };
  const key = (s: Stay) => fold(dim.key(s));
  const lens: Lens = {
    ...dim,
    cats,
    cat,
    rank: (k) => by.get(k)?.i ?? cats.length,
    raw: dim.key,
    key,
    ofPerson: (stays) => key(stays[dim.id === 'experience' ? stays.length - 1 : 0]),
    labelOf: (k) => cat(k).label,
    order: cats.map((c) => c.key),
    color: (k) => cat(k).color,
  };
  lenses.set(name, lens);
  return lens;
}

/** Dimension id to the raw keys kept. A stay passes when it matches every dimension listed. */
export type Filter = Record<string, string[]>;

export function matcher(f: Filter): (s: Stay) => boolean {
  const tests = Object.entries(f)
    .filter(([, keys]) => keys.length)
    .map(([id, keys]) => {
      const { key } = dimensionById(id);
      const rest = id === 'nationality' && keys.includes(OTHER);
      return (s: Stay) => keys.includes(key(s)) || (rest && !NATION_COLORS[key(s)]);
    });
  return (s) => tests.every((t) => t(s));
}

/** Short text form for the address bar: `sex.F_nationality.US.RU`. */
export const filterText = (f: Filter) =>
  Object.entries(f)
    .filter(([, keys]) => keys.length)
    .map(([id, keys]) => [id, ...keys].join('.'))
    .join('_');
export const parseFilter = (text: string | null): Filter =>
  Object.fromEntries(
    (text ?? '')
      .split('_')
      .map((g) => g.split('.'))
      .filter(([id, ...keys]) => id !== 'none' && dimensionById(id).id === id && keys.length)
      .map(([id, ...keys]) => [id, keys]),
  );
