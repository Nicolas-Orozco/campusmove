import { describe, expect, it } from 'vitest';
import type { CalendarBlock, TravelMatrix } from '../types/calendar';
import { checkTransfer } from './transfers';

const MATRIX: TravelMatrix = {
  norte: { norte: 0, centro: 35, sur: 50, remoto: 0 },
  centro: { norte: 35, centro: 0, sur: 25, remoto: 0 },
  sur: { norte: 50, centro: 25, sur: 0, remoto: 0 },
  remoto: { norte: 0, centro: 0, sur: 0, remoto: 0 },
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
    campus: 'norte',
    origin: 'import',
    ...overrides,
  };
}

describe('checkTransfer', () => {
  it('treats same campus as feasible even when blocks are contiguous', () => {
    const prev = makeBlock({
      id: 'a',
      campus: 'norte',
      start: '08:00',
      end: '10:00',
    });
    const next = makeBlock({
      id: 'b',
      campus: 'norte',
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
      campus: 'norte',
      start: '09:00',
      end: '11:00',
    });
    const next = makeBlock({
      id: 'b',
      campus: 'sur',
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
      campus: 'norte',
      start: '09:00',
      end: '11:00',
    });
    const next = makeBlock({
      id: 'b',
      campus: 'centro',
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

  it('marks remote and different-day transitions as feasible', () => {
    const prev = makeBlock({
      id: 'a',
      day: 'LU',
      campus: 'norte',
      end: '10:00',
    });
    const remote = makeBlock({
      id: 'b',
      day: 'LU',
      campus: 'remoto',
      start: '10:00',
    });
    const nextDay = makeBlock({
      id: 'c',
      day: 'MA',
      campus: 'sur',
      start: '07:00',
    });

    expect(checkTransfer(prev, remote, MATRIX).reason).toBe('remote');
    expect(checkTransfer(prev, nextDay, MATRIX).reason).toBe('different-day');
  });

  it('marks missing campus as feasible with missing-campus reason', () => {
    const prev = makeBlock({ id: 'a', campus: undefined, end: '10:00' });
    const next = makeBlock({ id: 'b', campus: 'sur', start: '10:00' });
    expect(checkTransfer(prev, next, MATRIX)).toMatchObject({
      feasible: true,
      reason: 'missing-campus',
    });
  });
});
