import { createRoute, z, type OpenAPIHono } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { AppError } from '../../lib/errors.js';
import type { AppEnv } from '../../lib/http.js';
import { errorResponses, jsonContent } from '../../lib/http.js';
import { time } from '../scheduling/schema.js';
import { recommendationSchema } from './schema.js';
import { KINDS } from './tools.js';
import type { CompanionService } from './service.js';

const date = z.iso.date().openapi({ example: '2027-03-15' });
const settings = z
  .object({ enabled: z.boolean(), periodStart: date.nullable(), periodEnd: date.nullable() })
  .openapi('CompanionSettings');
const priority = z.enum(['low', 'medium', 'high']);
const taskFields = {
  title: z.string().trim().min(1).max(120),
  dueDate: date.nullable().optional(),
  estimatedMinutes: z.number().int().min(5).max(6000).nullable().optional(),
  priority: priority.optional(),
};
const task = z
  .object({
    id: z.uuid(),
    title: z.string(),
    dueDate: z.string().nullable(),
    estimatedMinutes: z.number().int().nullable(),
    priority,
    status: z.enum(['pending', 'completed']),
    createdAt: z.string(),
  })
  .openapi('Task');
const freeSlots = z
  .object({
    timezone: z.literal('America/Lima'),
    hasSchedule: z.boolean(),
    travelVerified: z.boolean(),
    slots: z.array(
      z.object({
        slotId: z.string(),
        date: z.string(),
        start: z.string(),
        end: z.string(),
        minutes: z.number().int(),
        signals: z.array(z.enum(['pending_task', 'after_class', 'long_day'])),
      }),
    ),
  })
  .openapi('FreeSlots');
const kind = z.enum(KINDS);
const count = z.number().int().min(0);
const profile = z
  .object({
    decisions: z.object({ accept: count, modify: count, dismiss: count }),
    preferences: z.array(
      z.object({
        dimension: z.enum(['category', 'category_time', 'category_context', 'time']),
        kind: kind.nullable(),
        timeOfDay: z.enum(['morning', 'afternoon', 'evening']).nullable(),
        context: z.enum(['pending_task', 'after_class', 'long_day']).nullable(),
        value: z.enum(['preferred', 'less_preferred']),
        samples: count,
        score: z.number().min(-1).max(1),
        description: z.string(),
      }),
    ),
    durations: z.array(z.object({ kind, minutes: count, samples: count, description: z.string() })),
  })
  .openapi('AdaptiveProfile');
const decision = z
  .discriminatedUnion('action', [
    z.strictObject({ action: z.literal('accept') }),
    z.strictObject({ action: z.literal('dismiss') }),
    z.strictObject({
      action: z.literal('modify'),
      start: time.optional(),
      minutes: z.number().int().min(15).max(1440).optional(),
    }),
  ])
  .openapi('RecommendationDecision');

const security = [{ cookieAuth: [] }];
const tags = ['companion'];
const params = z.object({ id: z.uuid() });
const body = <T extends z.ZodType>(schema: T) => ({ required: true, content: jsonContent(schema) });
const ok = <T extends z.ZodType>(description: string, schema: T) => ({
  description,
  content: jsonContent(schema),
});

