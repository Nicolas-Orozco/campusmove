/**
 * Acota el costo por estudiante: una extracción a la vez y un máximo por hora. Vive en memoria,
 * suficiente mientras la API sea un solo proceso.
 */
import { AppError } from '../../lib/errors.js';

const HOUR = 3_600_000;

export function createUsageLimiter(maxPerHour: number, now: () => number = Date.now) {
  const running = new Set<string>();
  const history = new Map<string, number[]>();

  return async function limit<T>(userId: string, task: () => Promise<T>): Promise<T> {
    if (running.has(userId)) {
      throw new AppError(429, 'import_in_progress', 'Ya tienes una importación en curso.');
    }
    const recent = (history.get(userId) ?? []).filter((at) => now() - at < HOUR);
    if (recent.length >= maxPerHour) {
      throw new AppError(
        429,
        'too_many_imports',
        'Alcanzaste el límite de importaciones por hora.',
      );
    }
    history.set(userId, [...recent, now()]);
    running.add(userId);
    try {
      return await task();
    } finally {
      running.delete(userId);
    }
  };
}
