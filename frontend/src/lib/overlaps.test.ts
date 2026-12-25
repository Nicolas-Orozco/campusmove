import { describe, expect, it } from 'vitest';
import type { CalendarBlock } from '../types/calendar';
import { findOverlaps } from './overlaps';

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

describe('findOverlaps', () => {
  it('returns empty array when no blocks overlap', () => {
    const blocks = [
      makeBlock({ id: 'a', start: '08:00', end: '10:00' }),
      makeBlock({ id: 'b', start: '11:00', end: '13:00' }),
    ];
    expect(findOverlaps(blocks)).toEqual([]);
  });

  it('ignores contiguous blocks touching at the boundary', () => {
    const blocks = [
      makeBlock({ id: 'a', start: '08:00', end: '10:00' }),
      makeBlock({ id: 'b', start: '10:00', end: '12:00' }),
    ];
    expect(findOverlaps(blocks)).toEqual([]);
  });

  it('ignores identical hours on different days', () => {
    const blocks = [
      makeBlock({ id: 'a', day: 'LU', start: '08:00', end: '10:00' }),
      makeBlock({ id: 'b', day: 'MA', start: '08:00', end: '10:00' }),
    ];
    expect(findOverlaps(blocks)).toEqual([]);
  });

  it('detects partial and contained overlaps on the same day', () => {
    const a = makeBlock({ id: 'a', start: '08:00', end: '11:00' });
    const b = makeBlock({ id: 'b', start: '10:00', end: '12:00' });
    const c = makeBlock({ id: 'c', start: '08:30', end: '09:30' });

    const overlaps = findOverlaps([a, b, c]);
    expect(overlaps).toHaveLength(2);
    expect(overlaps[0]).toMatchObject({
      day: 'LU',
      start: '10:00',
      end: '11:00',
    });
    expect(overlaps[1]).toMatchObject({
      day: 'LU',
      start: '08:30',
      end: '09:30',
    });
  });

  it('returns empty array for empty input', () => {
    expect(findOverlaps([])).toEqual([]);
  });
});
