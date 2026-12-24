// How a date runs from one instant to another. It gathers speed along an S-curve, holds it, and
// slows down the same way, and it never goes faster than it is allowed to.
import { YEAR } from '../data/time';

/** The most a run does unless it is told otherwise, in years per second: a quarter of a second a year. */
export const TOP = 4;
/** The speed a run may reach within one ramp, in years per second. To go faster it takes longer, not harder. */
const EASY = 2;
/** A run that may leave out its middle does so beyond this many years, and shows this many instead. */
const LONG = 12;
const SHORT = 6;

export interface Run {
  /** seconds */
  time: number;
  /** How far the date has moved after `s` seconds (ms), and how fast it is going (ms a second). */
  at: (s: number) => [moved: number, speed: number];
}

/** An S-curve from 0 to 1, and the area under it. */
export const ease = (u: number) => u * u * (3 - 2 * u);
const area = (u: number) => u * u * u * (1 - u / 2);

/** Seconds a run of this length takes to gather speed, up to `EASY`, and to lose it again. */
const rampFor = (dist: number) => Math.min(1.2, 0.5 + 0.3 * Math.sqrt(Math.abs(dist) / YEAR));

/** From `v0` to `v` in `up` seconds, on at `v` for `hold`, and to rest in `down`. `left` is dropped halfway. */
function shape(v0: number, v: number, up: number, hold: number, down: number, left = 0): Run {
  const gone = ((v0 + v) * up) / 2;
  return {
    time: up + hold + down,
    at(s) {
      const past = s > up + hold / 2 ? left : 0;
      if (s < up) return [v0 * s + (v - v0) * up * area(s / up) + past, v0 + (v - v0) * ease(s / up)];
      if (s < up + hold) return [gone + v * (s - up) + past, v];
      const u = down ? Math.min(1, (s - up - hold) / down) : 1;
      return [gone + v * hold + v * down * (u - area(u)) + past, v * (1 - ease(u))];
    },
  };
}

/**
 * @param dist how far to go, in ms, forwards or back
 * @param v0 the speed already under way, in ms a second; it is taken up without a jolt
 * @param top the most this run may do, in years per second
 * @param skip leave out the middle of a long run. It happens at its fastest, where only the date shows it.
 */
export function plan(dist: number, v0 = 0, top = TOP, skip = false): Run {
  let left = 0;
  if (skip && Math.abs(dist) > LONG * YEAR) {
    left = dist - Math.sign(dist) * SHORT * YEAR;
    dist -= left;
  }
  const [most, easy] = [top * YEAR, EASY * YEAR];
  const pull = easy / rampFor(dist);
  // What is already going faster than that needs longer to slow down, too.
  let ramp = rampFor(dist) * Math.max(1, Math.abs(v0) / easy);
  let v = (dist - (v0 * ramp) / 2) / ramp;
  if (Math.abs(v) > easy) {
    // Room for more: as fast as it gets at the same pull, with the ramps that takes.
    const w = v0 * Math.sign(v);
    const more = (Math.sqrt(w * w + 16 * pull * Math.abs(dist)) - w) / 4;
    if (more / pull > ramp) [v, ramp] = [Math.sign(v) * more, more / pull];
  }
  if (Math.abs(v) > most) {
    const held = Math.sign(v) * most;
    const to = Math.max(rampFor(dist), most / pull);
    const hold = (dist - (v0 * to) / 2) / held - to;
    // Without room for that, it was too fast to begin with, and only slows down.
    if (hold >= 0) return shape(v0, held, to, hold, to, left);
  }
  return shape(v0, v, ramp, 0, ramp, left);
}

/** Slows to a stop close to here. */
export function halt(v0: number): Run {
  let dist = 0;
  for (let i = 0; i < 12; i++) dist = (v0 * rampFor(dist)) / 2;
  return shape(v0, 0, rampFor(dist), 0, 0);
}

/** Changes speed on the way to somewhere, promptly. Null when there is no room left to do it in. */
export function retime(dist: number, v0: number, top: number): Run | null {
  const v = Math.sign(dist) * top * YEAR;
  const up = rampFor(dist);
  const down = Math.max(up, (up * top) / EASY);
  const hold = (dist - ((v0 + v) * up) / 2 - (v * down) / 2) / v;
  return hold > 0 ? shape(v0, v, up, hold, down) : null;
}
