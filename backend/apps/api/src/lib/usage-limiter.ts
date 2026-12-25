/**
 * Acota el costo por estudiante: una extracción a la vez y un máximo por hora. Vive en memoria,
 * suficiente mientras la API sea un solo proceso.
 */
import { AppError } from './errors.js';

/** Códigos y mensajes de cada uso del límite. */
export interface LimitErrors {
  busy: { code: string; message: string };
  quota: { code: string; message: string };
}

const HOUR = 3_600_000;

export function createUsageLimiter(
  maxPerHour: number,
  errors: LimitErrors,
  now: () => number = Date.now,
) {
  const running = new Set<string>();
  const history = new Map<string, number[]>();

  return async function limit<T>(userId: string, task: () => Promise<T>): Promise<T> {
    if (running.has(userId)) {
      throw new AppError(429, errors.busy.code, errors.busy.message);
    }
    const recent = (history.get(userId) ?? []).filter((at) => now() - at < HOUR);
    if (recent.length >= maxPerHour) {
      throw new AppError(429, errors.quota.code, errors.quota.message);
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
