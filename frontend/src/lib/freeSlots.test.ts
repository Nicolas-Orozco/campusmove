import { describe, expect, it } from 'vitest';
import type { CalendarBlock } from '../types/calendar';
import { getFreeSlots } from './freeSlots';

function makeBlock(overrides: Partial<CalendarBlock> = {}): CalendarBlock {
  return {
    id: 'b1',
    kind: 'fixed',
    title: 'Curso',
    tag: 1,
    day: 'LU',
    start: '08:00',
    end: '10:00',
    campus: 'monterrico',
    origin: 'import',
    ...overrides,
  };
}

describe('getFreeSlots', () => {
  it('returns full day as one long free slot when the day is empty', () => {
    expect(getFreeSlots([], 'LU', '07:00', '22:00')).toEqual([
      {
        day: 'LU',
        start: '07:00',
        end: '22:00',
        durationMinutes: 900,
        isLong: true,
      },
    ]);
  });

  it('ignores blocks from other days', () => {
    const blocks = [makeBlock({ day: 'MA', start: '08:00', end: '12:00' })];
    const slots = getFreeSlots(blocks, 'LU', '07:00', '12:00');
    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({
      start: '07:00',
      end: '12:00',
      isLong: true,
    });
  });

  it('marks gaps >= 60 min as long and shorter gaps as not long', () => {
    const blocks = [
      makeBlock({ id: 'a', start: '07:00', end: '09:00' }),
      makeBlock({ id: 'b', start: '09:59', end: '11:00' }),
      makeBlock({ id: 'c', start: '12:00', end: '22:00' }),
    ];
    expect(getFreeSlots(blocks, 'LU', '07:00', '22:00')).toEqual([
      {
        day: 'LU',
        start: '09:00',
        end: '09:59',
        durationMinutes: 59,
        isLong: false,
      },
      {
        day: 'LU',
        start: '11:00',
        end: '12:00',
        durationMinutes: 60,
        isLong: true,
      },
    ]);
  });

  it('merges contiguous and overlapping blocks without creating empty gaps', () => {
    const blocks = [
      makeBlock({ id: 'a', start: '08:00', end: '10:00' }),
      makeBlock({ id: 'b', start: '10:00', end: '12:00' }),
      makeBlock({ id: 'c', start: '11:00', end: '13:00' }),
    ];
    expect(getFreeSlots(blocks, 'LU', '07:00', '15:00')).toEqual([
      {
        day: 'LU',
        start: '07:00',
        end: '08:00',
        durationMinutes: 60,
        isLong: true,
      },
      {
        day: 'LU',
        start: '13:00',
        end: '15:00',
        durationMinutes: 120,
        isLong: true,
      },
    ]);
  });

  it('clamps blocks that extend beyond day boundaries', () => {
    const blocks = [makeBlock({ id: 'a', start: '06:00', end: '23:00' })];
    expect(getFreeSlots(blocks, 'LU', '07:00', '22:00')).toEqual([]);
  });
});
