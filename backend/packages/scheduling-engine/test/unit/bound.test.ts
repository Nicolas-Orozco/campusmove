/** La poda por puntuación no puede cambiar ni una alternativa respecto de explorarlo todo. */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { generateSchedules, type Day, type ScheduleRequest } from '../../src/index.js';

const WEEK: Day[] = ['lunes', 'martes', 'miercoles', 'jueves'];
const HOUR = 60;

const session = fc.record({
  day: fc.constantFrom(...WEEK),
  from: fc.integer({ min: 8, max: 20 }),
  length: fc.integer({ min: 1, max: 3 }),
  modality: fc.constantFrom(null, null, null, 'virtual' as const, 'presencial' as const),
  asynchronous: fc.constantFrom(false, false, false, false, true),
});

const section = fc.record({
  modality: fc.constantFrom('presencial' as const, 'virtual' as const, 'hibrida' as const, null),
  campus: fc.constantFrom('norte', 'sur', null),
  sessions: fc.array(session, { minLength: 1, maxLength: 3 }),
});

const strength = fc.record({
  required: fc.constantFrom(false, false, false, false, false, true),
  weight: fc.integer({ min: 1, max: 10 }),
});

/** Cada tipo aparece como mucho una vez; los límites obligatorios son holgados. */
const preferences = fc
  .tuple(
    fc.option(
      fc.record({
        type: fc.constant('shift' as const),
        shift: fc.constantFrom('morning' as const, 'afternoon' as const, 'evening' as const),
      }),
    ),
    fc.option(
      fc.record({
        type: fc.constant('modality' as const),
        modality: fc.constantFrom('presencial' as const, 'virtual' as const),
      }),
    ),
    fc.option(fc.constant({ type: 'travel' as const, maxCampusDays: 3 })),
    fc.option(
      fc.record({
        type: fc.constant('distribution' as const),
        mode: fc.constantFrom('concentrate' as const, 'spread' as const),
        maxDays: fc.constant(3),
        minDays: fc.constant(2),
      }),
    ),
    fc.option(fc.constant({ type: 'freeTime' as const, minMinutes: 120, minWeeklyMinutes: 600 })),
    fc.option(fc.constant({ type: 'balance' as const, maxDailyMinutes: 360 })),
  )
  .chain((items) => {
    const present = items.filter((item) => item !== null);
    return fc
      .array(strength, { minLength: present.length, maxLength: present.length })
      .map((strengths) =>
        present.map((item, i) => {
          const chosen = strengths[i] ?? { required: false, weight: 1 };
          return { ...item, ...chosen };
        }),
      );
  });

const request: fc.Arbitrary<ScheduleRequest> = fc
  .record({
    courses: fc.array(fc.array(section, { minLength: 1, maxLength: 6 }), {
      minLength: 1,
      maxLength: 5,
    }),
    preferences,
    maxResults: fc.integer({ min: 1, max: 5 }),
    remote: fc.boolean(),
  })
  .map(({ courses, preferences, maxResults, remote }) => ({
    availability: WEEK.map((day) => ({ day, start: 8 * HOUR, end: 23 * HOUR })),
    courses: courses.map((sections, c) => ({
      id: `c${String(c)}`,
      sections: sections.map(({ sessions, ...rest }, s) => ({
        ...rest,
        id: `c${String(c)}-s${String(s)}`,
        code: `s${String(s)}`,
        vacancies: null,
        sessions: sessions.map(({ day, from, length, ...flags }, i) => ({
          ...flags,
          id: String(i),
          day,
          start: from * HOUR,
          end: (from + length) * HOUR,
          frequency: null,
        })),
      })),
    })),
    travelTimes: [{ from: 'norte', to: 'sur', minutes: 60 }],
    ...(remote && { remotePlace: 'casa' }),
    preferences,
    maxResults,
  }));

describe('poda por puntuación', () => {
  it('devuelve exactamente las mismas alternativas que la búsqueda sin poda', async () => {
    let pruned = 0;
    await fc.assert(
      fc.property(request, (input) => {
        const full = generateSchedules({ ...input, boundByScore: false });
        const bounded = generateSchedules(input);
        expect(full.exhaustive && bounded.exhaustive).toBe(true);
        expect(bounded.outcome).toBe(full.outcome);
        expect(bounded.alternatives).toEqual(full.alternatives);
        expect(bounded.stats.nodesExplored).toBeLessThanOrEqual(full.stats.nodesExplored);
        pruned += bounded.stats.boundPruned;
      }),
      { numRuns: 1500 },
    );
    // Sin esto, la propiedad podría pasar sin que la poda llegue a actuar.
    expect(pruned).toBeGreaterThan(100);
  }, 60_000);
});
