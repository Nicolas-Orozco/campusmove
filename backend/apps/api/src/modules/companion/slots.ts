/** Espacios libres actuales y próximos, y los motivos para sugerir algo en ellos. Puro. */
import type { Snapshot } from '../scheduling/runs.js';
import { addDays, toMinutes, toTime, weekday, type LocalTime } from './clock.js';

export const MIN_SLOT_MINUTES = 30;
export const LONG_DAY_MINUTES = 6 * 60;
/** Margen para considerar que una clase «acaba de terminar» (p. ej. un traslado). */
const AFTER_CLASS_MINUTES = 30;

export type Signal = 'pending_task' | 'after_class' | 'long_day';

export interface Busy {
  date: string;
  start: number;
  end: number;
}

export interface Slot {
  /** `AAAA-MM-DD@HH:MM`, con el inicio utilizable. */
  id: string;
  date: string;
  /** Inicio utilizable: el del hueco o ahora, lo que sea posterior. */
  start: number;
  end: number;
  /** Inicio del hueco sin recortar: no cambia al pasar el tiempo. */
  origin: number;
  signals: Signal[];
}

export interface Activity {
  day: string;
  start: number;
  end: number;
  kind: 'class' | 'commitment';
  label: string;
}

/** Clases y compromisos semanales del horario confirmado. */
export function activities({ input, alternative }: Snapshot): Activity[] {
  const classes = alternative.sections.flatMap((item) =>
    item.section.sessions.flatMap((s) =>
      s.asynchronous || s.day === null || s.start === null || s.end === null
        ? []
        : [
            {
              day: s.day,
              start: toMinutes(s.start),
              end: toMinutes(s.end),
              kind: 'class' as const,
              label: item.courseName ?? item.courseCode ?? 'Clase',
            },
          ],
    ),
  );
  const commitments = input.commitments.map((c) => ({
    day: c.day,
    start: toMinutes(c.start),
    end: toMinutes(c.end),
    kind: 'commitment' as const,
    label: c.place ?? 'Compromiso',
  }));
  return [...classes, ...commitments];
}

export function minimumMinutes({ input }: Snapshot): number {
  const preference = input.preferences.find((p) => p.type === 'freeTime');
  return preference?.type === 'freeTime'
    ? Math.max(preference.minMinutes, MIN_SLOT_MINUTES)
    : MIN_SLOT_MINUTES;
}

/** Lo que queda de hoy y todo mañana, sin lo ya ocupado. */
export function upcomingSlots(
  snapshot: Snapshot,
  now: LocalTime,
  busy: readonly Busy[],
  hasTasks: boolean,
): Slot[] {
  const week = activities(snapshot);
  const minimum = minimumMinutes(snapshot);
  return [now.date, addDays(now.date, 1)].flatMap((date) => {
    const day = weekday(date);
    const today = week.filter((a) => a.day === day);
    const taken = busy.filter((b) => b.date === date).sort((a, b) => a.start - b.start);
    return snapshot.alternative.freeSlots
      .filter((free) => free.day === day)
      .flatMap((free) => {
        const pieces: { start: number; end: number }[] = [];
        let cursor = toMinutes(free.start);
        const end = toMinutes(free.end);
        for (const block of taken) {
          if (block.end <= cursor || block.start >= end) continue;
          if (block.start > cursor) pieces.push({ start: cursor, end: block.start });
          cursor = block.end;
        }
        if (cursor < end) pieces.push({ start: cursor, end });
        return pieces;
      })
      .flatMap((piece): Slot[] => {
        const start = date === now.date ? Math.max(piece.start, now.minute) : piece.start;
        if (piece.end - start < minimum) return [];
        const before = today.filter((a) => a.end <= piece.start);
        const signals: Signal[] = [];
        if (hasTasks) signals.push('pending_task');
        if (before.some((a) => a.kind === 'class' && piece.start - a.end <= AFTER_CLASS_MINUTES)) {
          signals.push('after_class');
        }
        if (before.reduce((total, a) => total + a.end - a.start, 0) >= LONG_DAY_MINUTES) {
          signals.push('long_day');
        }
        return [
          {
            id: `${date}@${toTime(start)}`,
            date,
            start,
            end: piece.end,
            origin: piece.start,
            signals,
          },
        ];
      });
  });
}
