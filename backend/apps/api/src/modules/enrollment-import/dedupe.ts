/** Une duplicados sin perder información. Lo que se contradice se conserva para revisión. */
import {
  LIMITS,
  type Course,
  type Draft,
  type Issue,
  type Section,
  type Session,
} from './domain.js';
import { fold } from './normalize.js';

export const codeKey = (code: string | null): string | null =>
  code ? fold(code).replace(/[\s-]/g, '') || null : null;
const nameKey = (name: string | null): string | null => (name ? fold(name) || null : null);

const compatible = <T>(a: T | null, b: T | null) => a === null || b === null || a === b;
const text = (value: string | null) => (value === null ? null : fold(value));

function sameSession(a: Session, b: Session): boolean {
  return (
    a.day === b.day &&
    a.start === b.start &&
    a.end === b.end &&
    a.asynchronous === b.asynchronous &&
    JSON.stringify(a.raw) === JSON.stringify(b.raw) &&
    compatible(a.type, b.type) &&
    compatible(a.modality, b.modality) &&
    compatible(text(a.location), text(b.location)) &&
    compatible(text(a.frequency), text(b.frequency))
  );
}

/** Une las sesiones de `b` en `a`, o devuelve `null` si ninguna lista contiene a la otra. */
function mergeSessions(a: Session[], b: Session[]): Session[] | null {
  const [larger, smaller] = a.length >= b.length ? [a, b] : [b, a];
  const merged = [...larger];
  const used = new Set<number>();
  for (const session of smaller) {
    const at = merged.findIndex((other, i) => !used.has(i) && sameSession(other, session));
    const match = merged[at];
    if (!match) return null;
    used.add(at);
    merged[at] = {
      ...match,
      type: match.type ?? session.type,
      modality: match.modality ?? session.modality,
      location: match.location ?? session.location,
      frequency: match.frequency ?? session.frequency,
    };
  }
  return merged;
}

function mergeSection(a: Section, b: Section): Section | null {
  const code = codeKey(a.code);
  if (code === null || code !== codeKey(b.code)) return null;
  if (
    !compatible(a.modality, b.modality) ||
    !compatible(text(a.campus), text(b.campus)) ||
    !compatible(text(a.instructor), text(b.instructor)) ||
    !compatible(a.vacancies, b.vacancies)
  ) {
    return null;
  }
  const sessions = mergeSessions(a.sessions, b.sessions);
  if (!sessions) return null;

  const sources = [...a.sources, ...b.sources].filter(
    (source, i, all) =>
      all.findIndex((s) => s.source === source.source && s.excerpt === source.excerpt) === i,
  );
  return {
    ...a,
    modality: a.modality ?? b.modality,
    campus: a.campus ?? b.campus,
    instructor: a.instructor ?? b.instructor,
    vacancies: a.vacancies ?? b.vacancies,
    sessions,
    sources: sources.slice(0, LIMITS.sourcesPerSection),
  };
}

/** Repite las uniones hasta que no quede ninguna, así aplicar dos veces no cambia nada. */
function mergeAll<T>(items: readonly T[], merge: (a: T, b: T) => T | null): T[] {
  const result = [...items];
  for (let i = 0; i < result.length; i += 1) {
    for (let j = i + 1; j < result.length; j += 1) {
      const merged = merge(result[i] as T, result[j] as T);
      if (merged === null) continue;
      result[i] = merged;
      result.splice(j, 1);
      j = i;
    }
  }
  return result;
}

function mergeCourses(courses: Course[], notes: Map<string, Issue>): Course[] {
  // Un curso sin código adopta el de otro con el mismo nombre, solo si no hay duda.
  const completed = courses.map((course) => {
    const name = nameKey(course.name);
    if (course.code !== null || name === null) return course;
    const codes = new Map(
      courses
        .filter((other) => other.code !== null && nameKey(other.name) === name)
        .map((other) => [codeKey(other.code), other.code]),
    );
    const [only] = codes.values();
    return codes.size === 1 && only ? { ...course, code: only } : course;
  });

  return mergeAll(completed, (a, b) => {
    const [codeA, codeB] = [codeKey(a.code), codeKey(b.code)];
    const same =
      codeA !== null || codeB !== null
        ? codeA === codeB
        : nameKey(a.name) !== null && nameKey(a.name) === nameKey(b.name);
    if (!same) return null;
    const differs =
      !compatible(nameKey(a.name), nameKey(b.name)) || !compatible(a.credits, b.credits);
    if (differs) {
      notes.set(a.id, {
        code: 'conflicting_course_data',
        severity: 'warning',
        message: `${a.code ?? a.name ?? 'Un curso'} aparece con nombre o créditos distintos; revísalo.`,
        courseId: a.id,
        sectionId: null,
        sessionId: null,
      });
    }
    return {
      ...a,
      name: a.name ?? b.name,
      credits: a.credits ?? b.credits,
      sections: [...a.sections, ...b.sections],
    };
  });
}

export function dedupe(draft: Draft): { draft: Draft; notes: Issue[] } {
  const notes = new Map<string, Issue>();
  const courses = mergeCourses(draft.courses, notes).map((course) => ({
    ...course,
    sections: mergeAll(course.sections, (a, b) => {
      const merged = mergeSection(a, b);
      if (merged) {
        notes.set(merged.id, {
          code: 'duplicate_merged',
          severity: 'warning',
          message: `La sección ${merged.code ?? ''} aparecía repetida y se unió.`,
          courseId: course.id,
          sectionId: merged.id,
          sessionId: null,
        });
      }
      return merged;
    }),
  }));
  return { draft: { courses }, notes: [...notes.values()] };
}
