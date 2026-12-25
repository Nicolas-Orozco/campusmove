import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  parseDay,
  parseModality,
  parseSessionType,
  parseTime,
  toDraft,
} from '../../src/modules/enrollment-import/normalize.js';
import { course, section, session } from '../support/extraction.js';

const pad = (value: number) => String(value).padStart(2, '0');

describe('parseDay', () => {
  it.each([
    ['Lunes', 'lunes'],
    ['MIÉ.', 'miercoles'],
    ['Sáb', 'sabado'],
    [' ju ', 'jueves'],
  ])('interpreta %s', (input, expected) => {
    expect(parseDay(input)).toBe(expected);
  });

  it('no adivina una letra ambigua', () => {
    expect(parseDay('M')).toBeNull();
  });
});

describe('parseTime', () => {
  it.each([
    ['08:00', '08:00'],
    ['8:30', '08:30'],
    ['18h00', '18:00'],
    ['6 p.m.', '18:00'],
    ['12 am', '00:00'],
    ['12 pm', '12:00'],
    ['21', '21:00'],
  ])('interpreta %s', (input, expected) => {
    expect(parseTime(input)).toBe(expected);
  });

  it.each(['8', '12', '25:00', '10:75', '13 pm', 'mediodía', ''])(
    'deja sin resolver %j',
    (value) => {
      expect(parseTime(value)).toBeNull();
    },
  );

  it('conserva cualquier hora válida en formato de 24 horas', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 }), (h, m) => {
        expect(parseTime(`${pad(h)}:${pad(m)}`)).toBe(`${pad(h)}:${pad(m)}`);
      }),
    );
  });

  it('nunca produce un formato inválido', async () => {
    await fc.assert(
      fc.property(fc.string(), (value) => {
        const parsed = parseTime(value);
        expect(parsed === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(parsed)).toBe(true);
      }),
    );
  });
});

describe('modalidad y tipo', () => {
  it('distingue semipresencial de presencial', () => {
    expect(parseModality('Semi-presencial'.replace('-', ''))).toBe('hibrida');
    expect(parseModality('PRESENCIAL')).toBe('presencial');
    expect(parseModality('Virtual')).toBe('virtual');
    expect(parseModality('presencial / virtual')).toBeNull();
    expect(parseSessionType('Lab.')).toBe('laboratorio');
    expect(parseSessionType('PRÁCTICA')).toBe('practica');
    expect(parseSessionType('taller')).toBeNull();
  });
});

describe('toDraft', () => {
  it('trata los guiones de una tabla como dato desconocido', () => {
    const draft = toDraft(
      {
        courses: [
          course({
            sections: [
              section({ campus: '—', sessions: [session({ location: 'N/A', day: '-' })] }),
            ],
          }),
        ],
      },
      ['text'],
    );

    expect(draft.courses[0]?.sections[0]).toMatchObject({
      campus: null,
      sessions: [{ location: null, day: null, raw: null }],
    });
  });

  it('conserva lo leído cuando no puede interpretarlo y descarta fuentes inexistentes', () => {
    const draft = toDraft(
      {
        courses: [
          course({
            credits: 'cuatro',
            sections: [
              section({
                sessions: [session({ start: '8', end: '10' })],
                sources: [
                  { source: 'image-1', excerpt: 'x'.repeat(500) },
                  { source: 'image-9', excerpt: 'inventada' },
                ],
              }),
            ],
          }),
        ],
      },
      ['image-1'],
    );

    const [result] = draft.courses;
    expect(result?.credits).toBeNull();
    expect(result?.sections[0]?.sessions[0]).toMatchObject({
      start: null,
      end: null,
      raw: { day: 'Lunes', start: '8', end: '10' },
    });
    expect(result?.sections[0]?.sources).toEqual([{ source: 'image-1', excerpt: 'x'.repeat(200) }]);
  });
});
