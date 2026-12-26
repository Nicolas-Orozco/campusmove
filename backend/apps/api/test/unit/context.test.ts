import { describe, expect, it } from 'vitest';
import {
  describeInterests,
  isUnavailable,
  unavailablePeriods,
  planFromContext,
  scheduleEffects,
} from '../../src/modules/context/effects.js';
import { studentContextSchema } from '../../src/modules/context/schema.js';
import { emptyPlan } from '../../src/modules/agent/plan.js';
import type { Snapshot } from '../../src/modules/scheduling/runs.js';

const gym = { day: 'lunes' as const, start: '18:00', end: '19:00', place: 'Gimnasio' };

describe('contexto declarado', () => {
  it.each([
    ['texto libre general', { notes: 'Me cuesta madrugar' }],
    ['una categoría inventada', { activities: { salud: { interest: 'yes' } } }],
    ['texto dentro de una actividad', { activities: { food: { interest: 'yes', note: 'x' } } }],
    ['una costumbre libre', { afterLastClass: 'ir donde mi abuela' }],
  ])('rechaza %s', (_name, value) => {
    expect(studentContextSchema.safeParse(value).success).toBe(false);
  });

  it('todo es opcional y lo ausente no se inventa', () => {
    expect(studentContextSchema.parse({})).toEqual({});
    expect(planFromContext({})).toEqual(emptyPlan());
    expect(planFromContext({ commitments: [gym] })).toEqual({
      ...emptyPlan(),
      commitments: [gym],
    });
  });

  it('entrega al modelo intereses y costumbre, sin lugares ni horarios', () => {
    const described = describeInterests({
      commitments: [gym],
      homePlace: 'Surco',
      activities: {
        physical: { interest: 'yes', minutes: 60 },
        leisure: { interest: 'no' },
      },
      afterLastClass: 'go_home',
    });
    expect(described).toEqual({
      interesa: ['physical'],
      noSugerir: ['leisure'],
      duraciones: [{ kind: 'physical', minutes: 60 }],
      trasSuUltimaClaseSuele: 'volver a casa',
    });
  });

  it('sin disponibilidad declarada no quita nada; con una vacía, todo', () => {
    expect(unavailablePeriods({})).toEqual([]);
    expect(isUnavailable({}, 'lunes', 0, 1440)).toBe(false);
    expect(isUnavailable({ availability: [] }, 'lunes', 600, 660)).toBe(true);
  });

  it('quita lo que queda fuera de la disponibilidad, también con tramos que se solapan', () => {
    const availability = [
      { day: 'lunes' as const, start: '10:00', end: '12:00' },
      { day: 'lunes' as const, start: '09:00', end: '11:00' },
    ];
    expect(isUnavailable({ availability }, 'lunes', 540, 720)).toBe(false);
    expect(isUnavailable({ availability }, 'lunes', 700, 730)).toBe(true);
    expect(isUnavailable({ availability }, 'martes', 600, 660)).toBe(true);
  });

  it('sin horario confirmado no hay conflictos ni reoptimización', () => {
    expect(scheduleEffects({ commitments: [gym] }, null)).toEqual({
      conflicts: [],
      reoptimization: { needed: false, reasons: [] },
      classNotices: [],
    });
  });
});

describe('clases confirmadas fuera de la disponibilidad declarada', () => {
  // Solo los campos que lee scheduleEffects: una clase el lunes de 08:00 a 10:00.
  const snapshot = {
    input: { commitments: [], protectedBlocks: [] },
    alternative: {
      sections: [
        {
          courseName: 'Cálculo II',
          section: { sessions: [{ day: 'lunes', start: '08:00', end: '10:00' }] },
        },
      ],
    },
  } as unknown as Snapshot;
  const monday = (start: string, end: string) => ({ day: 'lunes' as const, start, end });
  const reasons = (availability?: ReturnType<typeof monday>[]) =>
    scheduleEffects(availability ? { availability } : {}, snapshot).reoptimization.reasons;

  it.each([
    ['omitida', undefined],
    ['que la cubre justo', [monday('08:00', '10:00')]],
    ['en tramos contiguos', [monday('09:00', '10:00'), monday('08:00', '09:00')]],
    ['en tramos solapados', [monday('07:00', '09:30'), monday('09:00', '11:00')]],
  ])('no avisa con disponibilidad %s', (_name, availability) => {
    expect(reasons(availability)).toEqual([]);
  });

  it.each([
    ['vacía', []],
    ['que solo cubre el inicio', [monday('07:00', '09:00')]],
    ['que solo cubre el final', [monday('09:00', '12:00')]],
    ['con un hueco en medio', [monday('08:00', '08:45'), monday('09:00', '10:00')]],
    ['solo en otro día', [{ ...monday('08:00', '10:00'), day: 'martes' as never }]],
  ])('avisa con disponibilidad %s', (_name, availability) => {
    expect(reasons(availability)).toEqual([
      expect.stringContaining('Cálculo II (lunes 08:00-10:00)'),
    ]);
  });
});
