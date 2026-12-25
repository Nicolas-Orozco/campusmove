/** Incidencias de un borrador. Los errores impiden confirmarlo. */
import { codeKey } from './dedupe.js';
import type { Draft, Issue, Section, Session } from './domain.js';
import { fold } from './normalize.js';

const EARLIEST = '07:00';
const LATEST = '23:00';

function overlap(a: Session, b: Session): boolean {
  if (!a.day || a.day !== b.day || !a.start || !a.end || !b.start || !b.end) return false;
  // Frecuencias distintas (p. ej. semanas alternas) pueden compartir franja.
  if (a.frequency && b.frequency && fold(a.frequency) !== fold(b.frequency)) return false;
  return a.start < b.end && b.start < a.end;
}

function repeated<T>(items: readonly T[], key: (item: T) => string | null): T[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const value = key(item);
    if (value !== null) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return items.filter((item) => (counts.get(key(item) ?? '') ?? 0) > 1);
}

export function validateDraft({ courses }: Draft): Issue[] {
  const issues: Issue[] = [];
  const add = (
    severity: Issue['severity'],
    code: string,
    message: string,
    at: { courseId?: string; sectionId?: string; sessionId?: string } = {},
  ) => {
    issues.push({
      severity,
      code,
      message,
      courseId: at.courseId ?? null,
      sectionId: at.sectionId ?? null,
      sessionId: at.sessionId ?? null,
    });
  };

  if (courses.every((course) => course.sections.length === 0)) {
    add('error', 'empty_catalog', 'No hay ninguna sección.');
  }

  for (const course of repeated(courses, (c) => codeKey(c.code))) {
    add('error', 'duplicate_course', `El curso ${course.code ?? ''} está repetido.`, {
      courseId: course.id,
    });
  }

  for (const course of courses) {
    const inCourse = { courseId: course.id };
    const label = course.code ?? course.name ?? 'sin nombre';
    if (!course.code && !course.name) {
      add('error', 'missing_course_identity', 'El curso no tiene código ni nombre.', inCourse);
    } else if (!course.code) {
      add('warning', 'missing_course_code', `El curso ${label} no tiene código.`, inCourse);
    }
    if (course.sections.length === 0) {
      add('error', 'course_without_sections', `El curso ${label} no tiene secciones.`, inCourse);
    }

    for (const section of repeated<Section>(course.sections, (s) => codeKey(s.code))) {
      add(
        'error',
        'conflicting_section',
        `La sección ${section.code ?? ''} de ${label} aparece con datos distintos.`,
        { ...inCourse, sectionId: section.id },
      );
    }

    for (const section of course.sections) {
      const at = { ...inCourse, sectionId: section.id };
      const name = `${label}, sección ${section.code ?? 'sin código'}`;
      if (!section.code) add('error', 'missing_section_code', `${name}: falta el código.`, at);
      if (!section.modality) {
        add('warning', 'missing_modality', `${name}: modalidad desconocida.`, at);
      }
      if (section.modality === 'presencial' && !section.campus) {
        add('warning', 'missing_campus', `${name}: sede desconocida.`, at);
      }
      if (section.sessions.length === 0) {
        add('error', 'section_without_sessions', `${name}: no tiene sesiones.`, at);
      }

      section.sessions.forEach((session, index) => {
        const here = { ...at, sessionId: session.id };
        const { day, start, end, asynchronous } = session;
        if (!asynchronous && (!day || !start || !end)) {
          const missing = [!day && 'día', !start && 'inicio', !end && 'fin'].filter(Boolean);
          add('error', 'missing_schedule', `${name}: falta ${missing.join(', ')}.`, here);
        }
        if (start && end && start >= end) {
          add('error', 'invalid_time_range', `${name}: el inicio no es anterior al fin.`, here);
        }
        if ((start && start < EARLIEST) || (end && end > LATEST)) {
          add('warning', 'unusual_time', `${name}: horario fuera de lo habitual.`, here);
        }
        if (section.sessions.slice(0, index).some((other) => overlap(other, session))) {
          add('error', 'overlapping_sessions', `${name}: dos sesiones se cruzan.`, here);
        }
      });
    }
  }
  return issues;
}

/** Avisa de códigos que no están en el texto pegado: posible invención del modelo. */
export function findUnsupportedCodes({ courses }: Draft, sourceText: string): Issue[] {
  const haystack = fold(sourceText).replace(/[\s-]/g, '');
  return courses.flatMap((course) =>
    course.sections.flatMap((section) => {
      if (section.sources.some((source) => source.source !== 'text')) return [];
      const missing = [course.code, section.code].filter((code) => {
        const key = codeKey(code);
        return key !== null && !haystack.includes(key);
      });
      return missing.map((code) => ({
        code: 'not_found_in_source',
        severity: 'warning' as const,
        message: `El código ${code ?? ''} no aparece en el texto; revísalo.`,
        courseId: course.id,
        sectionId: section.id,
        sessionId: null,
      }));
    }),
  );
}
