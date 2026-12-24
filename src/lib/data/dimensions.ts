// Ways of slicing the population. Each dimension maps a stay to a category key
// and knows how to label and colour that key. Adding a new breakdown = adding
// an entry here.
import type { Dataset, Stay } from './types';

export interface Dimension {
  id: string;
  label: string;
  /** one-word name for the row of lenses */
  short: string;
  /** short description shown under the control */
  hint: string;
  key: (s: Stay) => string;
  labelOf: (key: string, ds: Dataset) => string;
  /**
   * Fixed display order for keys; keys not listed are sorted by size. May be a function of the
   * dataset for orders that are derived from the data (e.g. first-flight date).
   */
  order?: string[] | ((ds: Dataset) => string[]);
  color?: (key: string) => string | undefined;
}

export const OTHER = 'other';
export const UNKNOWN = 'unknown';

// Fallback hues for keys without a colour of their own.
export const PALETTE = ['#4880fe', '#d9692f', '#12b890', '#c2981e', '#7d46b7', '#f85ba9', '#288951', '#0e92b4'];

/**
 * The nine nations with the most time in space, in order of first flight, each with a colour of its
 * own. Every view draws the rest as "Other nations", so a colour always means the same country.
 * The set is checked for colour-blind separation in this order: recheck it before changing a hue.
 */
export const NATION_COLORS: Record<string, string> = {
  RU: '#f2435b',
  US: '#4880fe',
  UA: '#12b890',
  DE: '#7d46b7',
  FR: '#45c4ee',
  CA: '#a34a12',
  JP: '#dc5abd',
  IT: '#288951',
  CN: '#c2981e',
};
/** Lighter tints for nations outside the nine, used only while a filter singles them out. */
export const PICKED_COLORS = ['#ffd27a', '#c8f56a', '#ffb3c7', '#a7e8c9', '#d9c2ff'];

const FIXED: Record<string, string> = {
  ...NATION_COLORS,
  M: '#4c8dff',
  F: '#f85ba9',
  iss: '#4880fe',
  'salyut-mir': '#f2435b',
  tiangong: '#c2981e',
  skylab: '#ff9be0',
  moon: '#e4e7ef',
  'free-flying': '#12b890',
  suborbital: '#8a35b8',
  government: '#4880fe',
  commercial: '#d9692f',
  rookie: '#12b890',
  veteran: '#4880fe',
  [OTHER]: '#8b93a7',
  [UNKNOWN]: '#6b7284',
  all: '#4c8dff',
};

export function fixedColor(key: string): string | undefined {
  return FIXED[key];
}

const AGE_COHORTS = ['under-30', '30s', '40s', '50s', '60-plus', UNKNOWN];
const AGE_LABELS: Record<string, string> = {
  'under-30': 'Under 30',
  '30s': '30–39',
  '40s': '40–49',
  '50s': '50–59',
  '60-plus': '60 and over',
  [UNKNOWN]: 'Unknown age',
};
// Hue and lightness both climb with age, from dark plum (youngest) to pale cream (oldest): neighbours
// are easy to tell apart, and the order still reads without the key or without colour vision.
const AGE_COLORS: Record<string, string> = {
  'under-30': '#a838b4',
  '30s': '#e23b3b',
  '40s': '#fb8b24',
  '50s': '#fdd041',
  '60-plus': '#fffae0',
};
const DECADES = ['1920s', '1930s', '1940s', '1950s', '1960s', '1970s', '1980s', '1990s', '2000s'];
// Built the same way, around more of the wheel: nine steps of one hue are too close to tell apart as dots.
const DECADE_COLORS = ['#a8206f', '#7f26b4', '#5e58e7', '#2f8efd', '#73b7fe', '#09dcde', '#7deb90', '#efeb35', '#fff6d2'];

export function ageCohort(age: number | null): string {
  if (age === null) return UNKNOWN;
  if (age < 30) return 'under-30';
  if (age < 40) return '30s';
  if (age < 50) return '40s';
  if (age < 60) return '50s';
  return '60-plus';
}

export function birthDecade(born: string | null): string {
  if (!born) return UNKNOWN;
  return `${Math.floor(+born.slice(0, 4) / 10) * 10}s`;
}

