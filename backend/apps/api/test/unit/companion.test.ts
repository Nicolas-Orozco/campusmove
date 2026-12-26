import { describe, expect, it } from 'vitest';
import { addDays, localTime, toInstant, weekday } from '../../src/modules/companion/clock.js';
import { emptyProfile } from '../../src/modules/companion/profile.js';
import { upcomingSlots } from '../../src/modules/companion/slots.js';
import { validateDraft, type CompanionContext } from '../../src/modules/companion/tools.js';
import type { Snapshot } from '../../src/modules/scheduling/runs.js';

// Solo los campos que se usan; el resto de la instantánea no interviene.
const snapshot = {
  input: {
    commitments: [{ day: 'lunes', start: '14:00', end: '18:00', place: 'Oficina' }],
    preferences: [],
    protectedBlocks: [],
  },
  alternative: {
    sections: [
      {
        courseCode: 'ZZ101',
        courseName: null,
        section: {
          sessions: [{ day: 'lunes', start: '08:00', end: '10:00', asynchronous: false }],
        },
      },
    ],
    freeSlots: [
      { day: 'lunes', start: '07:00', end: '08:00' },
      { day: 'lunes', start: '10:00', end: '14:00' },
      { day: 'lunes', start: '18:00', end: '22:00' },
      { day: 'martes', start: '09:00', end: '09:20' },
    ],
  },
} as unknown as Snapshot;

const MONDAY = '2027-03-15';
const at = (hour: number, minute = 0) => ({ date: MONDAY, minute: hour * 60 + minute });
const view = (slots: ReturnType<typeof upcomingSlots>) =>
  slots.map((s) => [s.id.slice(11), s.end - s.start, s.signals.join()]);

describe('hora de Lima', () => {
  it('cambia de día a las 05:00 UTC y redondea al minuto siguiente', () => {
    expect(localTime(new Date('2027-03-15T04:59:00Z'))).toEqual({
      date: '2027-03-14',
      minute: 1439,
    });
    expect(localTime(new Date('2027-03-15T14:00:01Z'))).toEqual({ date: MONDAY, minute: 541 });
    expect(weekday(MONDAY)).toBe('lunes');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(toInstant(MONDAY, 9 * 60).toISOString()).toBe('2027-03-15T14:00:00.000Z');
  });
});

describe('espacios próximos', () => {
  it('omite lo vencido y lo demasiado corto, y recorta el espacio en curso', () => {
    expect(view(upcomingSlots(snapshot, at(11), [], false))).toEqual([
      ['11:00', 180, 'after_class'],
      ['18:00', 240, 'long_day'],
    ]);
    expect(upcomingSlots(snapshot, at(22), [], true)).toEqual([]);
  });

  it('descuenta lo ya aceptado y marca los pendientes', () => {
    const busy = [{ date: MONDAY, start: 11 * 60, end: 12 * 60 }];
    expect(view(upcomingSlots(snapshot, at(9), busy, true))).toEqual([
      ['10:00', 60, 'pending_task,after_class'],
      ['12:00', 120, 'pending_task'],
      ['18:00', 240, 'pending_task,long_day'],
    ]);
  });
});

describe('validación de una propuesta', () => {
  const context: CompanionContext = {
    enabled: true,
    scheduleId: 's',
    open: [],
    profile: emptyProfile(),
    resetAt: null,
    declared: {},
    contextVersion: 0,
    snapshot,
    slots: upcomingSlots(snapshot, at(10), [], true),
    tasks: [
      { id: 't', title: 'Informe', dueDate: null, estimatedMinutes: null, priority: 'medium' },
    ],
  };
  const base = {
    slotId: `${MONDAY}@10:00`,
    kind: 'task' as const,
    title: 'Otro título',
    reason: 'Vence pronto.',
    minutes: 60,
    taskId: 't',
  };

  it('usa el título del pendiente', () => {
    expect(validateDraft(context, base)).toMatchObject({ title: 'Informe', minutes: 60 });
  });

  it('no repite una actividad sin responder, pero admite otra distinta', () => {
    const open = [{ date: MONDAY, title: 'Informe' }];
    expect(validateDraft({ ...context, open }, base)).toContain('sin responder');
    const other = { ...base, kind: 'rest' as const, title: 'Pausa', taskId: undefined };
    expect(validateDraft({ ...context, open }, other)).toMatchObject({ title: 'Pausa' });
  });

  it.each([
    [{ minutes: 241 }, 'No cabe'],
    [{ minutes: 5 }, 'mínima'],
    [{ slotId: `${MONDAY}@07:00` }, 'ya pasó'],
    [{ taskId: 'x' }, 'no existe'],
    [{ taskId: undefined }, 'taskId'],
    [{ reason: '  ' }, 'justificación'],
  ])('rechaza %o', (patch, message) => {
    expect(validateDraft(context, { ...base, ...patch })).toContain(message);
  });
});
