import type { Course, Day, Interval, Section, Session } from '../../src/index.js';

export const h = (hour: number, minute = 0) => hour * 60 + minute;

export const block = (day: Day, start: number, end: number): Interval => ({
  day,
  start: h(start),
  end: h(end),
});

export const session = (day: Day, start: number, end: number): Session => ({
  id: `${day}-${String(start)}-${String(end)}`,
  ...block(day, start, end),
  asynchronous: false,
  frequency: null,
});

export const section = (
  id: string,
  sessions: Session[],
  patch: Partial<Section> = {},
): Section => ({
  id,
  code: id,
  modality: 'presencial',
  campus: 'Monterrico',
  vacancies: null,
  sessions,
  ...patch,
});

export const course = (id: string, ...sections: Section[]): Course => ({ id, sections });

export const WEEK: Interval[] = (
  ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'] as const
).map((day) => block(day, 7, 23));
