import { z } from '@hono/zod-openapi';

export interface AppEnv {
  Variables: { userId: string };
}

export const errorSchema = z
  .object({
    error: z.object({ code: z.string(), message: z.string(), details: z.unknown().optional() }),
  })
  .openapi('Error');

export const jsonContent = <T>(schema: T) => ({ 'application/json': { schema } });

type ErrorResponse = {
  description: string;
  content: ReturnType<typeof jsonContent<typeof errorSchema>>;
};

export function errorResponses<S extends number>(...statuses: S[]): Record<S, ErrorResponse> {
  return Object.fromEntries(
    statuses.map((status) => [status, { description: 'Error', content: jsonContent(errorSchema) }]),
  ) as Record<S, ErrorResponse>;
}
