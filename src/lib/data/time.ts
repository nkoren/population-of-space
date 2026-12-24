// Small helpers for instants and spans, shared by the views.
import { fmtDec1, fmtInt } from '$lib/format';
import { DAY } from './load';
import type { Stay } from './types';

export const YEAR = 365.25 * DAY;
export const T0 = Date.UTC(1961, 0, 1);
/** Instant of a decimal year: 2000.5 is the middle of 2000. */
export const yearT = (y: number) => T0 + (y - 1961) * YEAR;
export const yearOf = (t: number) => new Date(t).getUTCFullYear();
export const orbital = (s: Stay) => s.up.destination !== 'suborbital';
/** The destination a person is at, or on the way to, at an instant of their stay. */
export const whereAt = (s: Stay, t: number) => s.up.moves?.filter((m) => Date.parse(m.at) <= t).pop()?.to ?? s.up.destination;
export const aboardAt = (stays: Stay[], t: number) => stays.filter((s) => s.start <= t && (s.ongoing || s.end > t));

/** Readers who ask their system for less motion get still pictures and instant changes. */
export const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A length of time in its natural unit. */
export function fmtSpan(ms: number): string {
  const d = ms / DAY;
  if (d >= 730) return `${fmtDec1(d / 365.25)} years`;
  if (d >= 2) return `${fmtInt(d)} days`;
  if (d * 24 >= 2) return `${fmtInt(d * 24)} hours`;
  return `${fmtInt(d * 1440)} minutes`;
}

export interface Span {
  from: number;
  to: number;
  on: boolean;
}
/** Alternating periods with and without any of these stays under way, from the first to `end`. */
export function spans(stays: Stay[], end: number): Span[] {
  const out: Span[] = [];
  for (const s of [...stays].sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1];
    if (last && s.start <= last.to) last.to = Math.max(last.to, s.end);
    else {
      if (last) out.push({ from: last.to, to: s.start, on: false });
      out.push({ from: s.start, to: s.end, on: true });
    }
  }
  const last = out[out.length - 1];
  if (last && last.to < end) out.push({ from: last.to, to: end, on: false });
  return out;
}
