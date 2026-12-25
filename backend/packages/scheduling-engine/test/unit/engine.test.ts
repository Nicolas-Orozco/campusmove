import { describe, expect, it } from 'vitest';
import { generateSchedules, InvalidRequestError, type ScheduleRequest } from '../../src/index.js';
import { block, course, h, section, session, WEEK } from './support.js';

const run = (request: Partial<ScheduleRequest> & Pick<ScheduleRequest, 'courses'>) =>
  generateSchedules({ availability: WEEK, ...request });

const picks = (result: ReturnType<typeof run>) =>
  result.alternatives.map((a) => a.selections.map((s) => s.sectionId));

const reasons = (result: ReturnType<typeof run>) =>
  Object.fromEntries(result.excludedSections.map((e) => [e.sectionId, e.reasons]));

const lunes = (id: string, start: number, end: number, patch = {}) =>
  section(id, [session('lunes', start, end)], patch);

describe('cruces y secciones', () => {
  it('descarta un cruce simple y conserva clases contiguas', () => {
    const result = run({
      courses: [
        course('c1', lunes('a', 8, 10)),
        course('c2', lunes('b', 9, 11), lunes('c', 10, 12)),
      ],
    });
    expect(picks(result)).toEqual([['a', 'c']]);
  });

  it('resuelve cruces múltiples entre tres cursos', () => {
    const result = run({
      courses: [
        course('c1', lunes('a1', 8, 10), lunes('a2', 10, 12)),
        course('c2', lunes('b1', 8, 10), lunes('b2', 10, 12)),
        course('c3', lunes('d', 8, 10)),
      ],
    });
    expect(result.outcome).toBe('infeasible');
    expect(result.exhaustive).toBe(true);
    // Cada par tiene solución; el conflicto es del conjunto.
    expect(result.diagnosis.incompatibleCoursePairs).toEqual([]);
  });

  it('exige que quepan todas las sesiones de una sección', () => {
    const result = run({
      courses: [
        course('c1', section('a', [session('lunes', 8, 10), session('jueves', 14, 16)])),
        course(
          'c2',
          section('b', [session('martes', 8, 10), session('jueves', 15, 17)]),
          section('c', [session('martes', 8, 10), session('viernes', 15, 17)]),
        ),
      ],
    });
    expect(picks(result)).toEqual([['a', 'c']]);
  });

  it('informa los pares incompatibles cuando no hay solución', () => {
    const result = run({
      courses: [course('c1', lunes('a', 8, 10)), course('c2', lunes('b', 9, 11))],
    });
    expect(result).toMatchObject({ outcome: 'infeasible', exhaustive: true, alternatives: [] });
    expect(result.diagnosis.incompatibleCoursePairs).toEqual([['c1', 'c2']]);
  });

  it('excluye con motivo las secciones que no pueden usarse', () => {
    const result = run({
      courses: [
        {
          ...course(
            'c1',
            lunes('full', 8, 10, { vacancies: 0 }),
            lunes('remote', 8, 10, { modality: 'virtual' }),
            lunes('unknown', 8, 10, { modality: null }),
            lunes('late', 22, 24),
            section('empty', []),
          ),
          modalities: ['presencial'],
        },
      ],
    });
    expect(result.outcome).toBe('infeasible');
    expect(result.diagnosis.coursesWithoutOptions).toEqual(['c1']);
    expect(reasons(result)).toEqual({
      full: ['no_vacancies'],
      remote: ['modality'],
      unknown: ['modality'],
      late: ['outside_availability'],
      empty: ['missing_schedule'],
    });
  });

  it('agrupa secciones con el mismo horario para no repetir propuestas', () => {
    const result = run({ courses: [course('c1', lunes('b', 8, 10), lunes('a', 8, 10))] });
    expect(result.alternatives).toHaveLength(1);
    expect(result.alternatives[0]?.selections[0]).toMatchObject({
      sectionId: 'a',
      equivalentSectionIds: ['b'],
    });
  });

  it('no impone horario a las sesiones asíncronas', () => {
    const online = section('b', [
      { id: 'x', day: null, start: null, end: null, asynchronous: true, frequency: null },
    ]);
    const result = run({ courses: [course('c1', lunes('a', 8, 10)), course('c2', online)] });
    expect(result.outcome).toBe('found');
  });
});

