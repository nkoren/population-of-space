import { packEnclose, packSiblings } from 'd3-hierarchy';

interface Circle {
  x: number;
  y: number;
  r: number;
}

/**
 * A cluster of touching circles in two parts. `more` goes round the outside of `core`, and the
 * centre is the core's own, so the core sits exactly the same whether or not the rest is drawn.
 */
export function pack<T extends Circle>(core: T[], more: T[]): { circles: T[]; core: number; all: number } {
  // Siblings are placed one after another, so adding to the end of the list moves none before it.
  const circles = packSiblings([...core, ...more]);
  const c = packEnclose(core.length ? core : circles);
  for (const q of circles) [q.x, q.y] = [q.x - c.x, q.y - c.y];
  return { circles, core: core.length ? c.r : 0, all: Math.max(c.r, ...circles.map((q) => Math.hypot(q.x, q.y) + q.r)) };
}
