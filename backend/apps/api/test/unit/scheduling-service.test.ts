import type { ScheduleResult } from '@campusmove/scheduling-engine';
import { describe, expect, it } from 'vitest';
import type { ScheduleInput } from '../../src/modules/scheduling/schema.js';
import { createSchedulingService, sessionModality } from '../../src/modules/scheduling/service.js';

const empty: ScheduleResult = {
  outcome: 'infeasible',
  exhaustive: true,
  stats: {
    nodesExplored: 0,
    branchesPruned: 0,
    boundPruned: 0,
    combinationsEvaluated: 0,
    feasibleCombinations: 0,
    maxNodes: 1,
  },
  alternatives: [],
  excludedSections: [],
  diagnosis: { coursesWithoutOptions: [], incompatibleCoursePairs: [] },
};

const input: ScheduleInput = {
  catalogId: 'catalogo',
  courses: [],
  availability: [],
  commitments: [],
  protectedBlocks: [],
  travelTimes: [],
  preferences: [],
  maxResults: 5,
};

describe('límite de búsquedas por estudiante', () => {
  it('admite una a la vez y un máximo por hora', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const service = createSchedulingService({
      getCatalog: () => Promise.resolve({ id: '', importId: '', createdAt: '', courses: [] }),
      engine: () => gate.then(() => empty),
      maxPerHour: 2,
    });

    const first = service.generate('ana', input);
    await expect(service.generate('ana', input)).rejects.toMatchObject({
      status: 429,
      code: 'schedule_in_progress',
    });
    const other = service.generate('beto', input);
    release();
    await Promise.all([first, other]);
    await service.generate('ana', input);
    await expect(service.generate('ana', input)).rejects.toMatchObject({
      code: 'too_many_schedules',
    });
  });
});

describe('modalidad de la sesión', () => {
  it.each(['Aula virtual', 'ONLINE', 'En línea', 'Zoom 3'])('%s es a distancia', (location) => {
    expect(sessionModality(location)).toBe('virtual');
  });

  it.each(['A-301', 'Laboratorio de realidad virtualizada', null])('%s no lo dice', (location) => {
    expect(sessionModality(location)).toBeNull();
  });
});
