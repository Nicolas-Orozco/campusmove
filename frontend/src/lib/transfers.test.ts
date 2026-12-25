import { describe, expect, it } from 'vitest';
import type { CalendarBlock, TravelMatrix } from '../types/calendar';
import { checkTransfer } from './transfers';

const MATRIX: TravelMatrix = {
  monterrico: {
    monterrico: 0,
    'san-isidro': 35,
    'san-miguel': 45,
    villa: 50,
    virtual: 0,
  },
  'san-isidro': {
    monterrico: 35,
    'san-isidro': 0,
    'san-miguel': 30,
    villa: 45,
    virtual: 0,
  },
  'san-miguel': {
    monterrico: 45,
    'san-isidro': 30,
    'san-miguel': 0,
    villa: 55,
    virtual: 0,
  },
  villa: {
    monterrico: 50,
    'san-isidro': 45,
    'san-miguel': 55,
    villa: 0,
    virtual: 0,
  },
  virtual: {
    monterrico: 0,
    'san-isidro': 0,
    'san-miguel': 0,
    villa: 0,
    virtual: 0,
  },
};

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

describe('checkTransfer', () => {
  it('treats same campus as feasible even when blocks are contiguous', () => {
    const prev = makeBlock({
      id: 'a',
      campus: 'monterrico',
      start: '08:00',
      end: '10:00',
    });
    const next = makeBlock({
      id: 'b',
      campus: 'monterrico',
      start: '10:00',
      end: '12:00',
    });
    expect(checkTransfer(prev, next, MATRIX)).toEqual({
      feasible: true,
      availableMinutes: 0,
      requiredMinutes: 0,
      deficitMinutes: 0,
      reason: 'same-campus',
    });
  });

  it('detects impossible transfer between different campuses', () => {
    const prev = makeBlock({
      id: 'a',
      campus: 'monterrico',
      start: '09:00',
      end: '11:00',
    });
    const next = makeBlock({
      id: 'b',
      campus: 'villa',
      start: '11:30',
      end: '13:00',
    });
    expect(checkTransfer(prev, next, MATRIX)).toEqual({
      feasible: false,
      availableMinutes: 30,
      requiredMinutes: 50,
      deficitMinutes: 20,
      reason: 'insufficient-time',
    });
  });

  it('detects feasible transfer when gap equals required travel minutes', () => {
    const prev = makeBlock({
      id: 'a',
      campus: 'monterrico',
      start: '09:00',
      end: '11:00',
    });
    const next = makeBlock({
      id: 'b',
      campus: 'san-isidro',
      start: '11:35',
      end: '13:00',
    });
    expect(checkTransfer(prev, next, MATRIX)).toEqual({
      feasible: true,
      availableMinutes: 35,
      requiredMinutes: 35,
      deficitMinutes: 0,
      reason: 'ok',
    });
  });

  it('marks virtual and different-day transitions as feasible', () => {
    const prev = makeBlock({
      id: 'a',
      day: 'LU',
      campus: 'monterrico',
      end: '10:00',
    });
    const remote = makeBlock({
      id: 'b',
      day: 'LU',
      campus: 'virtual',
      start: '10:00',
    });
    const nextDay = makeBlock({
      id: 'c',
      day: 'MA',
      campus: 'villa',
      start: '07:00',
    });

    expect(checkTransfer(prev, remote, MATRIX).reason).toBe('remote');
    expect(checkTransfer(prev, nextDay, MATRIX).reason).toBe('different-day');
  });

  it('marks missing campus as feasible with missing-campus reason', () => {
    const prev = makeBlock({ id: 'a', campus: undefined, end: '10:00' });
    const next = makeBlock({ id: 'b', campus: 'villa', start: '10:00' });
    expect(checkTransfer(prev, next, MATRIX)).toMatchObject({
      feasible: true,
      reason: 'missing-campus',
    });
  });
});
