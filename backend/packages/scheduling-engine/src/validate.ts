import type { Interval, ScheduleRequest } from './types.js';

export class InvalidRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidRequestError';
  }
}

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new InvalidRequestError(message);
}

const integer = (value: number, min: number, max: number) =>
  Number.isInteger(value) && value >= min && value <= max;

const validInterval = ({ start, end }: Pick<Interval, 'start' | 'end'>) =>
  integer(start, 0, 1440) && integer(end, 0, 1440) && start < end;

const unique = (values: string[]) => new Set(values).size === values.length;

export function validateRequest(request: ScheduleRequest): void {
  const { courses, availability, commitments = [], protectedBlocks = [] } = request;
  assert(courses.length > 0, 'Se necesita al menos un curso.');
  assert(unique(courses.map((course) => course.id)), 'Hay cursos repetidos.');
  assert(
    unique(courses.flatMap((course) => course.sections.map((section) => section.id))),
    'Hay secciones repetidas.',
  );
  const sessions = courses.flatMap((c) => c.sections.flatMap((s) => s.sessions));
  assert(
    sessions.every(
      (s) =>
        s.asynchronous ||
        s.start === null ||
        s.end === null ||
        validInterval({ start: s.start, end: s.end }),
    ),
    'Hay una sesión con un horario no válido.',
  );
  assert(
    [...availability, ...commitments, ...protectedBlocks].every(validInterval),
    'Cada intervalo debe empezar antes de terminar, dentro del día.',
  );
  assert(
    (request.travelTimes ?? []).every((t) => integer(t.minutes, 0, 1440)),
    'Los traslados deben ser minutos enteros no negativos.',
  );
  assert(integer(request.maxResults ?? 1, 1, 5), 'maxResults debe estar entre 1 y 5.');
  assert(integer(request.maxNodes ?? 1, 1, 10_000_000), 'maxNodes no es válido.');

  const preferences = request.preferences ?? [];
  assert(unique(preferences.map((p) => p.type)), 'Solo se admite una preferencia de cada tipo.');
  for (const p of preferences) {
    if (!p.required) {
      assert(integer(p.weight, 1, 10), 'El peso debe ser un entero entre 1 y 10.');
    } else if (p.type === 'travel') {
      assert(p.maxCampusDays !== undefined, 'travel obligatoria exige maxCampusDays.');
    } else if (p.type === 'balance') {
      assert(p.maxDailyMinutes !== undefined, 'balance obligatoria exige maxDailyMinutes.');
    } else if (p.type === 'freeTime') {
      assert(p.minWeeklyMinutes !== undefined, 'freeTime obligatoria exige minWeeklyMinutes.');
    } else if (p.type === 'distribution') {
      const limit = p.mode === 'concentrate' ? p.maxDays : p.minDays;
      assert(limit !== undefined, 'distribution obligatoria exige maxDays o minDays.');
    }
  }
}
