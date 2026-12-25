/**
 * Comparación contra fuerza bruta. El oráculo decide la viabilidad simulando cada día minuto a
 * minuto, sin usar el código de intervalos ni de traslados del motor.
 */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  generateSchedules,
  type Day,
  type Interval,
  type ScheduleRequest,
  type Section,
} from '../../src/index.js';

const DAY_NAMES: Day[] = ['lunes', 'martes'];
const PLACES = ['norte', 'sur'];
const SLOT = 60;

const interval: fc.Arbitrary<Interval> = fc
  .record({
    day: fc.constantFrom(...DAY_NAMES),
    from: fc.integer({ min: 8, max: 15 }),
    length: fc.integer({ min: 1, max: 3 }),
  })
  .map(({ day, from, length }) => ({ day, start: from * SLOT, end: (from + length) * SLOT }));

const scenario = fc
  .record({
    courses: fc.array(
      fc.array(
        fc.record({
          campus: fc.constantFrom(...PLACES),
          times: fc.array(interval, { minLength: 1, maxLength: 2 }),
          /** La primera sesión se cursa a distancia, desde un lugar no declarado. */
          virtualFirst: fc.boolean(),
        }),
        { minLength: 1, maxLength: 4 },
      ),
      { minLength: 1, maxLength: 4 },
    ),
    commitments: fc.array(
      fc.tuple(interval, fc.constantFrom(...PLACES)).map(([i, place]) => ({ ...i, place })),
      { maxLength: 2 },
    ),
    protectedBlocks: fc.array(interval, { maxLength: 1 }),
    travel: fc.constantFrom(0, 30, 60, 90, 150),
    maxDailyMinutes: fc.option(fc.integer({ min: 2, max: 6 }).map((n) => n * SLOT)),
  })
  .map(({ courses, commitments, protectedBlocks, travel, maxDailyMinutes }) => {
    const request: ScheduleRequest = {
      availability: DAY_NAMES.map((day) => ({ day, start: 8 * SLOT, end: 18 * SLOT })),
      courses: courses.map((sections, c) => ({
        id: `c${String(c)}`,
        sections: sections.map(({ campus, times, virtualFirst }, s) => ({
          id: `c${String(c)}-s${String(s)}`,
          code: `s${String(s)}`,
          modality: 'hibrida' as const,
          campus,
          vacancies: null,
          sessions: times.map((time, i) => ({
            id: String(i),
            ...time,
            asynchronous: false,
            frequency: null,
            modality: virtualFirst && i === 0 ? ('virtual' as const) : null,
          })),
        })),
      })),
      commitments,
      protectedBlocks,
      travelTimes: [{ from: 'norte', to: 'sur', minutes: travel }],
      preferences:
        maxDailyMinutes === null ? [] : [{ type: 'balance', required: true, maxDailyMinutes }],
    };
    return { request, travel, maxDailyMinutes };
  });

type Scenario = typeof scenario extends fc.Arbitrary<infer T> ? T : never;

function feasible(sections: Section[], { request, travel, maxDailyMinutes }: Scenario): boolean {
  return DAY_NAMES.every((day) => {
    const busy: (string | undefined)[] = [];
    const places: ({ place: string; isClass: boolean; start: number; end: number } | null)[] = [];
    let classMinutes = 0;
    const occupy = (start: number, end: number, kind: string) => {
      for (let m = start; m < end; m++) busy[m] = kind;
    };
    for (const item of [...(request.commitments ?? []), ...(request.protectedBlocks ?? [])]) {
      if (item.day !== day) continue;
      occupy(item.start, item.end, 'fixed');
      if ('place' in item) {
        places.push({ ...item, place: item.place as string, isClass: false });
      }
    }
    for (const section of sections) {
      for (const { start, end, day: on, modality } of section.sessions) {
        if (on !== day || start === null || end === null) continue;
        if (start < 8 * SLOT || end > 18 * SLOT) return false;
        for (let m = start; m < end; m++) if (busy[m] !== undefined) return false;
        occupy(start, end, 'class');
        classMinutes += end - start;
        if (modality !== 'virtual') {
          places.push({ place: section.campus ?? '', isClass: true, start, end });
        }
      }
    }
    if (maxDailyMinutes !== null && classMinutes > maxDailyMinutes) return false;
    return places.every((a) =>
      places.every((b) => {
        if (!a || !b || a.place === b.place || b.start < a.end) return true;
        if (!a.isClass && !b.isClass) return true;
        let free = 0;
        for (let m = a.end; m < b.start; m++) if (busy[m] === undefined) free++;
        return free >= travel;
      }),
    );
  });
}

function bruteForce(input: Scenario): Set<string> {
  let combinations: Section[][] = [[]];
  for (const course of input.request.courses) {
    combinations = combinations.flatMap((partial) =>
      course.sections.map((section) => [...partial, section]),
    );
  }
  return new Set(combinations.filter((c) => feasible(c, input)).map(timetable));
}

/** Identidad de un horario: las secciones equivalentes cuentan una sola vez. */
const timetable = (sections: Section[]) =>
  JSON.stringify(
    sections.map((s) => [
      s.campus,
      s.sessions.map((x) => [x.day, x.start, x.end, x.modality]).sort(),
    ]),
  );

