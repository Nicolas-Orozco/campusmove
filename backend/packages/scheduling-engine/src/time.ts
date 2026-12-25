import type { Day, Interval } from './types.js';
import { DAYS } from './types.js';

// Tabla en lugar de `indexOf`: la comparación está en la ruta caliente de la búsqueda.
const DAY_ORDER = Object.fromEntries(DAYS.map((day, i) => [day, i])) as Record<Day, number>;

export const overlaps = (a: Interval, b: Interval): boolean =>
  a.day === b.day && a.start < b.end && b.start < a.end;

export const byTime = (a: Interval, b: Interval): number =>
  DAY_ORDER[a.day] - DAY_ORDER[b.day] || a.start - b.start || a.end - b.end;

/** Une ventanas solapadas o contiguas. */
export function merge(intervals: readonly Interval[]): Interval[] {
  const result: Interval[] = [];
  for (const { day, start, end } of [...intervals].sort(byTime)) {
    const last = result.at(-1);
    if (last?.day === day && start <= last.end) last.end = Math.max(last.end, end);
    else result.push({ day, start, end });
  }
  return result;
}

/** `from` menos `busy`. */
export function subtract(from: readonly Interval[], busy: readonly Interval[]): Interval[] {
  const taken = merge(busy);
  const result: Interval[] = [];
  for (const { day, start, end } of from) {
    let cursor = start;
    for (const block of taken) {
      if (block.day !== day || block.end <= cursor || block.start >= end) continue;
      if (block.start > cursor) result.push({ day, start: cursor, end: block.start });
      cursor = block.end;
    }
    if (cursor < end) result.push({ day, start: cursor, end });
  }
  return result;
}

export const minutes = (intervals: readonly Interval[]): number =>
  intervals.reduce((total, { start, end }) => total + end - start, 0);

/** Agrupa por día conservando el orden. */
export function byDay<T extends Interval>(intervals: readonly T[]): Map<Day, T[]> {
  const result = new Map<Day, T[]>();
  for (const item of intervals) {
    const group = result.get(item.day);
    if (group) group.push(item);
    else result.set(item.day, [item]);
  }
  return result;
}
