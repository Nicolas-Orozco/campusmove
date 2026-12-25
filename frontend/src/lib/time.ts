/**
 * Converts a 24h "HH:MM" time string into minutes since midnight.
 */
export function toMinutes(time: string): number {
  const [hoursStr, minutesStr] = time.split(':');
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 24 ||
    minutes < 0 ||
    minutes > 59 ||
    (hours === 24 && minutes !== 0)
  ) {
    throw new Error(`Hora inválida: "${time}". Usa formato "HH:MM".`);
  }
  return hours * 60 + minutes;
}

/**
 * Converts minutes since midnight into a zero-padded "HH:MM" string.
 */
export function fromMinutes(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Formats a duration in minutes into a compact Spanish label such as "2 h libres".
 */
export function formatFreeHours(durationMinutes: number): string {
  const hours = durationMinutes / 60;
  const rounded = Number.isInteger(hours)
    ? String(hours)
    : String(Math.round(hours * 10) / 10).replace('.', ',');
  return `${rounded} h libres`;
}
