// How a date runs from one instant to another. It gathers speed along an S-curve, holds it, and
// slows down the same way, and it never goes faster than it is allowed to.
import { YEAR } from '../data/time';

/** The most any run does, in years per second: half a second a year. */
export const TOP = 2;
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

const rampFor = (dist: number) => Math.min(1.2, 0.5 + 0.3 * Math.sqrt(Math.abs(dist) / YEAR));
/** How far a run at speed `v0` still goes if it does nothing but slow down. */
export function brake(v0: number): number {
  let dist = 0;
  for (let i = 0; i < 12; i++) dist = (v0 * rampFor(dist)) / 2;
  return dist;
}

/**
 * @param dist how far to go, in ms, forwards or back
 * @param v0 the speed already under way, in ms a second; it is taken up without a jolt
 * @param top the most this run may do, in years per second
 * @param skip leave out the middle of a long run. It happens at full speed, where only the date shows it.
 */
export function plan(dist: number, v0 = 0, top = TOP, skip = false): Run {
  const most = Math.min(TOP, top) * YEAR;
  let left = 0;
  if (skip && Math.abs(dist) > LONG * YEAR) {
    left = dist - Math.sign(dist) * SHORT * YEAR;
    dist -= left;
  }
  const ramp = rampFor(dist);
  let v = (dist - (v0 * ramp) / 2) / ramp;
  let hold = 0;
  if (Math.abs(v) > most) {
    v = Math.sign(v) * most;
    hold = (dist - (v0 * ramp) / 2) / v - ramp;
  }
  const up = ((v0 + v) * ramp) / 2;
  return {
    time: 2 * ramp + hold,
    at(s) {
      const past = s > ramp + hold / 2 ? left : 0;
      if (s < ramp) return [v0 * s + (v - v0) * ramp * area(s / ramp) + past, v0 + (v - v0) * ease(s / ramp)];
      if (s < ramp + hold) return [up + v * (s - ramp) + past, v];
      const u = Math.min(1, (s - ramp - hold) / ramp);
      return [up + v * hold + v * ramp * (u - area(u)) + past, v * (1 - ease(u))];
    },
  };
}
