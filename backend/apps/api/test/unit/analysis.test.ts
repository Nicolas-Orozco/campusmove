import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { dedupe } from '../../src/modules/enrollment-import/dedupe.js';
import type { Draft } from '../../src/modules/enrollment-import/domain.js';
import type { Extraction } from '../../src/modules/enrollment-import/extraction-schema.js';
import { toDraft } from '../../src/modules/enrollment-import/normalize.js';
import {
  findUnsupportedCodes,
  validateDraft,
} from '../../src/modules/enrollment-import/validate.js';
import { course, sampleExtraction, section, session } from '../support/extraction.js';

const draftOf = (extraction: Extraction) => toDraft(extraction, ['text', 'image-1']);
const analyze = (extraction: Extraction) => dedupe(draftOf(extraction));
const codes = (draft: Draft) => validateDraft(draft).map((issue) => issue.code);
const sectionsOf = (draft: Draft) => draft.courses.flatMap((c) => c.sections);
/** Contenido sin identificadores ni orden. */
const shape = (draft: Draft) =>
  draft.courses
    .flatMap((c) =>
      c.sections.map((s) =>
        [c.code, s.code, ...s.sessions.map((x) => `${x.day}${x.start}${x.end}`).sort()].join('|'),
      ),
    )
    .sort();

describe('deduplicación', () => {
  it('une la misma sección de dos fuentes y completa datos ausentes', () => {
    const { draft, notes } = analyze({
      courses: [
        course({ sections: [section({ campus: null })] }),
        course({
          code: 'zz-101',
          sections: [section({ sources: [{ source: 'image-1', excerpt: null }] })],
        }),
      ],
    });

    expect(draft.courses).toHaveLength(1);
    expect(sectionsOf(draft)).toHaveLength(1);
    expect(sectionsOf(draft)[0]).toMatchObject({ campus: 'Monterrico' });
    expect(sectionsOf(draft)[0]?.sources.map((s) => s.source)).toEqual(['text', 'image-1']);
    expect(notes.map((n) => n.code)).toEqual(['duplicate_merged']);
  });

  it('avisa si un mismo código de curso trae datos distintos', () => {
    const other = course({ name: 'Otro nombre', sections: [section({ code: 'B1' })] });
    const { draft, notes } = analyze({ courses: [course(), other] });

    expect(draft.courses).toHaveLength(1);
    expect(notes.map((n) => n.code)).toEqual(['conflicting_course_data']);
  });

  it('une una sección cortada entre capturas si una contiene a la otra', () => {
    const full = sampleExtraction();
    const { draft } = analyze({
      courses: [...full.courses, course({ sections: [section()] })],
    });

    expect(sectionsOf(draft)).toHaveLength(1);
    expect(sectionsOf(draft)[0]?.sessions).toHaveLength(2);
  });

  it('conserva como conflicto dos versiones distintas de una sección', () => {
    const { draft } = analyze({
      courses: [
        course(),
        course({ sections: [section({ sessions: [session({ day: 'Viernes' })] })] }),
      ],
    });

    expect(sectionsOf(draft)).toHaveLength(2);
    expect(codes(draft).filter((c) => c === 'conflicting_section')).toHaveLength(2);
  });

  it('adopta el código por nombre solo cuando no hay ambigüedad', () => {
    const unnamed = course({ code: null, sections: [section({ code: 'B1' })] });

    expect(analyze({ courses: [course(), unnamed] }).draft.courses).toHaveLength(1);
    expect(
      analyze({ courses: [course(), course({ code: 'ZZ999' }), unnamed] }).draft.courses,
    ).toHaveLength(3);
  });

  const arbitrarySection = fc.record({
    code: fc.constantFrom('A1', 'B2', null),
    campus: fc.constantFrom('Monterrico', null),
    sessions: fc.array(
      fc.record({
        day: fc.constantFrom('Lunes', 'Martes', null),
        start: fc.constantFrom('08:00', '10:00', null),
      }),
      { maxLength: 3 },
    ),
  });
  const arbitraryExtraction = fc
    .array(
      fc.record({
        code: fc.constantFrom('ZZ101', 'ZZ202', null),
        sections: fc.array(arbitrarySection, { maxLength: 3 }),
      }),
      { maxLength: 4 },
    )
    .map((courses): Extraction => ({
      courses: courses.map((c) =>
        course({
          code: c.code,
          sections: c.sections.map((s) =>
            section({ code: s.code, campus: s.campus, sessions: s.sessions.map(session) }),
          ),
        }),
      ),
    }));

  it('es idempotente', async () => {
    await fc.assert(
      fc.property(arbitraryExtraction, (extraction) => {
        const once = analyze(extraction).draft;
        expect(dedupe(once).draft).toEqual(once);
      }),
    );
  });

  it('no depende de cuántas veces se repita el material', async () => {
    await fc.assert(
      fc.property(fc.nat({ max: 3 }), (times) => {
        const base = sampleExtraction().courses;
        const repeated = [...base, ...Array.from({ length: times }, () => base).flat()];
        expect(shape(analyze({ courses: repeated }).draft)).toEqual(
          shape(analyze({ courses: base }).draft),
        );
      }),
    );
  });
});

describe('validación', () => {
  it('acepta una sección completa con teoría y laboratorio', () => {
    expect(validateDraft(analyze(sampleExtraction()).draft)).toEqual([]);
  });

  it.each([
    ['missing_schedule', session({ day: null })],
    ['missing_schedule', session({ start: '8' })],
    ['invalid_time_range', session({ start: '12:00', end: '10:00' })],
  ])('bloquea con %s', (code, broken) => {
    const { draft } = analyze({
      courses: [course({ sections: [section({ sessions: [broken] })] })],
    });
    expect(validateDraft(draft)).toContainEqual(
      expect.objectContaining({ code, severity: 'error' }),
    );
  });

  it('detecta sesiones que se cruzan dentro de una sección, no entre secciones', () => {
    const overlapping = [session(), session({ start: '09:00', end: '11:00' })];
    expect(
      codes(draftOf({ courses: [course({ sections: [section({ sessions: overlapping })] })] })),
    ).toContain('overlapping_sessions');

    const separate = [section(), section({ code: 'B1' })];
    expect(codes(draftOf({ courses: [course({ sections: separate })] }))).toEqual([]);
  });

  it('una sesión asíncrona no necesita horario y lo desconocido solo avisa', () => {
    const asynchronous = session({ day: null, start: null, end: null, asynchronous: true });
    const { draft } = analyze({
      courses: [
        course({
          code: null,
          sections: [section({ modality: null, sessions: [asynchronous] })],
        }),
      ],
    });
    expect(validateDraft(draft).map((i) => [i.code, i.severity])).toEqual([
      ['missing_course_code', 'warning'],
      ['missing_modality', 'warning'],
    ]);
  });

  it('avisa de un código que no está en el texto pegado', () => {
    const { draft } = analyze({ courses: [course()] });

    expect(findUnsupportedCodes(draft, 'zz 101 seccion a1')).toEqual([]);
    expect(findUnsupportedCodes(draft, 'ZZ101 sin más').map((i) => i.code)).toEqual([
      'not_found_in_source',
    ]);
  });
});
