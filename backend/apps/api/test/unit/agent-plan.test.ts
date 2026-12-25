import { generateSchedules, type ScheduleRequest } from '@campusmove/scheduling-engine';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { emptyPlan, relaxations, type Plan } from '../../src/modules/agent/plan.js';
import { mergePlan } from '../../src/modules/agent/tools.js';

const DAYS = ['lunes', 'martes'] as const;
const PLACES = ['norte', 'sur', 'casa'] as const;
const hhmm = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
const COURSE = '00000000-0000-4000-8000-00000000000';

const slot = fc
  .record({
    day: fc.constantFrom(...DAYS),
    from: fc.integer({ min: 8, max: 14 }),
    length: fc.integer({ min: 1, max: 6 }),
  })
  .map(({ day, from, length }) => ({ day, start: hhmm(from), end: hhmm(from + length) }));

const preference = fc.oneof(
  fc.record({
    type: fc.constant('travel' as const),
    maxCampusDays: fc.integer({ min: 0, max: 2 }),
  }),
  fc.record({
    type: fc.constant('balance' as const),
    maxDailyMinutes: fc.constantFrom(60, 180, 360),
  }),
  fc.record({
    type: fc.constant('shift' as const),
    shift: fc.constantFrom('morning' as const, 'afternoon' as const),
  }),
);

const plan: fc.Arbitrary<Plan> = fc
  .record({
    courses: fc.uniqueArray(fc.integer({ min: 0, max: 1 }), { minLength: 1, maxLength: 2 }),
    availability: fc.array(slot, { minLength: 1, maxLength: 4 }),
    commitments: fc.array(
      fc.tuple(slot, fc.constantFrom(...PLACES)).map(([s, place]) => ({ ...s, place })),
      { maxLength: 2 },
    ),
    protectedBlocks: fc.array(slot, { maxLength: 2 }),
    travelTimes: fc.array(
      fc.record({
        from: fc.constantFrom(...PLACES),
        to: fc.constantFrom(...PLACES),
        minutes: fc.constantFrom(0, 30, 90, 180),
      }),
      { maxLength: 3 },
    ),
    preferences: fc.uniqueArray(preference, { selector: (p) => p.type, maxLength: 2 }),
    required: fc.boolean(),
    remote: fc.option(fc.constantFrom(...PLACES), { nil: undefined }),
  })
  .map(({ courses, preferences, required, remote, ...rest }) => ({
    ...rest,
    courses: courses.map((i) => ({ courseId: `${COURSE}${String(i)}` })),
    preferences: preferences.map((p) => ({ ...p, required, weight: 1 })),
    ...(remote !== undefined && { remotePlace: remote }),
  }));

const SECTIONS = [
  { campus: 'norte', modality: 'presencial' as const, day: 'lunes' as const, hour: 9 },
  { campus: 'sur', modality: 'presencial' as const, day: 'lunes' as const, hour: 13 },
  { campus: null, modality: 'virtual' as const, day: 'martes' as const, hour: 10 },
  { campus: 'norte', modality: 'presencial' as const, day: 'martes' as const, hour: 15 },
];
const minutes = (value: string) => Number(value.slice(0, 2)) * 60;

/** Qué combinaciones de secciones admite el motor con un borrador. */
function feasible(input: Plan): Set<string> {
  const result = new Set<string>();
  SECTIONS.forEach((first, i) => {
    SECTIONS.forEach((second, j) => {
      const picks = [first, second];
      const request: ScheduleRequest = {
        courses: input.courses.map(({ courseId }) => {
          const index = Number(courseId.at(-1));
          const pick = picks[index] as (typeof SECTIONS)[number];
          return {
            id: courseId,
            sections: [
              {
                id: courseId,
                code: 'A',
                modality: pick.modality,
                campus: pick.campus,
                vacancies: null,
                sessions: [
                  {
                    id: courseId,
                    day: pick.day,
                    start: pick.hour * 60,
                    end: (pick.hour + 2) * 60,
                    asynchronous: false,
                    frequency: null,
                  },
                ],
              },
            ],
          };
        }),
        availability: input.availability.map((w) => ({
          day: w.day,
          start: minutes(w.start),
          end: minutes(w.end),
        })),
        commitments: input.commitments.map((w) => ({
          day: w.day,
          start: minutes(w.start),
          end: minutes(w.end),
          place: w.place as string,
        })),
        protectedBlocks: input.protectedBlocks.map((w) => ({
          day: w.day,
          start: minutes(w.start),
          end: minutes(w.end),
        })),
        travelTimes: input.travelTimes,
        ...(input.remotePlace !== undefined && { remotePlace: input.remotePlace }),
        preferences: input.preferences as NonNullable<ScheduleRequest['preferences']>,
      };
      // Las combinaciones se identifican por los cursos que están en los dos borradores.
      if (generateSchedules(request).outcome === 'found') result.add(`${String(i)}-${String(j)}`);
    });
  });
  return result;
}

