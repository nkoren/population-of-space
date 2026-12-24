// The geometry of what moves on the globe: loops in space, and the smear a dot leaves on one when the
// date runs. Lengths are in globe radii; x is right, y is up and z is towards the reader.
import { ease } from './run';

export type V3 = [x: number, y: number, z: number];
export const TAU = 2 * Math.PI;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** 0 below `a`, 1 above `b`, and an S-curve between. */
export const smooth = (v: number, a: number, b: number) => ease(clamp((v - a) / (b - a), 0, 1));

/** A closed path from `o`: round it, for an orbit, or up from it and back, for a hop. */
export interface Loop {
  o: V3;
  u: V3;
  v: V3;
  hop?: boolean;
}
/**
 * Where on a loop an angle lies.
 * @param k how much larger than the loop itself, as a share, for a lane beside it
 */
export function at({ o, u, v, hop }: Loop, a: number, k = 0): V3 {
  // A hop climbs and falls as a thrown ball does: fast at the ground, slow at the top.
  const s = a / TAU - Math.floor(a / TAU);
  const p = (hop ? 4 * s * (1 - s) : Math.cos(a)) * (1 + k);
  const q = Math.sin(a) * (1 + k);
  return [o[0] + u[0] * p + v[0] * q, o[1] + u[1] * p + v[1] * q, o[2] + u[2] * p + v[2] * q];
}

/** An orbit round the origin: `node` is the longitude at which it crosses the equator going north. */
export function orbit(r: number, inclination: number, node: number): Loop {
  const [s, c] = [Math.sin(node), Math.cos(node)];
  const [si, ci] = [Math.sin(inclination), Math.cos(inclination)];
  return { o: [0, 0, 0], u: [r * s, 0, r * c], v: [r * ci * c, r * si, -r * ci * s] };
}
/** The axis an orbit turns about. */
export const axis = (inclination: number, node: number): V3 => {
  const { u, v } = orbit(1, inclination, node);
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
};
/** A narrow loop up from a place on the ground and back to it, opened towards the reader. */
export function hop(up: V3, height: number, width: number): Loop {
  const [x, y] = up;
  const aside = width / 2 / Math.max(0.05, Math.hypot(x, y));
  return { o: up, u: [x * height, y * height, up[2] * height], v: [y * aside, -x * aside, 0], hop: true };
}

// ---- the smear. Speeds are in years per second.
/** Speed at which a smear has grown all the way round. */
const FULL = 1.3;
/** How much of its loop a dot covers, as an angle. It trails behind, so it changes sides when time runs back. */
export const sweep = (speed: number) => TAU * clamp(speed / FULL, -1, 1);
/** How fast a dot goes round because the date is running (radians a second). It levels off, so the eye can follow. */
export const swing = (speed: number) => 13 * Math.tanh(speed * 4);
/** How far a dot will still go, from this speed, as a run comes to its end. */
export function coast(speed: number): number {
  const v = Math.abs(speed);
  let far = 0;
  // The last ramp of a long run: from four years a second to rest in 2.4 seconds.
  for (let s = 0; s < 2.4; s += 0.01) {
    const now = 4 * (1 - ease(s / 2.4));
    if (now <= v) far += swing(now) * 0.01;
  }
  return Math.sign(speed) * far;
}

/**
 * The outline of a smear, as the radius of a circle moved along it from u = -1 to 1. A short one is an
 * ellipse exactly; the longer it gets, the more even its width, until its ends can meet.
 * @param half half its length @param b half its width @param q the share of the loop it covers
 */
export function profile(half: number, b: number, q: number): (u: number) => number {
  const a = (half + Math.sqrt(half * half + 4 * b * b)) / 2;
  const flat = 1 - (b * b) / (a * a);
  const e = 0.5 * (1 - q);
  return (u) => b * Math.pow(Math.max(0, 1 - flat * u * u), e);
}