const getSettings = createRoute({
  method: 'get',
  path: '/api/companion',
  tags,
  security,
  responses: { 200: ok('Ajustes', settings), ...errorResponses(401) },
});
const putSettings = createRoute({
  method: 'put',
  path: '/api/companion',
  tags,
  security,
  summary: 'Activa o desactiva el acompañamiento durante un periodo',
  request: {
    body: body(z.strictObject({ enabled: z.boolean(), periodStart: date, periodEnd: date })),
  },
  responses: { 200: ok('Ajustes', settings), ...errorResponses(400, 401, 403) },
});
const openApp = createRoute({
  method: 'post',
  path: '/api/companion/open',
  tags,
  security,
  summary: 'Avisa de la apertura de la aplicación; devuelve las recomendaciones abiertas',
  responses: {
    200: ok('Abiertas', z.object({ recommendations: z.array(recommendationSchema) })),
    ...errorResponses(401, 403),
  },
});
const getProfile = createRoute({
  method: 'get',
  path: '/api/companion/profile',
  tags,
  security,
  summary: 'Preferencias aprendidas de las decisiones; orientan, no restringen',
  responses: { 200: ok('Perfil', profile), ...errorResponses(401) },
});
const resetProfile = createRoute({
  method: 'delete',
  path: '/api/companion/profile',
  tags,
  security,
  summary: 'Reinicia lo aprendido; el historial de decisiones se conserva',
  responses: { 204: { description: 'Restablecido' }, ...errorResponses(401, 403) },
});
const getFreeSlots = createRoute({
  method: 'get',
  path: '/api/companion/free-slots',
  summary: 'Tramos sin clases ni compromisos registrados; no es la disponibilidad real',
  tags,
  security,
  responses: { 200: ok('Espacios de hoy y mañana', freeSlots), ...errorResponses(401) },
});
const listTasks = createRoute({
  method: 'get',
  path: '/api/tasks',
  tags,
  security,
  responses: { 200: ok('Pendientes', z.object({ tasks: z.array(task) })), ...errorResponses(401) },
});
const createTask = createRoute({
  method: 'post',
  path: '/api/tasks',
  tags,
  security,
  request: { body: body(z.strictObject(taskFields)) },
  responses: { 201: ok('Pendiente', task), ...errorResponses(400, 401, 403, 409) },
});
const updateTask = createRoute({
  method: 'patch',
  path: '/api/tasks/{id}',
  tags,
  security,
  request: {
    params,
    body: body(
      z.strictObject({
        ...taskFields,
        title: taskFields.title.optional(),
        status: z.enum(['pending', 'completed']).optional(),
      }),
    ),
  },
  responses: { 200: ok('Pendiente', task), ...errorResponses(400, 401, 403, 404) },
});
const deleteTask = createRoute({
  method: 'delete',
  path: '/api/tasks/{id}',
  tags,
  security,
  request: { params },
  responses: { 204: { description: 'Borrado' }, ...errorResponses(400, 401, 403, 404) },
});
const listRecommendations = createRoute({
  method: 'get',
  path: '/api/recommendations',
  tags,
  security,
  responses: {
    200: ok('Recientes', z.object({ recommendations: z.array(recommendationSchema) })),
    ...errorResponses(401),
  },
});
const decide = createRoute({
  method: 'post',
  path: '/api/recommendations/{id}/decision',
  tags,
  security,
  summary: 'Acepta, modifica o descarta una recomendación (no cambia el horario)',
  request: { params, body: body(decision) },
  responses: {
    200: ok('Recomendación', recommendationSchema),
    ...errorResponses(400, 401, 403, 404, 409),
  },
});

export function registerCompanionRoutes(
  app: OpenAPIHono<AppEnv>,
  companion: CompanionService,
): void {
  for (const path of ['/api/companion/*', '/api/tasks/*', '/api/recommendations/*']) {
    app.use(
      path,
      bodyLimit({
        maxSize: 4 * 1024,
        onError: () => {
          throw new AppError(413, 'request_too_large', 'La petición es demasiado grande.');
        },
      }),
    );
  }
  app.openapi(getSettings, async (c) => c.json(await companion.getSettings(c.get('userId')), 200));
  app.openapi(putSettings, async (c) =>
    c.json(await companion.setSettings(c.get('userId'), c.req.valid('json')), 200),
  );
  app.openapi(openApp, async (c) => c.json(await companion.open(c.get('userId')), 200));
  app.openapi(getProfile, async (c) => c.json(await companion.getProfile(c.get('userId')), 200));
  app.openapi(resetProfile, async (c) => {
    await companion.resetProfile(c.get('userId'));
    return c.body(null, 204);
  });
  app.openapi(getFreeSlots, async (c) => c.json(await companion.freeSlots(c.get('userId')), 200));
  app.openapi(listTasks, async (c) =>
    c.json({ tasks: await companion.listTasks(c.get('userId')) }, 200),
  );
  app.openapi(createTask, async (c) =>
    c.json(await companion.createTask(c.get('userId'), c.req.valid('json')), 201),
  );
  app.openapi(updateTask, async (c) =>
    c.json(
      await companion.updateTask(c.get('userId'), c.req.valid('param').id, c.req.valid('json')),
      200,
    ),
  );
  app.openapi(deleteTask, async (c) => {
    await companion.deleteTask(c.get('userId'), c.req.valid('param').id);
    return c.body(null, 204);
  });
  app.openapi(listRecommendations, async (c) =>
    c.json({ recommendations: await companion.listRecommendations(c.get('userId')) }, 200),
  );
  app.openapi(decide, async (c) => {
    const view = await companion.decide(
      c.get('userId'),
      c.req.valid('param').id,
      c.req.valid('json'),
    );
    return c.json(view as NonNullable<typeof view>, 200);
  });
}
