import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { AppError } from '../../lib/errors.js';
import type { AppEnv } from '../../lib/http.js';
import { errorResponses, jsonContent } from '../../lib/http.js';
import { SCHEDULE_LIMITS, scheduleRequestSchema, scheduleResponseSchema } from './schema.js';
import type { SchedulingService } from './service.js';

const generate = createRoute({
  method: 'post',
  path: '/api/schedules/generate',
  tags: ['schedules'],
  summary: 'Propone hasta cinco horarios a partir de un catálogo confirmado',
  description:
    'Determinista y sin efectos: no guarda, confirma ni modifica horarios. Revisa `outcome` y ' +
    '`exhaustive`: una búsqueda incompleta no garantiza optimalidad ni inexistencia. ' +
    'Con `travelVerified: false` no se garantiza que los traslados sean posibles.',
  security: [{ cookieAuth: [] }],
  request: {
    body: { required: true, content: jsonContent(scheduleRequestSchema) },
  },
  responses: {
    200: { description: 'Resultado de la búsqueda', content: jsonContent(scheduleResponseSchema) },
    ...errorResponses(400, 401, 403, 404, 413, 429, 503, 504),
  },
});

export function registerSchedulingRoutes(
  app: OpenAPIHono<AppEnv>,
  service: SchedulingService,
): void {
  app.use(
    '/api/schedules/*',
    bodyLimit({
      maxSize: SCHEDULE_LIMITS.requestBytes,
      onError: () => {
        throw new AppError(413, 'request_too_large', 'La petición es demasiado grande.');
      },
    }),
  );
  app.openapi(generate, async (c) =>
    c.json(await service.generate(c.get('userId'), c.req.valid('json'), c.req.raw.signal), 200),
  );
}