const chosen = (request: ScheduleRequest, ids: string[]) =>
  ids.map((id, i) => request.courses[i]?.sections.find((s) => s.id === id) as Section);

describe('contra fuerza bruta', () => {
  it('devuelve las mismas soluciones y los mismos contadores', async () => {
    await fc.assert(
      fc.property(scenario, (input) => {
        const expected = bruteForce(input);
        // Sin poda por puntuación: aquí se cuentan todas las soluciones.
        const result = generateSchedules({ ...input.request, boundByScore: false });
        const found = result.alternatives.map((a) =>
          timetable(
            chosen(
              input.request,
              a.selections.map((s) => s.sectionId),
            ),
          ),
        );
        expect(result.exhaustive).toBe(true);
        expect(result.stats.feasibleCombinations).toBe(expected.size);
        expect(found).toHaveLength(Math.min(5, expected.size));
        expect(new Set(found).size).toBe(found.length);
        for (const item of found) expect(expected).toContain(item);
        expect(result.outcome).toBe(expected.size > 0 ? 'found' : 'infeasible');
      }),
      { numRuns: 500 },
    );
  });

  it('devuelve las K de mayor puntuación', async () => {
    await fc.assert(
      fc.property(scenario, fc.integer({ min: 1, max: 10 }), (input, weight) => {
        const preferences: ScheduleRequest['preferences'] = [
          ...(input.request.preferences ?? []),
          { type: 'shift', shift: 'morning', required: false, weight },
          { type: 'distribution', mode: 'spread', required: false, weight: 3 },
          { type: 'freeTime', minMinutes: 90, required: false, weight: 2 },
        ];
        const request = { ...input.request, preferences };
        const top = generateSchedules(request).alternatives.map((a) => a.score);
        // Puntúa por separado cada combinación viable, dejando una sola sección por curso.
        let combinations: Section[][] = [[]];
        for (const course of request.courses) {
          combinations = combinations.flatMap((p) => course.sections.map((s) => [...p, s]));
        }
        const all = new Map<string, number>();
        for (const combination of combinations.filter((c) => feasible(c, input))) {
          const single = generateSchedules({
            ...request,
            courses: request.courses.map((c, i) => ({
              ...c,
              sections: [combination[i] as Section],
            })),
          }).alternatives[0];
          all.set(timetable(combination), single?.score ?? -1);
        }
        expect(top).toEqual([...all.values()].sort((a, b) => b - a).slice(0, 5));
      }),
      { numRuns: 100 },
    );
  });

  it('no depende del orden de la entrada', async () => {
    await fc.assert(
      fc.property(scenario, ({ request }) => {
        const shuffled: ScheduleRequest = {
          ...request,
          availability: [...request.availability].reverse(),
          commitments: [...(request.commitments ?? [])].reverse(),
          courses: [...request.courses]
            .reverse()
            .map((c) => ({ ...c, sections: [...c.sections].reverse() })),
        };
        const a = generateSchedules(request);
        const b = generateSchedules(shuffled);
        expect(b.alternatives).toEqual(a.alternatives);
        expect(b.stats).toEqual(a.stats);
      }),
      { numRuns: 200 },
    );
  });

  it('con presupuesto limitado nunca inventa soluciones ni su ausencia', async () => {
    await fc.assert(
      fc.property(scenario, fc.integer({ min: 1, max: 8 }), (input, maxNodes) => {
        const expected = bruteForce(input);
        const result = generateSchedules({ ...input.request, maxNodes });
        expect(result.stats.nodesExplored).toBeLessThanOrEqual(maxNodes);
        if (result.outcome === 'infeasible') expect(expected.size).toBe(0);
        if (result.outcome === 'found') expect(expected.size).toBeGreaterThan(0);
        if (!result.exhaustive) expect(result.outcome).not.toBe('infeasible');
      }),
      { numRuns: 300 },
    );
  });
});

describe('espacios libres', () => {
  it('no pisan nada, caben en la disponibilidad y, sin traslados, no se pierde ningún minuto', async () => {
    await fc.assert(
      fc.property(scenario, ({ request }) => {
        for (const travelTimes of [request.travelTimes ?? [], []]) {
          const result = generateSchedules({ ...request, travelTimes });
          for (const alternative of result.alternatives) {
            const sessions = alternative.selections.flatMap(
              (selection, i) =>
                request.courses[i]?.sections.find((s) => s.id === selection.sectionId)?.sessions ??
                [],
            );
            const busy = [
              ...sessions,
              ...(request.commitments ?? []),
              ...(request.protectedBlocks ?? []),
            ];
            for (const { day } of request.availability) {
              for (let minute = 8 * SLOT; minute < 18 * SLOT; minute += 15) {
                const covers = (item: {
                  day: Day | null;
                  start: number | null;
                  end: number | null;
                }) => item.day === day && (item.start ?? 0) <= minute && minute < (item.end ?? 0);
                const free = alternative.freeSlots.some(covers);
                const taken = busy.some(covers);
                expect(free && taken).toBe(false);
                if (travelTimes.length === 0) expect(free).toBe(!taken);
              }
            }
            expect(
              alternative.freeSlots.every((s) => s.start >= 8 * SLOT && s.end <= 18 * SLOT),
            ).toBe(true);
          }
        }
      }),
      { numRuns: 200 },
    );
  });
});
