/** Borrador de preferencias de una conversación y detección de relajaciones. Sin LLM ni red. */
import { z } from '@hono/zod-openapi';
import {
  commitment,
  courseChoice,
  interval,
  place,
  preference,
  SCHEDULE_LIMITS,
  travelTime,
  type ScheduleInput,
} from '../scheduling/schema.js';

export const planSchema = z
  .strictObject({
    courses: z.array(courseChoice).max(SCHEDULE_LIMITS.courses),
    availability: z.array(interval).max(SCHEDULE_LIMITS.intervals),
    commitments: z.array(commitment).max(SCHEDULE_LIMITS.intervals),
    protectedBlocks: z.array(interval).max(SCHEDULE_LIMITS.intervals),
    travelTimes: z.array(travelTime).max(SCHEDULE_LIMITS.travelTimes),
    homePlace: place.optional(),
    remotePlace: place.optional(),
    preferences: z.array(preference).max(6),
  })
  .openapi('Plan');

export type Plan = z.infer<typeof planSchema>;
type Preference = Plan['preferences'][number];
type Interval = Plan['availability'][number];

export const emptyPlan = (): Plan => ({
  courses: [],
  availability: [],
  commitments: [],
  protectedBlocks: [],
  travelTimes: [],
  preferences: [],
});

/** Problemas que el esquema no expresa. */
export function planProblem({ courses, preferences }: Plan): string | null {
  if (new Set(courses.map((c) => c.courseId)).size !== courses.length)
    return 'Hay cursos repetidos.';
  if (new Set(preferences.map((p) => p.type)).size !== preferences.length) {
    return 'Solo se admite una preferencia de cada tipo.';
  }
  for (const p of preferences.filter((item) => item.required)) {
    if (p.type === 'travel' && p.maxCampusDays === undefined) return 'Falta maxCampusDays.';
    if (p.type === 'balance' && p.maxDailyMinutes === undefined) return 'Falta maxDailyMinutes.';
    if (p.type === 'freeTime' && p.minWeeklyMinutes === undefined) return 'Falta minWeeklyMinutes.';
    if (p.type === 'distribution') {
      const limit = p.mode === 'concentrate' ? p.maxDays : p.minDays;
      if (limit === undefined) return 'Falta maxDays o minDays.';
    }
  }
  return null;
}

export const missingForSearch = ({ courses, availability }: Plan): string[] => [
  ...(courses.length === 0 ? ['los cursos que quiere llevar'] : []),
  ...(availability.length === 0 ? ['su disponibilidad semanal'] : []),
];

export const toScheduleInput = (plan: Plan, catalogId: string): ScheduleInput => ({
  ...plan,
  catalogId,
  maxResults: 5,
});

const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

/** `HH:MM` se compara como texto. Las ventanas contiguas cuentan como una. */
function covered(item: Interval, by: readonly Interval[]): boolean {
  const sameDay = by.filter((other) => other.day === item.day);
  sameDay.sort((a, b) => a.start.localeCompare(b.start));
  let reached = item.start;
  for (const other of sameDay) {
    if (other.start <= reached && other.end > reached) reached = other.end;
  }
  return reached >= item.end;
}

/** Traslado efectivo, igual que en el motor: simétrico salvo que se declaren ambos sentidos. */
function travelMinutes({ travelTimes }: Plan, from: string, to: string): number {
  const find = (a: string, b: string) =>
    travelTimes.findLast((t) => fold(t.from) === a && fold(t.to) === b)?.minutes;
  return find(from, to) ?? find(to, from) ?? 0;
}

function atLeastAsStrict(before: Preference, after: Preference | undefined): boolean {
  if (after?.required !== true) return false;
  switch (before.type) {
    case 'shift':
      return after.type === 'shift' && after.shift === before.shift;
    case 'modality':
      return after.type === 'modality' && after.modality === before.modality;
    case 'travel':
      return after.type === 'travel' && (after.maxCampusDays ?? 7) <= (before.maxCampusDays ?? 7);
    case 'distribution':
      if (after.type !== 'distribution' || after.mode !== before.mode) return false;
      return before.mode === 'concentrate'
        ? (after.maxDays ?? 7) <= (before.maxDays ?? 7)
        : (after.minDays ?? 0) >= (before.minDays ?? 0);
    case 'freeTime':
      return (
        after.type === 'freeTime' &&
        after.minMinutes >= before.minMinutes &&
        (after.minWeeklyMinutes ?? 0) >= (before.minWeeklyMinutes ?? 0)
      );
    case 'balance':
      return (
        after.type === 'balance' &&
        (after.maxDailyMinutes ?? 1440) <= (before.maxDailyMinutes ?? 1440)
      );
  }
}

/**
 * Cambios que podrían admitir un horario que antes se rechazaba. Si la lista está vacía, aplicar el
 * cambio solo puede endurecer las restricciones.
 */
export function relaxations(before: Plan, after: Plan): string[] {
  const reasons: string[] = [];
  const add = (condition: boolean, reason: string) => {
    if (condition && !reasons.includes(reason)) reasons.push(reason);
  };

  if (before.availability.length > 0) {
    add(
      !after.availability.every((window) => covered(window, before.availability)),
      'Ampliar la disponibilidad',
    );
  }
  for (const old of before.commitments) {
    const same = after.commitments.filter(
      (item) => old.place === undefined || fold(item.place ?? '') === fold(old.place),
    );
    add(!covered(old, same), 'Quitar o reducir un compromiso');
  }
  add(
    !before.protectedBlocks.every((block) => covered(block, after.protectedBlocks)),
    'Quitar o reducir un bloque protegido',
  );
  for (const { from, to } of before.travelTimes) {
    const [a, b] = [fold(from), fold(to)];
    add(
      travelMinutes(after, a, b) < travelMinutes(before, a, b) ||
        travelMinutes(after, b, a) < travelMinutes(before, b, a),
      'Quitar o reducir un tiempo de traslado',
    );
  }
  add(
    before.remotePlace !== undefined && fold(after.remotePlace ?? '') !== fold(before.remotePlace),
    'Cambiar desde dónde llevas las clases virtuales',
  );
  for (const old of before.courses) {
    const now = after.courses.find((course) => course.courseId === old.courseId);
    add(!now, 'Quitar un curso');
    const allowed = old.modalities;
    add(
      Boolean(now) && allowed !== undefined && !now?.modalities?.every((m) => allowed.includes(m)),
      'Admitir más modalidades en un curso',
    );
  }
  for (const old of before.preferences.filter((item) => item.required)) {
    const now = after.preferences.find((item) => item.type === old.type);
    add(!atLeastAsStrict(old, now), `Suavizar la preferencia obligatoria «${old.type}»`);
    add(
      old.type === 'freeTime' &&
        before.homePlace !== undefined &&
        fold(after.homePlace ?? '') !== fold(before.homePlace),
      'Cambiar el lugar de residencia, que afecta al tiempo libre obligatorio',
    );
  }
  return reasons;
}
