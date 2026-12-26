/** Lugares, traslados, cruces y espacios libres. */
import { byDay, byTime, merge, subtract } from './time.js';
import type { Interval, ScheduleRequest, Section, Session, Warning } from './types.js';

/** Una clase o un compromiso. `place: null` significa desconocido. */
export interface Event extends Interval {
  place: string | null;
  kind: 'class' | 'commitment';
  onsite: boolean;
}

/** Desempata por lugar para que el orden de entrada no influya. */
const byEvent = (a: Event, b: Event): number => {
  const first = a.place ?? '';
  const second = b.place ?? '';
  return byTime(a, b) || (first < second ? -1 : first > second ? 1 : 0);
};

/**
 * Con qué se compara un lugar: sin tildes, mayúsculas, espacios repetidos ni un «Sede» o «Campus»
 * inicial. No hay coincidencias aproximadas: dos nombres distintos siguen siendo dos lugares.
 */
export const placeKey = (place: string): string =>
  place
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    // Solo si queda un nombre detrás.
    .replace(/^(?:sede|campus)(?: ?: ?| )(?=\S)/, '');

export interface World {
  availability: Interval[];
  commitments: Event[];
  protectedBlocks: Interval[];
  travel: (from: string, to: string) => number | null;
  homePlace: string | null;
  remotePlace: string | null;
}

export function buildWorld(request: ScheduleRequest): World {
  const table = new Map<string, Map<string, number>>();
  const set = (from: string, to: string, minutes: number) => {
    const row = table.get(from) ?? new Map<string, number>();
    table.set(from, row.set(to, minutes));
  };
  const rules = request.travelTimes ?? [];
  // Primero el sentido inverso, para que una declaración explícita lo sustituya.
  for (const { from, to, minutes } of rules) set(placeKey(to), placeKey(from), minutes);
  for (const { from, to, minutes } of rules) set(placeKey(from), placeKey(to), minutes);

  const optional = (place: string | undefined) => (place === undefined ? null : placeKey(place));
  return {
    availability: merge(request.availability),
    commitments: (request.commitments ?? []).map(({ day, start, end, place }) => ({
      day,
      start,
      end,
      place: optional(place),
      kind: 'commitment',
      onsite: false,
    })),
    protectedBlocks: request.protectedBlocks ?? [],
    travel: (from, to) => (from === to ? 0 : (table.get(from)?.get(to) ?? null)),
    homePlace: optional(request.homePlace),
    remotePlace: optional(request.remotePlace),
  };
}

/** La modalidad de la sesión manda; una híbrida sin ese dato se supone presencial. */
const isVirtual = (section: Section, session: Session) =>
  session.modality === 'virtual' || (!session.modality && section.modality === 'virtual');

/** Una sección presencial o virtual con alguna sesión de la otra modalidad es, de hecho, híbrida. */
export const effectiveModality = (section: Section): Section['modality'] =>
  section.modality !== null &&
  section.sessions.some((session) => session.modality && session.modality !== section.modality)
    ? 'hibrida'
    : section.modality;

/** Sesiones con horario fijo de una sección, como eventos. */
export function sectionEvents(section: Section, world: World): Event[] {
  const campus = section.campus === null ? null : placeKey(section.campus);
  return section.sessions.flatMap((session) => {
    const { day, start, end } = session;
    if (session.asynchronous || day === null || start === null || end === null) return [];
    const virtual = isVirtual(section, session);
    const onsite =
      !virtual && (Boolean(session.modality) || section.modality !== null || campus !== null);
    const place = virtual ? world.remotePlace : campus;
    return [{ day, start, end, place, kind: 'class' as const, onsite }];
  });
}

/**
 * ¿Hay algún par de actividades cuyo traslado declarado no quepa en el tiempo libre entre ambas?
 * Se revisan todos los pares, no solo los consecutivos: así añadir actividades nunca arregla un
 * parcial y la poda es segura.
 */
export function travelViolation(events: readonly Event[], world: World): boolean {
  const blocks = byDay(world.protectedBlocks);
  for (const [day, items] of byDay(events)) {
    items.sort(byTime);
    let busy: Interval[] | undefined;
    for (let i = 0; i < items.length; i++) {
      const from = items[i] as Event;
      if (from.place === null) continue;
      for (let j = i + 1; j < items.length; j++) {
        const to = items[j] as Event;
        if (to.start < from.end || to.place === null) continue;
        if (from.kind === 'commitment' && to.kind === 'commitment') continue;
        const needed = world.travel(from.place, to.place);
        if (needed === null || needed === 0) continue;
        busy ??= merge([...items, ...(blocks.get(day) ?? [])]);
        let free = to.start - from.end;
        for (const block of busy) {
          free -= Math.max(0, Math.min(block.end, to.start) - Math.max(block.start, from.end));
        }
        if (free < needed) return true;
      }
    }
  }
  return false;
}

