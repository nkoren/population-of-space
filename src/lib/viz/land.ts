// Decodes the generated land grid. Each dot knows which nation it belongs to, so the globe and
// the map can light up a country.
import { CODES, POINTS, RUNS, STEP } from './land.gen';

export interface Land {
  /** Longitude and latitude of each land dot, in radians. */
  lon: Float32Array;
  lat: Float32Array;
  /** Index into `codes`, or -1 for land of a nation that nobody has flown for. */
  nation: Int16Array;
  codes: string[];
}

const RAD = Math.PI / 180;
let cached: Land | undefined;
export function land(): Land {
  if (cached) return cached;
  const runs = atob(RUNS);
  const lon: number[] = [];
  const lat: number[] = [];
  const nation: number[] = [];
  let r = 0;
  let left = runs.charCodeAt(1);
  for (let phi = -56; phi <= 84; phi += STEP) {
    const n = Math.round((360 * Math.cos(phi * RAD)) / STEP);
    for (let i = 0; i < n; i++) {
      while (left === 0) {
        r += 2;
        left = runs.charCodeAt(r + 1);
      }
      left--;
      const v = runs.charCodeAt(r);
      if (!v) continue;
      lon.push((-180 + (360 * (i + 0.5)) / n) * RAD);
      lat.push(phi * RAD);
      nation.push(v - 2);
    }
  }
  return (cached = { lon: Float32Array.from(lon), lat: Float32Array.from(lat), nation: Int16Array.from(nation), codes: CODES });
}

/** Where a nation's people are gathered, as [longitude, latitude] in degrees. */
export const homeOf = (code: string): [number, number] | undefined => POINTS[CODES.indexOf(code)];
