import type { CalendarBlock, Day } from '../types/calendar';
import { fromMinutes, toMinutes } from './time';

export const LONG_FREE_SLOT_MINUTES = 60;

export interface FreeSlot {
  day: Day;
  start: string;
  end: string;
  durationMinutes: number;
  /** True when the free gap is at least 60 minutes long. */
  isLong: boolean;
}

/**
 * Computes free time gaps for a given day between `dayStart` and `dayEnd`.
 * Overlapping or contiguous blocks are merged before calculating gaps.
 */
export function getFreeSlots(
  blocks: ReadonlyArray<CalendarBlock>,
  day: Day,
  dayStart = '07:00',
  dayEnd = '22:00',
): FreeSlot[] {
  const windowStart = toMinutes(dayStart);
  const windowEnd = toMinutes(dayEnd);

  if (windowStart >= windowEnd) {
    return [];
  }

  const occupied = blocks
    .filter((block) => block.day === day)
    .map((block) => ({
      start: Math.max(windowStart, toMinutes(block.start)),
      end: Math.min(windowEnd, toMinutes(block.end)),
    }))
    .filter((interval) => interval.start < interval.end)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: Array<{ start: number; end: number }> = [];
  for (const interval of occupied) {
    const previous = merged[merged.length - 1];
    if (!previous || interval.start > previous.end) {
      merged.push({ ...interval });
    } else {
      previous.end = Math.max(previous.end, interval.end);
    }
  }

  const slots: FreeSlot[] = [];
  let cursor = windowStart;

  for (const interval of merged) {
    if (cursor < interval.start) {
      const durationMinutes = interval.start - cursor;
      slots.push({
        day,
        start: fromMinutes(cursor),
        end: fromMinutes(interval.start),
        durationMinutes,
        isLong: durationMinutes >= LONG_FREE_SLOT_MINUTES,
      });
    }
    cursor = Math.max(cursor, interval.end);
  }

  if (cursor < windowEnd) {
    const durationMinutes = windowEnd - cursor;
    slots.push({
      day,
      start: fromMinutes(cursor),
      end: fromMinutes(windowEnd),
      durationMinutes,
      isLong: durationMinutes >= LONG_FREE_SLOT_MINUTES,
    });
  }

  return slots;
}
