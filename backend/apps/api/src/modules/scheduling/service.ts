/** Caso de uso: del catálogo propio al motor y de vuelta. No escribe nada. */
import {
  type Commitment,
  type Preference,
  type ScheduleRequest,
  type ScheduleResult,
  type Warning,
} from '@campusmove/scheduling-engine';
import { AppError } from '../../lib/errors.js';
import { createUsageLimiter } from '../../lib/usage-limiter.js';
import type { ImportService } from '../enrollment-import/service.js';
import type { EnginePool } from './engine-pool.js';
import type { ScheduleInput, ScheduleResponse } from './schema.js';

export interface SchedulingService {
  generate: (
    userId: string,
    input: ScheduleInput,
    signal?: AbortSignal,
  ) => Promise<ScheduleResponse>;
}

type Catalog = Awaited<ReturnType<ImportService['getCatalog']>>;

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
// 1440 (fin del día, por traslados a casa) se muestra como 24:00.
const toTime = (total: number) =>
  `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

const interval = <T extends { start: string; end: string }>(value: T) => ({
  ...value,
  start: toMinutes(value.start),
  end: toMinutes(value.end),
});

const WARNINGS: Record<Warning['code'], string> = {
  unknown_travel:
    'No se conoce el tiempo de traslado entre estos lugares: no se puede garantizar que llegues.',
  unknown_place:
    'Falta el lugar de una clase o compromiso: no se puede garantizar que los traslados sean posibles.',
  special_frequency: 'La sección tiene una frecuencia especial y se ha tratado como semanal.',
  hybrid_assumed_onsite: 'La sección es híbrida y se ha supuesto presencial en su sede.',
};

function message({ outcome, exhaustive, alternatives }: ScheduleResult): string {
  const unverified = alternatives.some((alternative) => !alternative.travelVerified)
    ? ' Algunos traslados son desconocidos: la viabilidad de esos horarios no está garantizada.'
    : '';
  if (outcome === 'infeasible') return 'No existe ningún horario que cumpla las restricciones.';
  if (outcome === 'none_in_budget') {
    return 'No se encontró ningún horario dentro del límite de búsqueda; puede que exista.';
  }
  const scope = exhaustive
    ? 'La búsqueda fue completa: estas son las mejores.'
    : 'Búsqueda limitada: son las mejores encontradas y puede haber otras mejores.';
  return scope + unverified;
}

/**
 * El catálogo no guarda la modalidad de cada sesión. Solo se deduce cuando el aula dice
 * expresamente que es a distancia; en otro caso decide la modalidad de la sección.
 */
export const sessionModality = (location: string | null): 'virtual' | null =>
  location !== null && /\b(virtual|online|en l[ií]nea|remot[oa]|zoom)\b/i.test(location)
    ? 'virtual'
    : null;

// Zod deja `undefined` en las claves opcionales ausentes; el motor no las admite.
const compact = (value: object): unknown =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined));

function toRequest(input: ScheduleInput, catalog: Catalog, maxNodes: number | undefined) {
  const courses = input.courses.map(({ courseId, modalities }) => {
    const course = catalog.courses.find((candidate) => candidate.id === courseId);
    if (!course) {
      throw new AppError(400, 'unknown_course', 'Un curso no pertenece a este catálogo.');
    }
    return {
      id: course.id,
      ...(modalities && { modalities }),
      sections: course.sections.map((section) => ({
        id: section.id,
        code: section.code,
        modality: section.modality,
        campus: section.campus,
        vacancies: section.vacancies,
        sessions: section.sessions.map((session) => ({
          id: session.id,
          day: session.day,
          start: session.start === null ? null : toMinutes(session.start),
          end: session.end === null ? null : toMinutes(session.end),
          asynchronous: session.asynchronous,
          frequency: session.frequency,
          modality: session.modality ?? sessionModality(session.location),
        })),
      })),
    };
  });
  const request: ScheduleRequest = {
    courses,
    availability: input.availability.map(interval),
    commitments: input.commitments.map((value) => compact(interval(value)) as Commitment),
    protectedBlocks: input.protectedBlocks.map(interval),
    travelTimes: input.travelTimes,
    preferences: input.preferences.map((value) => compact(value) as Preference),
    maxResults: input.maxResults,
    ...(input.homePlace !== undefined && { homePlace: input.homePlace }),
    ...(input.remotePlace !== undefined && { remotePlace: input.remotePlace }),
    ...(maxNodes !== undefined && { maxNodes }),
  };
  return request;
}

function toResponse(result: ScheduleResult, catalog: Catalog): ScheduleResponse {
  const courses = new Map(catalog.courses.map((course) => [course.id, course]));
  const sections = new Map(
    catalog.courses.flatMap((course) => course.sections.map((section) => [section.id, section])),
  );
  const found = <T>(value: T | undefined): T => {
    if (value === undefined) throw new Error('El motor devolvió un identificador desconocido');
    return value;
  };

  return {
    timezone: 'America/Lima',
    outcome: result.outcome,
    exhaustive: result.exhaustive,
    message: message(result),
    search: result.stats,
    alternatives: result.alternatives.map((alternative, i) => ({
      rank: i + 1,
      score: alternative.score,
      breakdown: alternative.breakdown,
      sections: alternative.selections.map((selection) => {
        const course = found(courses.get(selection.courseId));
        const { id, code, modality, campus, instructor, vacancies, sessions } = found(
          sections.get(selection.sectionId),
        );
        return {
          courseId: course.id,
          courseCode: course.code,
          courseName: course.name,
          section: { id, code, modality, campus, instructor, vacancies, sessions },
          equivalentSections: selection.equivalentSectionIds.map((sectionId) => {
            const other = found(sections.get(sectionId));
            return { id: other.id, code: other.code, instructor: other.instructor };
          }),
        };
      }),
      travelVerified: alternative.travelVerified,
      freeSlots: alternative.freeSlots.map(({ day, start, end }) => ({
        day,
        start: toTime(start),
        end: toTime(end),
        minutes: end - start,
      })),
      warnings: alternative.warnings.map((warning) => ({
        ...warning,
        message: WARNINGS[warning.code],
      })),
    })),
    excludedSections: result.excludedSections,
    diagnosis: result.diagnosis,
  };
}

export function createSchedulingService(deps: {
  getCatalog: ImportService['getCatalog'];
  engine: EnginePool['run'];
  maxPerHour?: number;
  maxNodes?: number;
}): SchedulingService {
  // Una búsqueda a la vez y un máximo por hora para cada estudiante.
  const limit = createUsageLimiter(deps.maxPerHour ?? 60, {
    busy: { code: 'schedule_in_progress', message: 'Ya tienes una búsqueda en curso.' },
    quota: { code: 'too_many_schedules', message: 'Alcanzaste el límite de búsquedas por hora.' },
  });
  return {
    generate: (userId, input, signal) =>
      limit(userId, async () => {
        // `getCatalog` responde 404 si el catálogo es de otro estudiante.
        const catalog = await deps.getCatalog(userId, input.catalogId);
        const request = toRequest(input, catalog, deps.maxNodes);
        return toResponse(await deps.engine(request, signal), catalog);
      }),
  };
}
