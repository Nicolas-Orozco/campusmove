import type { CalendarBlock, Day } from '../types/calendar';
import { fromMinutes, toMinutes } from './time';

export interface OverlapPair {
  a: CalendarBlock;
  b: CalendarBlock;
  day: Day;
  start: string;
  end: string;
}

/**
 * Finds all pairs of blocks on the same day that strictly overlap in time.
 * Contiguous blocks (where one ends exactly when the other starts) do not overlap.
 */
export function findOverlaps(
  blocks: ReadonlyArray<CalendarBlock>,
): OverlapPair[] {
  const overlaps: OverlapPair[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const a = blocks[i];
    const aStart = toMinutes(a.start);
    const aEnd = toMinutes(a.end);

    for (let j = i + 1; j < blocks.length; j++) {
      const b = blocks[j];
      if (a.day !== b.day) continue;

      const bStart = toMinutes(b.start);
      const bEnd = toMinutes(b.end);
      const overlapStart = Math.max(aStart, bStart);
      const overlapEnd = Math.min(aEnd, bEnd);

      if (overlapStart < overlapEnd) {
        overlaps.push({
          a,
          b,
          day: a.day,
          start: fromMinutes(overlapStart),
          end: fromMinutes(overlapEnd),
        });
      }
    }
  }

  return overlaps;
}
