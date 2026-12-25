/** Límites obligatorios y puntuación de las preferencias. */
import { byTime, minutes, overlaps } from './time.js';
import { effectiveModality, freeSlots, type Event, type World } from './timetable.js';
import type { Day, Preference, ScoreItem, Section, Shift } from './types.js';

export const SHIFTS: Record<Shift, { start: number; end: number }> = {
  morning: { start: 7 * 60, end: 13 * 60 },
  afternoon: { start: 13 * 60, end: 18 * 60 },
  evening: { start: 18 * 60, end: 23 * 60 },
};

function minutesByDay(events: readonly Event[]): Map<Day, number> {
  const result = new Map<Day, number>();
  for (const { day, start, end } of events) result.set(day, (result.get(day) ?? 0) + end - start);
  return result;
}

const campusDays = (classes: readonly Event[]) =>
  new Set(classes.filter((event) => event.onsite).map((event) => event.day)).size;

/** Reglas monótonas: si un horario parcial las incumple, ninguna extensión las cumple. */
export function exceedsLimits(
  classes: readonly Event[],
  preferences: readonly Preference[],
): boolean {
  return preferences.some((preference) => {
    if (!preference.required) return false;
    switch (preference.type) {
      case 'travel':
        return campusDays(classes) > (preference.maxCampusDays ?? 0);
      case 'distribution':
        return preference.mode === 'concentrate'
          ? minutesByDay(classes).size > (preference.maxDays ?? 0)
          : false;
      case 'balance':
        return [...minutesByDay(classes).values()].some(
          (total) => total > (preference.maxDailyMinutes ?? 0),
        );
      default:
        return false;
    }
  });
}

const usableMinutes = (classes: readonly Event[], minMinutes: number, world: World) => {
  const slots = freeSlots(classes, world);
  const usable = slots.filter((slot) => slot.end - slot.start >= minMinutes);
  return { usable: minutes(usable), total: minutes(slots) };
};

/** Reglas obligatorias que solo se pueden juzgar con el horario completo. */
export function meetsCompleteRules(
  classes: readonly Event[],
  preferences: readonly Preference[],
  world: World,
): boolean {
  return preferences.every((preference) => {
    if (!preference.required) return true;
    if (preference.type === 'distribution' && preference.mode === 'spread') {
      return minutesByDay(classes).size >= (preference.minDays ?? 0);
    }
    if (preference.type === 'freeTime') {
      const { usable } = usableMinutes(classes, preference.minMinutes, world);
      return usable >= (preference.minWeeklyMinutes ?? 0);
    }
    return true;
  });
}

function satisfaction(
  preference: Preference,
  classes: readonly Event[],
  sections: readonly Section[],
  world: World,
): number {
  const total = minutes(classes);
  const availableDays = new Set(world.availability.map((window) => window.day)).size;
  switch (preference.type) {
    case 'shift': {
      if (total === 0) return 1;
      const shift = SHIFTS[preference.shift];
      const inside = classes.reduce(
        (sum, { day, start, end }) =>
          overlaps({ day, start, end }, { day, ...shift })
            ? sum + Math.min(end, shift.end) - Math.max(start, shift.start)
            : sum,
        0,
      );
      return inside / total;
    }
    case 'modality':
      return (
        sections.filter((section) => effectiveModality(section) === preference.modality).length /
        Math.max(1, sections.length)
      );
    case 'travel': {
      const onsite = classes.filter((event) => event.onsite).sort(byTime);
      const changes = onsite.filter((event, i) => {
        const previous = onsite[i - 1];
        return (
          previous?.day === event.day &&
          previous.place !== null &&
          event.place !== null &&
          previous.place !== event.place
        );
      }).length;
      return 1 - Math.min(1, (campusDays(classes) + changes) / Math.max(1, availableDays));
    }
    case 'distribution': {
      const span = Math.min(classes.length, availableDays) - 1;
      const spread = span > 0 ? (minutesByDay(classes).size - 1) / span : 0;
      return preference.mode === 'spread' ? spread : 1 - spread;
    }
    case 'freeTime': {
      const free = usableMinutes(classes, preference.minMinutes, world);
      return free.total === 0 ? 0 : free.usable / free.total;
    }
    case 'balance': {
      const mean = total / Math.max(1, availableDays);
      if (total === 0 || total === mean) return 1;
      const max = Math.max(...minutesByDay(classes).values());
      return 1 - (max - mean) / (total - mean);
    }
  }
}

const round = (value: number, decimals: number) =>
  Math.round(value * 10 ** decimals) / 10 ** decimals;

/** Media ponderada de las preferencias flexibles, de 0 a 100. */
export function combine(
  preferences: readonly Preference[],
  value: (preference: Preference) => number,
): { score: number; breakdown: ScoreItem[] } {
  const flexible = preferences.flatMap((preference) =>
    preference.required
      ? []
      : [{ type: preference.type, weight: preference.weight, satisfaction: value(preference) }],
  );
  // Orden fijo, para que la suma no dependa del orden de entrada.
  flexible.sort((a, b) => a.type.localeCompare(b.type));
  const weights = flexible.reduce((sum, item) => sum + item.weight, 0);
  if (weights === 0) return { score: 100, breakdown: [] };
  const weighted = flexible.reduce((sum, item) => sum + item.weight * item.satisfaction, 0);
  return {
    // El margen evita que el error de coma flotante redondee una cota por debajo de una nota igual.
    score: round((100 * weighted) / weights + 1e-9, 2),
    breakdown: flexible.map((item) => ({
      ...item,
      satisfaction: round(item.satisfaction, 4),
      points: round((100 * item.weight * item.satisfaction) / weights, 2),
    })),
  };
}

export const score = (
  classes: readonly Event[],
  sections: readonly Section[],
  preferences: readonly Preference[],
  world: World,
) => combine(preferences, (preference) => satisfaction(preference, classes, sections, world));