const firstFlightCache = new WeakMap<Dataset, string[]>();
/** Nationalities in the order in which each sent its first person to space. */
export function nationsByFirstFlight(ds: Dataset): string[] {
  let cached = firstFlightCache.get(ds);
  if (!cached) {
    const first = new Map<string, number>();
    for (const s of ds.stays) {
      const k = s.person.nationality[0];
      const t = first.get(k);
      if (t === undefined || s.start < t) first.set(k, s.start);
    }
    cached = [...first.entries()].sort((a, b) => a[1] - b[1]).map(([k]) => k);
    firstFlightCache.set(ds, cached);
  }
  return cached;
}

export const DIMENSIONS: Dimension[] = [
  {
    id: 'none',
    label: 'Total',
    short: 'Total',
    hint: 'Everyone in space, undivided.',
    key: () => 'all',
    labelOf: () => 'Population of space',
  },
  {
    id: 'sex',
    label: 'Sex',
    short: 'Sex',
    hint: 'As recorded in the dataset.',
    key: (s) => s.person.sex,
    labelOf: (k) => (k === 'M' ? 'Men' : k === 'F' ? 'Women' : k),
    order: ['M', 'F'],
  },
  {
    id: 'nationality',
    label: 'Nationality',
    short: 'Nationality',
    hint: 'Primary citizenship of each person. Soviet-era flyers are attributed to the successor state.',
    key: (s) => s.person.nationality[0],
    labelOf: (k, ds) => ds.nationByCode.get(k)?.name ?? k,
    // Fixed order so categories don't swap places as the date range changes.
    order: nationsByFirstFlight,
  },
  {
    id: 'age',
    label: 'Age at launch',
    short: 'Age',
    hint: 'Age at the start of each stay in space.',
    key: (s) => ageCohort(s.age),
    labelOf: (k) => AGE_LABELS[k] ?? k,
    order: AGE_COHORTS,
    color: (k) => AGE_COLORS[k],
  },
  {
    id: 'destination',
    label: 'Location',
    short: 'Location',
    hint: 'Where the flight that carried them up was headed.',
    key: (s) => s.location,
    labelOf: (k, ds) => ds.destById.get(k)?.name ?? k,
    order: ['iss', 'salyut-mir', 'tiangong', 'skylab', 'moon', 'free-flying', 'suborbital'],
  },
  {
    id: 'launchNation',
    label: 'Launch nation',
    short: 'Rocket',
    hint: 'The country whose rocket carried them to space.',
    key: (s) => s.up.launch_nation,
    labelOf: (k, ds) => ds.nationByCode.get(k)?.name ?? k,
    order: ['RU', 'US', 'CN'],
  },
  {
    id: 'sector',
    label: 'Government or commercial',
    short: 'Sector',
    hint: 'Whether the flight was a government mission or a commercial one.',
    key: (s) => s.up.sector,
    labelOf: (k) => (k === 'government' ? 'Government' : 'Commercial'),
    order: ['government', 'commercial'],
  },
  {
    id: 'experience',
    label: 'Experience',
    short: 'Experience',
    hint: 'Whether this is the person’s first trip to space.',
    key: (s) => (s.nth === 1 ? 'rookie' : 'veteran'),
    labelOf: (k) => (k === 'rookie' ? 'First flight' : 'Repeat flyer'),
    order: ['rookie', 'veteran'],
  },
  {
    id: 'birthDecade',
    label: 'Birth decade',
    short: 'Born',
    hint: 'Generational turnover of the people in space.',
    key: (s) => birthDecade(s.person.born),
    labelOf: (k) => (k === UNKNOWN ? 'Unknown' : `Born ${k}`),
    order: [...DECADES, UNKNOWN],
    color: (k) => DECADE_COLORS[DECADES.indexOf(k)],
  },
];

/** Resolves a dimension's display order against the dataset (empty if it has none). */
export function orderOf(dim: Dimension, ds: Dataset): string[] {
  return typeof dim.order === 'function' ? dim.order(ds) : (dim.order ?? []);
}

export const dimensionById = (id: string) => DIMENSIONS.find((d) => d.id === id) ?? DIMENSIONS[0];