describe('compromisos, bloques y traslados', () => {
  const courses = [course('c1', lunes('am', 8, 10), lunes('pm', 16, 18))];

  it('respeta el horario laboral y los bloques protegidos', () => {
    expect(picks(run({ courses, commitments: [block('lunes', 9, 13)] }))).toEqual([['pm']]);
    expect(picks(run({ courses, protectedBlocks: [block('lunes', 17, 19)] }))).toEqual([['am']]);
  });

  const commute = {
    courses,
    commitments: [{ ...block('lunes', 11, 15), place: 'Trabajo' }],
  };

  it('descarta un traslado insuficiente y acepta uno justo', () => {
    const tight = run({
      ...commute,
      travelTimes: [{ from: 'trabajo', to: 'monterrico', minutes: 61 }],
    });
    expect(picks(tight)).toEqual([]);
    expect(reasons(tight)).toEqual({ am: ['travel'], pm: ['travel'] });
    const exact = run({
      ...commute,
      travelTimes: [{ from: 'Trabajo', to: 'Monterrico', minutes: 60 }],
    });
    expect(picks(exact)).toHaveLength(2);
  });

  it('no permite trasladarse durante un bloque protegido', () => {
    const result = run({
      courses: [
        course('c1', lunes('a', 8, 10)),
        course('c2', lunes('b', 11, 13, { campus: 'Sur' })),
      ],
      protectedBlocks: [{ day: 'lunes', start: h(10), end: h(10, 30) }],
      travelTimes: [{ from: 'Monterrico', to: 'Sur', minutes: 45 }],
    });
    expect(result.outcome).toBe('infeasible');
  });

  it('no inventa traslados desconocidos y avisa, también para clases virtuales', () => {
    const request = {
      courses: [
        course('c1', lunes('a', 8, 10)),
        course('c2', lunes('b', 10, 12, { modality: 'virtual' })),
      ],
    };
    const unknown = run(request);
    expect(unknown.alternatives[0]?.warnings).toEqual([{ code: 'unknown_place', sectionId: 'b' }]);

    const declared = run({
      ...request,
      remotePlace: 'casa',
    });
    expect(declared.alternatives[0]?.warnings).toEqual([
      { code: 'unknown_travel', places: ['monterrico', 'casa'] },
    ]);
    const known = run({
      ...request,
      remotePlace: 'casa',
      travelTimes: [{ from: 'casa', to: 'Monterrico', minutes: 30 }],
    });
    expect(known.outcome).toBe('infeasible');
  });
});

describe('preferencias y puntuación', () => {
  const courses = [course('c1', lunes('am', 8, 10), lunes('pm', 14, 16))];

  it('ordena por la preferencia y desglosa la puntuación', () => {
    const result = run({
      courses,
      preferences: [{ type: 'shift', shift: 'afternoon', required: false, weight: 3 }],
    });
    expect(picks(result)).toEqual([['pm'], ['am']]);
    expect(result.alternatives.map((a) => a.score)).toEqual([100, 0]);
    expect(result.alternatives[0]?.breakdown).toEqual([
      { type: 'shift', weight: 3, satisfaction: 1, points: 100 },
    ]);
  });

  it('pondera preferencias contradictorias según su peso', () => {
    const result = run({
      courses: [
        course(
          'c1',
          lunes('am-virtual', 8, 10, { modality: 'virtual' }),
          lunes('pm-presencial', 14, 16),
        ),
      ],
      preferences: [
        { type: 'shift', shift: 'morning', required: false, weight: 3 },
        { type: 'modality', modality: 'presencial', required: false, weight: 1 },
      ],
    });
    expect(result.alternatives.map((a) => [a.selections[0]?.sectionId, a.score])).toEqual([
      ['am-virtual', 75],
      ['pm-presencial', 25],
    ]);
  });

  it('trata como restricción una preferencia obligatoria', () => {
    const result = run({
      courses,
      preferences: [{ type: 'shift', shift: 'morning', required: true }],
    });
    expect(picks(result)).toEqual([['am']]);
    expect(reasons(result)).toEqual({ pm: ['shift'] });
  });

  const days = [
    course('c1', lunes('a', 8, 10)),
    course('c2', lunes('same', 10, 12), section('other', [session('martes', 10, 12)])),
  ];

  it.each([
    ['concentrate', ['a', 'same']],
    ['spread', ['a', 'other']],
  ] as const)('distribución %s', (mode, expected) => {
    const result = run({
      courses: days,
      preferences: [{ type: 'distribution', mode, required: false, weight: 1 }],
    });
    expect(picks(result)[0]).toEqual(expected);
  });

  it.each([
    [{ type: 'travel', maxCampusDays: 1 } as const, ['a', 'same']],
    [{ type: 'distribution', mode: 'spread', minDays: 2 } as const, ['a', 'other']],
    [{ type: 'balance', maxDailyMinutes: 120 } as const, ['a', 'other']],
  ])('límite obligatorio %o', (preference, expected) => {
    const result = run({ courses: days, preferences: [{ ...preference, required: true }] });
    expect(picks(result)).toEqual([expected]);
  });

  it('exige el límite de las preferencias obligatorias', () => {
    expect(() => run({ courses, preferences: [{ type: 'travel', required: true }] })).toThrow(
      InvalidRequestError,
    );
  });
});

