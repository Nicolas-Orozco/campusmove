import { describe, expect, it } from 'vitest';
import { MOCK_TRAVEL_MINUTES } from '../mocks/calendar';
import type { CalendarBlock } from '../types/calendar';
import { getAlertBlockIds, getScheduleAlerts } from './alerts';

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

describe('getScheduleAlerts', () => {
  it('returns empty list when there are no conflicts', () => {
    const blocks = [
      makeBlock({
        id: 'a',
        title: 'Cálculo',
        start: '08:00',
        end: '10:00',
        campus: 'monterrico',
      }),
      makeBlock({
        id: 'b',
        title: 'Física',
        start: '11:00',
        end: '13:00',
        campus: 'san-isidro',
      }),
    ];
    expect(getScheduleAlerts(blocks, MOCK_TRAVEL_MINUTES)).toEqual([]);
  });

  it('reports overlap alerts without duplicating them as transfer alerts', () => {
    const blocks = [
      makeBlock({
        id: 'a',
        title: 'Cálculo',
        start: '09:00',
        end: '11:00',
        campus: 'monterrico',
      }),
      makeBlock({
        id: 'b',
        title: 'Física',
        start: '10:00',
        end: '12:00',
        campus: 'villa',
      }),
    ];
    const alerts = getScheduleAlerts(blocks, MOCK_TRAVEL_MINUTES);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].kind).toBe('overlap');
    expect(alerts[0].message).toContain('Cálculo');
    expect(alerts[0].message).toContain('Física');
    expect(getAlertBlockIds(alerts)).toEqual(new Set(['a', 'b']));
  });

  it('reports impossible transfers with actionable message', () => {
    const blocks = [
      makeBlock({
        id: 'a',
        title: 'Física I',
        start: '09:00',
        end: '11:00',
        campus: 'monterrico',
      }),
      makeBlock({
        id: 'b',
        title: 'Comunicación',
        start: '11:30',
        end: '13:00',
        campus: 'villa',
      }),
    ];
    const alerts = getScheduleAlerts(blocks, MOCK_TRAVEL_MINUTES);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].kind).toBe('transfer');
    expect(alerts[0].message).toContain('Monterrico');
    expect(alerts[0].message).toContain('Villa');
    expect(alerts[0].message).toContain('30 min libres, 50 de traslado');
    expect(getAlertBlockIds(alerts)).toEqual(new Set(['a', 'b']));
  });
});
