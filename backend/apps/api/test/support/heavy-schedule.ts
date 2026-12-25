import type { ScheduleRequest } from '@campusmove/scheduling-engine';

const DAYS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'] as const;

/** Muchas combinaciones viables: ocupa un hilo durante varios segundos. */
function request(courses: number, sections: number, maxNodes: number): ScheduleRequest {
  return {
    availability: DAYS.map((day) => ({ day, start: 0, end: 1440 })),
    maxNodes,
    preferences: [{ type: 'freeTime', minMinutes: 90, required: false, weight: 1 }],
    courses: Array.from({ length: courses }, (_, c) => ({
      id: `c${String(c)}`,
      sections: Array.from({ length: sections }, (_, s) => ({
        id: `c${String(c)}-s${String(s)}`,
        code: `s${String(s)}`,
        modality: 'presencial' as const,
        campus: 'Monterrico',
        vacancies: null,
        sessions: [
          {
            id: '0',
            day: DAYS[c % DAYS.length] ?? 'lunes',
            start: s * 30,
            end: s * 30 + 30,
            asynchronous: false,
            frequency: null,
          },
        ],
      })),
    })),
  };
}

export const smallRequest = request(2, 2, 100);
export const heavyRequest = request(6, 30, 2_000_000);
