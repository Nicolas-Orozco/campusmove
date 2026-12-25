/**
 * Cota superior de la puntuación de cualquier horario que complete un parcial. Para podar sin perder
 * alternativas, cada término debe ser **mayor o igual** que el de todas las extensiones posibles.
 */
import { combine, SHIFTS } from './preferences.js';
import { effectiveModality, type Event, type World } from './timetable.js';
import type { Day, Preference, Section, Shift } from './types.js';

/** Lo que una opción puede aportar, precalculado. */
export interface Footprint {
  section: Section;
  events: Event[];
}

const duration = (events: readonly Event[]) =>
  events.reduce((total, event) => total + event.end - event.start, 0);

const outside = (events: readonly Event[], shift: Shift) => {
  const { start, end } = SHIFTS[shift];
  return events.reduce(
    (total, e) =>
      total + e.end - e.start - Math.max(0, Math.min(e.end, end) - Math.max(e.start, start)),
    0,
  );
};

const daysOf = (events: readonly Event[], onsiteOnly = false) =>
  new Set<Day>(events.filter((e) => !onsiteOnly || e.onsite).map((e) => e.day));

/** Días que aparecen sí o sí: el curso los ocupa con cualquiera de sus opciones. */
function forcedDays(domain: readonly Footprint[], onsiteOnly: boolean): Day[] {
  const [first, ...rest] = domain.map((option) => daysOf(option.events, onsiteOnly));
  return [...(first ?? [])].filter((day) => rest.every((days) => days.has(day)));
}

const sum = (
  domains: readonly Footprint[][],
  value: (option: Footprint) => number,
  of = Math.max,
) => domains.reduce((total, domain) => total + of(...domain.map(value)), 0);

function bound(
  preference: Preference,
  events: readonly Event[],
  sections: readonly Section[],
  pending: readonly Footprint[][],
  world: World,
): number {
  const available = new Set(world.availability.map((window) => window.day)).size;
  const maxTotal = () => duration(events) + sum(pending, (o) => duration(o.events));
  const minDays = (onsiteOnly: boolean) => {
    const days = daysOf(events, onsiteOnly);
    for (const domain of pending) {
      for (const day of forcedDays(domain, onsiteOnly)) days.add(day);
    }
    return days.size;
  };

  switch (preference.type) {
    case 'shift': {
      const total = maxTotal();
      if (total === 0) return 1;
      const { shift } = preference;
      // Lo que ya está fuera del turno no puede volver a entrar.
      const out = outside(events, shift) + sum(pending, (o) => outside(o.events, shift), Math.min);
      return 1 - out / total;
    }
    case 'modality': {
      const matches = (section: Section) =>
        effectiveModality(section) === preference.modality ? 1 : 0;
      const fixed = sections.reduce((total, section) => total + matches(section), 0);
      const possible = sum(pending, (o) => matches(o.section));
      return (fixed + possible) / Math.max(1, sections.length + pending.length);
    }
    case 'travel':
      // Los días en sede solo pueden crecer; los cambios de sede se omiten (nunca restan coste).
      return 1 - Math.min(1, minDays(true) / Math.max(1, available));
    case 'distribution': {
      if (preference.mode === 'concentrate') {
        const days = minDays(false);
        const sessions = events.length + sum(pending, (o) => o.events.length);
        const span = Math.min(sessions, available) - 1;
        return days <= 1 || span <= 0 ? 1 : 1 - (days - 1) / span;
      }
      const sessions = events.length + sum(pending, (o) => o.events.length, Math.min);
      const span = Math.min(sessions, available) - 1;
      if (span <= 0) return 1;
      const days = daysOf(events);
      for (const domain of pending) {
        for (const option of domain) for (const event of option.events) days.add(event.day);
      }
      return Math.min(1, Math.max(0, days.size - 1) / span);
    }
    case 'balance': {
      const total = maxTotal();
      if (total === 0 || available <= 1) return 1;
      const loads = new Map<Day, number>();
      for (const e of events) loads.set(e.day, (loads.get(e.day) ?? 0) + e.end - e.start);
      const max = Math.max(0, ...loads.values());
      const mean = total / available;
      // El máximo diario no puede bajar, y con el total más alto posible la nota es la mejor.
      return Math.min(1, 1 - (max - mean) / (total - mean));
    }
    case 'freeTime':
      // Añadir clases puede subir esta proporción al eliminar retazos: no hay cota útil segura.
      return 1;
  }
}

export function upperBound(
  events: readonly Event[],
  sections: readonly Section[],
  pending: readonly Footprint[][],
  preferences: readonly Preference[],
  world: World,
): number {
  return combine(preferences, (preference) => bound(preference, events, sections, pending, world))
    .score;
}
