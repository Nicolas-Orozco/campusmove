/** Interpreta el texto transcrito. Ante la duda devuelve `null`: nunca adivina. */
import { randomUUID } from 'node:crypto';
import { LIMITS, type Day, type Draft, type Session } from './domain.js';
import type { Extraction } from './extraction-schema.js';

/** Minúsculas, sin tildes, sin puntos y con espacios simples. */
export function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replaceAll('.', '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Guiones y «N/A» son la forma en que una tabla dice que no hay dato. */
const PLACEHOLDER = /^(?:[-–—.]+|n\/?a)$/i;

export function clip(value: string | null): string | null {
  const trimmed = value?.trim().slice(0, LIMITS.text).trim();
  return trimmed && !PLACEHOLDER.test(trimmed) ? trimmed : null;
}

const DAY_NAMES: Record<Day, string[]> = {
  lunes: ['lunes', 'lun', 'lu'],
  martes: ['martes', 'mar', 'ma'],
  miercoles: ['miercoles', 'mie', 'mi'],
  jueves: ['jueves', 'jue', 'ju'],
  viernes: ['viernes', 'vie', 'vi'],
  sabado: ['sabado', 'sab', 'sa'],
  domingo: ['domingo', 'dom', 'do'],
};
const DAY_BY_NAME = new Map(
  Object.entries(DAY_NAMES).flatMap(([day, names]) => names.map((name) => [name, day as Day])),
);

export function parseDay(value: string): Day | null {
  return DAY_BY_NAME.get(fold(value)) ?? null;
}

/** Acepta `08:00`, `18h00`, `6 pm`. Un «8» sin minutos ni am/pm es ambiguo. */
export function parseTime(value: string): string | null {
  const match = /^(\d{1,2})(?:\s*[:h]\s*(\d{2}))?\s*(am|pm|h|hrs|horas)?$/.exec(fold(value));
  if (!match) return null;

  const [, hourText, minuteText, suffix] = match;
  let hour = Number(hourText);
  const minute = Number(minuteText ?? '0');
  if (minute > 59) return null;

  if (suffix === 'am' || suffix === 'pm') {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (suffix === 'pm' ? 12 : 0);
  } else if (hour > 23 || (minuteText === undefined && suffix === undefined && hour <= 12)) {
    return null;
  }

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function parseModality(value: string): 'presencial' | 'virtual' | 'hibrida' | null {
  const text = fold(value);
  // «semipresencial» contiene «presencial»: el orden importa.
  if (/semi ?presencial|hibrid|blended/.test(text)) return 'hibrida';
  const virtual = /virtual|online|remot|a distancia/.test(text);
  const onSite = /presencial/.test(text);
  if (virtual === onSite) return null;
  return virtual ? 'virtual' : 'presencial';
}

/** Una sesión es presencial o virtual: «híbrida» no dice cuál es. */
function parseSessionModality(value: string): Session['modality'] {
  const modality = parseModality(value);
  return modality === 'hibrida' ? null : modality;
}

export function parseSessionType(value: string): Session['type'] {
  const text = fold(value);
  if (/^lab/.test(text)) return 'laboratorio';
  if (/^(teo|te$|clase teorica)/.test(text)) return 'teoria';
  if (/^(prac|pr$)/.test(text)) return 'practica';
  return null;
}

function parseCount(value: string | null, max: number): number | null {
  const match = /^\d{1,4}$/.exec(value?.trim() ?? '');
  return match && Number(match[0]) <= max ? Number(match[0]) : null;
}

function read<T>(value: string | null, parse: (text: string) => T | null): T | null {
  const present = clip(value);
  return present === null ? null : parse(present);
}

export function toDraft(extraction: Extraction, sourceIds: readonly string[]): Draft {
  return {
    courses: extraction.courses.map((course) => ({
      id: randomUUID(),
      code: clip(course.code),
      name: clip(course.name),
      credits: parseCount(course.credits, 40),
      sections: course.sections.map((section) => ({
        id: randomUUID(),
        code: clip(section.code),
        modality: read(section.modality, parseModality),
        campus: clip(section.campus),
        instructor: clip(section.instructor),
        vacancies: parseCount(section.vacancies, 9999),
        sources: section.sources
          .filter((source) => sourceIds.includes(source.source))
          .slice(0, LIMITS.sourcesPerSection)
          .map((source) => ({ source: source.source, excerpt: clip(source.excerpt) })),
        sessions: section.sessions.map((session) => {
          const day = read(session.day, parseDay);
          const start = read(session.start, parseTime);
          const end = read(session.end, parseTime);
          const unread =
            (clip(session.day) !== null && day === null) ||
            (clip(session.start) !== null && start === null) ||
            (clip(session.end) !== null && end === null);
          return {
            id: randomUUID(),
            day,
            start,
            end,
            type: read(session.type, parseSessionType),
            location: clip(session.location),
            modality: read(session.modality, parseSessionModality),
            frequency: clip(session.frequency),
            asynchronous: session.asynchronous,
            raw: unread
              ? { day: clip(session.day), start: clip(session.start), end: clip(session.end) }
              : null,
          };
        }),
      })),
    })),
  };
}
