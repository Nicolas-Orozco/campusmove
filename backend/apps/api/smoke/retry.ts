const TRANSIENT_STATUS = new Set([408, 429, 500, 502, 503, 504]);

/** Errores que pueden resolverse solos: timeout, red caída y ciertos códigos HTTP. */
export function isTransient(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === 'TimeoutError') return true;
  // Así informa `fetch` de Node los fallos de red.
  if (error instanceof TypeError && error.message === 'fetch failed') return true;
  return 'statusCode' in error && TRANSIENT_STATUS.has(Number(error.statusCode));
}

export interface RetryOptions {
  attempts: number;
  timeoutMs: number;
  baseDelayMs: number;
  onRetry?: (error: unknown, attempt: number) => void;
}

/** Cada intento tiene su propio límite de tiempo; la espera se duplica entre intentos. */
export async function withRetry<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  { attempts, timeoutMs, baseDelayMs, onRetry }: RetryOptions,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation(AbortSignal.timeout(timeoutMs));
    } catch (error) {
      if (attempt >= attempts || !isTransient(error)) throw error;
      onRetry?.(error, attempt);
      const delay = baseDelayMs * 2 ** (attempt - 1) * (1 + Math.random() / 2);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}
