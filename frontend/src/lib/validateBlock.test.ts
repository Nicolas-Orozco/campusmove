import { describe, expect, it } from 'vitest';
import { MOCK_TRAVEL_MINUTES } from '../mocks/calendar';
import type { CalendarBlock } from '../types/calendar';
import { validateBlock } from './validateBlock';

function makeBlock(overrides: Partial<CalendarBlock> = {}): CalendarBlock {
  return {
    id: 'b1',
    kind: 'fixed',
    title: 'Cálculo II',
    tag: 1,
    day: 'LU',
    start: '08:00',
    end: '10:00',
    campus: 'monterrico',
    origin: 'import',
    ...overrides,
  };
}

describe('validateBlock', () => {
  it('accepts a valid block within 07:00-22:00 with no warnings', () => {
    const result = validateBlock(
      {
        title: 'Gimnasio',
        day: 'LU',
        start: '12:00',
        end: '13:30',
        campus: 'san-isidro',
      },
      [makeBlock()],
      MOCK_TRAVEL_MINUTES,
    );
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual({});
    expect(result.warnings).toEqual([]);
  });

  it('blocks empty title, end <= start, and times outside 07:00-22:00', () => {
    const emptyTitle = validateBlock(
      { title: '   ', day: 'LU', start: '10:00', end: '11:00' },
      [],
      MOCK_TRAVEL_MINUTES,
    );
    expect(emptyTitle.valid).toBe(false);
    expect(emptyTitle.errors.title).toBeDefined();

    const reversed = validateBlock(
      { title: 'Estudio', day: 'LU', start: '12:00', end: '12:00' },
      [],
      MOCK_TRAVEL_MINUTES,
    );
    expect(reversed.valid).toBe(false);
    expect(reversed.errors.end).toBeDefined();

    const tooEarly = validateBlock(
      { title: 'Estudio', day: 'LU', start: '06:30', end: '08:00' },
      [],
      MOCK_TRAVEL_MINUTES,
    );
    expect(tooEarly.valid).toBe(false);
    expect(tooEarly.errors.start).toBeDefined();

    const tooLate = validateBlock(
      { title: 'Estudio', day: 'LU', start: '21:00', end: '22:30' },
      [],
      MOCK_TRAVEL_MINUTES,
    );
    expect(tooLate.valid).toBe(false);
    expect(tooLate.errors.end).toBeDefined();
  });

  it('returns overlap and impossible transfer as non-blocking warnings', () => {
    const existing = [
      makeBlock({
        id: 'a',
        title: 'Cálculo II',
        start: '08:00',
        end: '10:00',
        campus: 'monterrico',
      }),
    ];

    const overlap = validateBlock(
      {
        title: 'Taller',
        day: 'LU',
        start: '09:00',
        end: '11:00',
        campus: 'virtual',
      },
      existing,
      MOCK_TRAVEL_MINUTES,
    );
    expect(overlap.valid).toBe(true);
    expect(overlap.warnings).toHaveLength(1);
    expect(overlap.warnings[0].kind).toBe('overlap');

    const transfer = validateBlock(
      {
        title: 'Laboratorio',
        day: 'LU',
        start: '10:15',
        end: '11:15',
        campus: 'villa',
      },
      existing,
      MOCK_TRAVEL_MINUTES,
    );
    expect(transfer.valid).toBe(true);
    expect(transfer.warnings).toHaveLength(1);
    expect(transfer.warnings[0].kind).toBe('transfer');
  });

  it('excludes the block being edited from self-overlap warnings', () => {
    const existing = [
      makeBlock({ id: 'self', kind: 'flexible', title: 'Gimnasio' }),
    ];
    const result = validateBlock(
      {
        title: 'Gimnasio',
        day: 'LU',
        start: '08:00',
        end: '10:00',
        campus: 'monterrico',
      },
      existing,
      MOCK_TRAVEL_MINUTES,
      'self',
    );
    expect(result.valid).toBe(true);
    expect(result.warnings).toEqual([]);
  });
});
