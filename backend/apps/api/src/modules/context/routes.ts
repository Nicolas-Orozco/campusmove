import { createRoute, z, type OpenAPIHono } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { AppError } from '../../lib/errors.js';
import { errorResponses, jsonContent, type AppEnv } from '../../lib/http.js';
import { contextViewSchema, studentContextSchema } from './schema.js';
import type { ContextService } from './service.js';

const security = [{ cookieAuth: [] }];
const view = { description: 'Contexto declarado', content: jsonContent(contextViewSchema) };

const get = createRoute({
  method: 'get',
  path: '/api/context',
  tags: ['context'],
  security,
  summary: 'Contexto declarado, con sus choques con el horario confirmado',
  responses: { 200: view, ...errorResponses(401) },
});

const put = createRoute({
  method: 'put',
  path: '/api/context',
  tags: ['context'],
  security,
  summary: 'Sustituye el contexto completo; no cambia el horario confirmado',
  request: {
    body: {
      required: true,
      content: jsonContent(
        z.strictObject({ version: z.number().int().min(0), context: studentContextSchema }),
      ),
    },
  },
  responses: { 200: view, ...errorResponses(400, 401, 403, 409, 413) },
});

const remove = createRoute({
  method: 'delete',
  path: '/api/context',
  tags: ['context'],
  security,
  summary: 'Borra lo declarado',
  responses: { 204: { description: 'Borrado' }, ...errorResponses(401, 403) },
});

export function registerContextRoutes(app: OpenAPIHono<AppEnv>, context: ContextService): void {
  app.use(
    '/api/context',
    bodyLimit({
      maxSize: 32 * 1024,
      onError: () => {
        throw new AppError(413, 'request_too_large', 'La petición es demasiado grande.');
      },
    }),
  );
  app.openapi(get, async (c) => c.json(await context.get(c.get('userId')), 200));
  app.openapi(put, async (c) => {
    const { version, context: next } = c.req.valid('json');
    return c.json(await context.replace(c.get('userId'), version, next), 200);
  });
  app.openapi(remove, async (c) => {
    await context.remove(c.get('userId'));
    return c.body(null, 204);
  });
}