/** Disponibilidad menos clases, compromisos, bloques protegidos y traslados conocidos. */
export function freeSlots(classes: readonly Event[], world: World): Interval[] {
  const events = byDay([...classes, ...world.commitments]);
  const blocks = byDay(world.protectedBlocks);
  const home = world.homePlace;
  const result: Interval[] = [];

  for (const [day, windows] of byDay(world.availability)) {
    const items = events.get(day) ?? [];
    let free = subtract(windows, [...items, ...(blocks.get(day) ?? [])]);

    /** Descuenta `needed` minutos de los huecos entre `from` y `to`. */
    const consume = (from: number, to: number, needed: number | null, latestFirst: boolean) => {
      let pending = needed ?? 0;
      if (pending === 0) return;
      const taken: Interval[] = [];
      for (const slot of latestFirst ? [...free].reverse() : free) {
        const start = Math.max(slot.start, from);
        const end = Math.min(slot.end, to);
        const used = Math.min(pending, end - start);
        if (used <= 0) continue;
        taken.push(
          latestFirst ? { day, start: end - used, end } : { day, start, end: start + used },
        );
        pending -= used;
        if (pending === 0) break;
      }
      free = subtract(free, taken);
    };

    const located = items.filter((event) => event.place !== null).sort(byEvent);
    located.forEach((event, i) => {
      const place = event.place as string;
      const previous = located[i - 1]?.place ?? null;
      if (previous !== null) {
        const since = (located[i - 1] as Event).end;
        consume(since, event.start, world.travel(previous, place), true);
      } else if (home !== null) {
        consume(0, event.start, world.travel(home, place), true);
      }
      if (home !== null && i === located.length - 1) {
        consume(event.end, 24 * 60, world.travel(place, home), false);
      }
    });
    result.push(...free);
  }
  return result.sort(byTime);
}

/**
 * Cambios de actividad: pares del mismo día sin otra actividad entera en medio, salvo entre dos
 * compromisos.
 */
function transitions(events: readonly Event[]): [Event, Event][] {
  return [...byDay(events).values()].flatMap((items) => {
    items.sort(byEvent);
    return items.flatMap((from) =>
      items.flatMap((to): [Event, Event][] =>
        to.start >= from.end &&
        (from.kind === 'class' || to.kind === 'class') &&
        !items.some((other) => other.start >= from.end && other.end <= to.start)
          ? [[from, to]]
          : [],
      ),
    );
  });
}

export function travelCheck(
  sections: readonly Section[],
  classes: readonly Event[],
  world: World,
): { travelVerified: boolean; warnings: Warning[] } {
  const warnings: Warning[] = [];
  for (const section of sections) {
    const sectionId = section.id;
    const timed = section.sessions.filter((session) => !session.asynchronous);
    if (section.sessions.some((session) => session.frequency !== null)) {
      warnings.push({ code: 'special_frequency', sectionId });
    }
    if (section.modality === 'hibrida' && timed.some((session) => !session.modality)) {
      warnings.push({ code: 'hybrid_assumed_onsite', sectionId });
    }
    if (sectionEvents(section, world).some((event) => event.place === null)) {
      warnings.push({ code: 'unknown_place', sectionId });
    }
  }

  let travelVerified = true;
  let unplacedCommitment = false;
  const unknown = new Map<string, [string, string]>();
  for (const [from, to] of transitions([...classes, ...world.commitments])) {
    if (from.place === null || to.place === null) {
      travelVerified = false;
      unplacedCommitment ||= [from, to].some((e) => e.kind === 'commitment' && e.place === null);
    } else if (world.travel(from.place, to.place) === null) {
      travelVerified = false;
      unknown.set(JSON.stringify([from.place, to.place]), [from.place, to.place]);
    }
  }
  if (unplacedCommitment) warnings.push({ code: 'unknown_place' });
  for (const places of unknown.values()) warnings.push({ code: 'unknown_travel', places });
  return { travelVerified, warnings };
}
