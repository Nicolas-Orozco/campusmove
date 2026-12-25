import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** Error esperado, con un código estable para el cliente y sin datos sensibles. */
export class AppError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
