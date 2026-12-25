/** Fecha y hora de pared en America/Lima, que no tiene horario de verano (UTC−5 todo el año). */
import { DAYS, type Day } from '@campusmove/scheduling-engine';

const LIMA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Lima',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export interface LocalTime {
  /** `AAAA-MM-DD`. */
  date: string;
  /** Minutos desde la medianoche, redondeados hacia arriba. */
  minute: number;
}

export function localTime(instant: Date): LocalTime {
  const roundedUp = new Date(Math.ceil(instant.getTime() / 60_000) * 60_000);
  const part = Object.fromEntries(LIMA.formatToParts(roundedUp).map((p) => [p.type, p.value]));
  return {
    date: `${part['year'] ?? ''}-${part['month'] ?? ''}-${part['day'] ?? ''}`,
    minute: Number(part['hour']) * 60 + Number(part['minute']),
  };
}

export const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export const weekday = (date: string): Day =>
  DAYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7] as Day;

export const toMinutes = (time: string): number =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

export const toTime = (minute: number): string =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

/** El instante de una hora de Lima. */
export const toInstant = (date: string, minute: number): Date =>
  new Date(Date.parse(`${date}T00:00:00-05:00`) + minute * 60_000);
