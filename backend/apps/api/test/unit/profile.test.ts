import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  avoidedTimes,
  buildProfile,
  type DecisionEvent,
} from '../../src/modules/companion/profile.js';

const NOW = new Date('2027-03-20T12:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

let next = 0;
function event(
  action: DecisionEvent['action'],
  extra: Partial<DecisionEvent> & { minutes?: number; from?: number; start?: number } = {},
): DecisionEvent {
  const { minutes = 60, start = 10 * 60, from = minutes, ...rest } = extra;
  next += 1;
  return {
    recommendationId: `r${String(next)}`,
    kind: 'study',
    signals: ['after_class'],
    action,
    before: { start, minutes: from },
    after: { start, minutes },
    at: daysAgo(1),
    ...rest,
  };
}
const times = <T>(n: number, make: () => T): T[] => Array.from({ length: n }, make);
const profile = (events: DecisionEvent[]) => buildProfile(events, NOW);
const said = (events: DecisionEvent[]) => profile(events).preferences.map((p) => p.description);

describe('aprendizaje', () => {
  it('necesita tres recomendaciones distintas', () => {
    expect(said(times(2, () => event('accept')))).toEqual([]);
    expect(said(times(3, () => event('accept')))).toEqual([
      'Suele aceptar estudio o repaso por la mañana',
      'Suele aceptar estudio o repaso justo después de clase',
    ]);
  });

  it('cuenta una sola vez cada recomendación', () => {
    const one = event('accept');
    const repeated = times(10, () => ({ ...one }));
    expect(profile(repeated)).toMatchObject({ preferences: [], durations: [] });
  });

  it('aprende la duración elegida, que pesa más que la aceptada', () => {
    const events = [
      ...times(3, () => event('modify', { minutes: 30, from: 90 })),
      ...times(2, () => event('accept', { minutes: 90 })),
    ];
    expect(profile(events).durations).toMatchObject([{ kind: 'study', minutes: 30, samples: 5 }]);
  });

  it('ignora una modificación que no cambia nada y la duración de lo descartado', () => {
    const events = [
      ...times(3, () => event('modify', { minutes: 60 })),
      ...times(3, () => event('dismiss', { minutes: 20 })),
    ];
    expect(profile(events).durations).toEqual([]);
  });

  it('los descartes pesan en su contexto, no en toda la categoría', () => {
    const night = () =>
      event('dismiss', { kind: 'leisure', start: 20 * 60, signals: ['long_day'] });
    const result = profile(times(3, night));
    expect(result.preferences.map((p) => [p.dimension, p.value])).toEqual([
      ['category_time', 'less_preferred'],
      ['category_context', 'less_preferred'],
    ]);
    expect(result.preferences.every((p) => p.timeOfDay !== 'morning')).toBe(true);
  });

  it('solo aparta un momento si se descartan cosas distintas en él', () => {
    const evening = (kind: 'leisure' | 'rest') => event('dismiss', { kind, start: 20 * 60 });
    expect([...avoidedTimes(profile(times(3, () => evening('leisure'))))]).toEqual([]);
    const mixed = [evening('leisure'), evening('rest'), evening('rest')];
    expect([...avoidedTimes(profile(mixed))]).toEqual(['evening']);
  });

  it('lo reciente pesa más y lo antiguo se olvida', () => {
    const old = times(3, () => event('accept', { at: daysAgo(120) }));
    const recent = times(3, () => event('dismiss', { at: daysAgo(1) }));
    expect(said([...old, ...recent])[0]).toContain('descartar');
    expect(said(times(5, () => event('accept', { at: daysAgo(200) })))).toEqual([]);
  });

  it('dos resultados opuestos no dicen nada', () => {
    const events = [...times(2, () => event('accept')), ...times(4, () => event('dismiss'))];
    expect(said(events)).toEqual([]);
  });

  it('con menos de tres recomendaciones nunca infiere, y el orden no influye', async () => {
    const action = fc.constantFrom('accept' as const, 'modify' as const, 'dismiss' as const);
    const arbitrary = fc.array(
      fc.record({
        id: fc.integer({ min: 1, max: 5 }),
        action,
        minutes: fc.integer({ min: 15, max: 180 }),
        age: fc.integer({ min: 0, max: 200 }),
      }),
      { maxLength: 20 },
    );
    await fc.assert(
      fc.property(arbitrary, (raw) => {
        const events = raw.map(({ id, action: a, minutes, age }, i) =>
          // La fracción evita empates, para que el orden esté definido.
          event(a, {
            recommendationId: `x${String(id)}`,
            minutes,
            from: 60,
            at: daysAgo(age + i / 100),
          }),
        );
        const result = buildProfile(events, NOW);
        expect(buildProfile([...events].reverse(), NOW)).toEqual(result);
        if (new Set(raw.map((r) => r.id)).size < 3) {
          expect(result.preferences).toEqual([]);
          expect(result.durations).toEqual([]);
        }
      }),
    );
  });
});