describe('relajaciones', () => {
  it('si no detecta ninguna, el cambio no admite ningún horario nuevo', async () => {
    let checked = 0;
    const field = fc.constantFrom(
      'availability',
      'commitments',
      'protectedBlocks',
      'travelTimes',
      'preferences',
      'remotePlace',
    );
    await fc.assert(
      fc.property(plan, plan, field, fc.boolean(), (before, other, key, append) => {
        // Cambia un solo campo: así cada comprobación del detector queda expuesta por separado.
        const current = before[key];
        const next = other[key];
        const value =
          append && Array.isArray(current) && Array.isArray(next) && key !== 'preferences'
            ? [...current, ...next]
            : next;
        const after = Object.fromEntries(
          Object.entries({ ...before, [key]: value }).filter(([, item]) => item !== undefined),
        ) as Plan;
        if (relaxations(before, after).length > 0) return;
        checked += 1;
        const allowed = feasible(before);
        for (const combination of feasible(after)) expect(allowed).toContain(combination);
      }),
      { numRuns: 3000 },
    );
    expect(checked).toBeGreaterThan(50);
  }, 60_000);

  const base: Plan = {
    ...emptyPlan(),
    availability: [{ day: 'lunes', start: '08:00', end: '18:00' }],
    commitments: [{ day: 'lunes', start: '09:00', end: '12:00', place: 'Trabajo' }],
    protectedBlocks: [{ day: 'lunes', start: '13:00', end: '14:00' }],
    preferences: [{ type: 'travel', maxCampusDays: 2, required: true, weight: 1 }],
  };

  it.each([
    ['ampliar disponibilidad', { availability: [{ day: 'martes', start: '08:00', end: '09:00' }] }],
    ['quitar un compromiso', { commitments: [] }],
    ['quitar un bloque protegido', { protectedBlocks: [] }],
    [
      'volver flexible una obligatoria',
      { preferences: [{ type: 'travel', required: false, weight: 9 }] },
    ],
    [
      'subir el límite',
      { preferences: [{ type: 'travel', maxCampusDays: 3, required: true, weight: 1 }] },
    ],
  ] satisfies [string, Partial<Plan>][])('detecta %s', (_, patch) => {
    expect(relaxations(base, { ...base, ...patch })).toHaveLength(1);
  });

  it('detecta un traslado acortado o borrado y un cambio de lugar remoto', () => {
    const before: Plan = {
      ...base,
      remotePlace: 'casa',
      travelTimes: [{ from: 'casa', to: 'norte', minutes: 60 }],
    };
    for (const patch of [
      { travelTimes: [{ from: 'casa', to: 'norte', minutes: 10 }] },
      { travelTimes: [{ from: 'norte', to: 'casa', minutes: 10 }] },
      { travelTimes: [] },
      { remotePlace: 'norte' },
    ]) {
      expect(relaxations(before, { ...before, ...patch })).toHaveLength(1);
    }
  });

  it('permite la primera configuración y endurecerla', () => {
    expect(relaxations(emptyPlan(), base)).toEqual([]);
    expect(
      relaxations(base, {
        ...base,
        availability: [{ day: 'lunes', start: '09:00', end: '17:00' }],
        preferences: [{ type: 'travel', maxCampusDays: 1, required: true, weight: 1 }],
      }),
    ).toEqual([]);
  });
});

describe('actualización del borrador', () => {
  it('quita lo que no corresponde a cada preferencia y rechaza datos no válidos', () => {
    const merged = mergePlan(emptyPlan(), {
      preferences: [{ type: 'shift', required: false, shift: 'morning', maxDays: 2 }],
    });
    expect(merged).toMatchObject({
      preferences: [{ type: 'shift', shift: 'morning', weight: 1, required: false }],
    });
    expect(mergePlan(emptyPlan(), { preferences: [{ type: 'travel', required: true }] })).toBe(
      'Falta maxCampusDays.',
    );
    expect(
      mergePlan(emptyPlan(), { availability: [{ day: 'lunes', start: '18:00', end: '08:00' }] }),
    ).toContain('Datos no válidos');
  });
});
