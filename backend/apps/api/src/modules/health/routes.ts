import { createRoute, z, type OpenAPIHono } from '@hono/zod-openapi';
import type { AppEnv } from '../../lib/http.js';

const healthSchema = z
  .object({
    status: z.enum(['ok', 'degraded']),
    checks: z.object({ database: z.enum(['up', 'down']) }),
  })
  .openapi('Health');

const healthRoute = createRoute({
  method: 'get',
  path: '/health',
  tags: ['system'],
  summary: 'Estado del servicio y de sus dependencias',
  responses: {
    200: {
      description: 'El servicio y la base de datos responden',
      content: { 'application/json': { schema: healthSchema } },
    },
    503: {
      description: 'La base de datos no responde',
      content: { 'application/json': { schema: healthSchema } },
    },
  },
});

export interface HealthDependencies {
  checkDatabase: () => Promise<boolean>;
}

export function registerHealthRoutes(app: OpenAPIHono<AppEnv>, deps: HealthDependencies): void {
  app.openapi(healthRoute, async (c) => {
    c.header('Cache-Control', 'no-store');
    if (await deps.checkDatabase()) {
      return c.json({ status: 'ok' as const, checks: { database: 'up' as const } }, 200);
    }
    return c.json({ status: 'degraded' as const, checks: { database: 'down' as const } }, 503);
  });
}