describe('espacios libres', () => {
  it('descuenta clases, compromisos, bloques y traslados conocidos', () => {
    const result = run({
      courses: [course('c1', lunes('a', 10, 12))],
      availability: [block('lunes', 7, 22)],
      commitments: [{ ...block('lunes', 15, 18), place: 'Trabajo' }],
      protectedBlocks: [block('lunes', 13, 14)],
      travelTimes: [
        { from: 'Casa', to: 'Monterrico', minutes: 60 },
        { from: 'Monterrico', to: 'Trabajo', minutes: 90 },
        { from: 'Trabajo', to: 'Casa', minutes: 30 },
      ],
      homePlace: 'casa',
    });
    // Ida 9–10; los 90 minutos al trabajo ocupan 14–15 y 12:30–13:00; vuelta 18–18:30.
    expect(result.alternatives[0]?.freeSlots).toEqual([
      block('lunes', 7, 9),
      { day: 'lunes', start: h(12), end: h(12, 30) },
      { day: 'lunes', start: h(18, 30), end: h(22) },
    ]);
  });
});

describe('determinismo', () => {
  it('no depende del orden de compromisos simultáneos en lugares distintos', () => {
    const commitments = ['norte', 'sur'].map((place) => ({ ...block('lunes', 9, 12), place }));
    const request = {
      courses: [course('c1', lunes('a', 14, 16, { campus: 'norte' }))],
      travelTimes: [{ from: 'norte', to: 'sur', minutes: 30 }],
    };
    const first = run({ ...request, commitments });
    const second = run({ ...request, commitments: [...commitments].reverse() });
    expect(second.alternatives).toEqual(first.alternatives);
  });
});

describe('modalidad por sesión y viabilidad', () => {
  const virtualSession = { ...session('lunes', 10, 12), modality: 'virtual' as const };
  const hybrid = section('h', [session('lunes', 8, 10), virtualSession], { modality: 'hibrida' });
  const travel = [{ from: 'casa', to: 'Monterrico', minutes: 30 }];

  it('respeta la modalidad real de cada sesión de una híbrida', () => {
    // La segunda sesión es virtual desde casa: no hay tiempo para llegar.
    const result = run({
      courses: [course('c1', hybrid)],
      remotePlace: 'casa',
      travelTimes: travel,
    });
    expect(result.outcome).toBe('infeasible');
    expect(reasons(result)).toEqual({ h: ['travel'] });
  });

  it('trata como híbrida una sección presencial con una sesión virtual', () => {
    const mixed = section('m', [session('lunes', 8, 10), virtualSession]);
    const result = run({ courses: [{ ...course('c1', mixed), modalities: ['presencial'] }] });
    expect(reasons(result)).toEqual({ m: ['modality'] });
  });

  it('solo supone presencial la híbrida cuando falta el dato', () => {
    const unknown = section('h', [session('lunes', 8, 10)], { modality: 'hibrida' });
    expect(run({ courses: [course('c1', unknown)] }).alternatives[0]?.warnings).toEqual([
      { code: 'hybrid_assumed_onsite', sectionId: 'h' },
    ]);
  });

  it.each([
    ['un traslado sin declarar', { place: 'trabajo' }, false],
    ['un compromiso sin lugar', {}, false],
    ['el mismo lugar', { place: 'Monterrico' }, true],
  ])('marca la viabilidad con %s', (_, where, verified) => {
    const result = run({
      courses: [course('c1', lunes('a', 8, 10))],
      commitments: [{ ...block('lunes', 12, 14), ...where }],
    });
    expect(result.alternatives[0]?.travelVerified).toBe(verified);
  });

  it('descarta cero vacantes, no las desconocidas, y conserva los equivalentes', () => {
    const result = run({
      courses: [
        course(
          'c1',
          lunes('a', 8, 10, { vacancies: 0 }),
          lunes('b', 8, 10),
          lunes('c', 8, 10, { vacancies: 3 }),
        ),
      ],
    });
    expect(reasons(result)).toEqual({ a: ['no_vacancies'] });
    expect(result.alternatives[0]?.selections[0]).toMatchObject({
      sectionId: 'b',
      equivalentSectionIds: ['c'],
    });
  });
});

describe('presupuesto', () => {
  const many = ['c1', 'c2', 'c3'].map((id, i) =>
    course(
      id,
      ...[8, 10, 12, 14].map((start) =>
        section(`${id}-${String(start)}`, [
          session((['lunes', 'martes', 'miercoles'] as const)[i] ?? 'lunes', start, start + 2),
        ]),
      ),
    ),
  );

  it('distingue una búsqueda completa de una limitada', () => {
    const full = run({ courses: many });
    expect(full.stats.boundPruned).toBe(0);
    expect(full).toMatchObject({ outcome: 'found', exhaustive: true });
    expect(full.stats.feasibleCombinations).toBe(64);
    expect(full.alternatives).toHaveLength(5);

    const limited = run({ courses: many, maxNodes: 4 });
    expect(limited).toMatchObject({ outcome: 'found', exhaustive: false });
    expect(limited.stats.nodesExplored).toBe(4);
  });

  it('no afirma que no hay solución si no llegó a comprobarlo', () => {
    expect(run({ courses: many, maxNodes: 1 })).toMatchObject({
      outcome: 'none_in_budget',
      exhaustive: false,
      alternatives: [],
    });
  });
});
