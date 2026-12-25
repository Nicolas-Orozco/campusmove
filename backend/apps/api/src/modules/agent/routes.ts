import { createRoute, z, type OpenAPIHono } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { AppError } from '../../lib/errors.js';
import type { AppEnv } from '../../lib/http.js';
import { errorResponses, jsonContent } from '../../lib/http.js';
import { recommendationSchema } from '../companion/schema.js';
import type { RunService } from '../scheduling/runs.js';
import { scheduleRequestSchema, scheduleResponseSchema } from '../scheduling/schema.js';
import { planSchema } from './plan.js';
import type { AgentService } from './service.js';

export const MESSAGE_CHARS = 2_000;

const pendingChange = z
  .object({
    id: z.uuid(),
    baseRevision: z.number().int(),
    reasons: z.array(z.string()),
    plan: planSchema,
  })
  .nullable();
const proposal = z.object({ runId: z.uuid(), rank: z.number().int() }).nullable();
const summary = z.object({
  id: z.uuid(),
  catalogId: z.uuid(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
const conversationBase = summary.extend({
  plan: planSchema,
  planRevision: z.number().int(),
  pendingChange,
  proposal,
});
const run = z
  .object({
    id: z.uuid(),
    conversationId: z.uuid(),
    catalogId: z.uuid(),
    planRevision: z.number().int(),
    createdAt: z.string(),
    current: z.boolean(),
    result: scheduleResponseSchema,
  })
  .openapi('ScheduleRun');
const conversationView = conversationBase
  .extend({
    messages: z.array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
        notices: z.array(z.string()),
        runId: z.uuid().nullable(),
        createdAt: z.string(),
      }),
    ),
    run: run.nullable(),
  })
  .openapi('Conversation');
const turn = z
  .object({
    reply: z.string(),
    /** `true` si el texto del modelo se sustituyó por no coincidir con los datos. */
    replaced: z.boolean(),
    notices: z.array(z.string()),
    plan: planSchema,
    pendingChange,
    proposal,
    run: run.nullable(),
    recommendations: z.array(recommendationSchema),
    usage: z.object({ modelCalls: z.number().int(), toolCalls: z.number().int() }),
  })
  .openapi('Turn');

const confirmed = z
  .object({
    id: z.uuid(),
    runId: z.uuid().nullable(),
    catalogId: z.uuid().nullable(),
    rank: z.number().int(),
    status: z.enum(['active', 'replaced']),
    confirmedAt: z.string(),
    input: scheduleRequestSchema,
    alternative: scheduleResponseSchema.shape.alternatives.element,
  })
  .openapi('ConfirmedSchedule');

const params = z.object({ id: z.uuid() });
const security = [{ cookieAuth: [] }];
const tags = ['agent'];
const body = <T extends z.ZodType>(schema: T) => ({ required: true, content: jsonContent(schema) });

const createConversation = createRoute({
  method: 'post',
  path: '/api/conversations',
  tags,
  security,
  request: { body: body(z.strictObject({ catalogId: z.uuid() })) },
  responses: {
    201: { description: 'Conversación', content: jsonContent(conversationBase) },
    ...errorResponses(400, 401, 403, 404),
  },
});
const listConversations = createRoute({
  method: 'get',
  path: '/api/conversations',
  tags,
  security,
  responses: {
    200: {
      description: 'Conversaciones propias',
      content: jsonContent(z.object({ conversations: z.array(summary) })),
    },
    ...errorResponses(401),
  },
});
const getConversation = createRoute({
  method: 'get',
  path: '/api/conversations/{id}',
  tags,
  security,
  request: { params },
  responses: {
    200: { description: 'Conversación', content: jsonContent(conversationView) },
    ...errorResponses(400, 401, 404),
  },
});
const deleteConversation = createRoute({
  method: 'delete',
  path: '/api/conversations/{id}',
  tags,
  security,
  request: { params },
  responses: { 204: { description: 'Borrada' }, ...errorResponses(400, 401, 403, 404) },
});
const sendMessage = createRoute({
  method: 'post',
  path: '/api/conversations/{id}/messages',
  tags,
  security,
  summary: 'Envía un mensaje al agente',
  description: 'Puede tardar hasta 60 segundos. Dibuja los horarios con `run`, no con el texto.',
  request: {
    params,
    body: body(z.strictObject({ content: z.string().trim().min(1).max(MESSAGE_CHARS) })),
  },
  responses: {
    200: { description: 'Turno', content: jsonContent(turn) },
    ...errorResponses(400, 401, 403, 404, 409, 413, 429, 502, 503, 504),
  },
});
const resolveChange = createRoute({
  method: 'post',
  path: '/api/conversations/{id}/changes/{changeId}',
  tags,
  security,
  summary: 'Aprueba o descarta una relajación pendiente',
  request: {
    params: z.object({ id: z.uuid(), changeId: z.uuid() }),
    body: body(z.strictObject({ approve: z.boolean() })),
  },
  responses: {
    200: { description: 'Conversación', content: jsonContent(conversationBase) },
    ...errorResponses(400, 401, 403, 404, 409),
  },
});
const getRun = createRoute({
  method: 'get',
  path: '/api/schedule-runs/{id}',
  tags: ['schedules'],
  security,
  request: { params },
  responses: {
    200: { description: 'Búsqueda guardada', content: jsonContent(run) },
    ...errorResponses(400, 401, 404),
  },
});
const confirm = createRoute({
  method: 'post',
  path: '/api/schedules/confirm',
  tags: ['schedules'],
  security,
  summary: 'Confirma una alternativa (no realiza la matrícula en la UPC)',
  request: {
    body: body(
      z.strictObject({
        runId: z.uuid(),
        rank: z.number().int().min(1).max(5),
        replaces: z.uuid().optional(),
        acceptUnverifiedTravel: z.boolean().optional(),
        acceptOlderCatalog: z.boolean().optional(),
      }),
    ),
  },
  responses: {
    201: { description: 'Horario confirmado', content: jsonContent(confirmed) },
    ...errorResponses(400, 401, 403, 404, 409),
  },
});
const listConfirmed = createRoute({
  method: 'get',
  path: '/api/schedules/confirmed',
  tags: ['schedules'],
  security,
  responses: {
    200: {
      description: 'Horario activo e historial',
      content: jsonContent(z.object({ schedules: z.array(confirmed) })),
    },
    ...errorResponses(401),
  },
});

export function registerAgentRoutes(
  app: OpenAPIHono<AppEnv>,
  agent: AgentService,
  runs: RunService,
): void {
  app.use(
    '/api/conversations/*',
    bodyLimit({
      maxSize: 16 * 1024,
      onError: () => {
        throw new AppError(413, 'request_too_large', 'La petición es demasiado grande.');
      },
    }),
  );
  app.openapi(createConversation, async (c) =>
    c.json(await agent.create(c.get('userId'), c.req.valid('json').catalogId), 201),
  );
  app.openapi(listConversations, async (c) =>
    c.json({ conversations: await agent.list(c.get('userId')) }, 200),
  );
  app.openapi(getConversation, async (c) =>
    c.json(await agent.get(c.get('userId'), c.req.valid('param').id), 200),
  );
  app.openapi(deleteConversation, async (c) => {
    await agent.remove(c.get('userId'), c.req.valid('param').id);
    return c.body(null, 204);
  });
  app.openapi(sendMessage, async (c) => {
    const { id } = c.req.valid('param');
    const { content } = c.req.valid('json');
    return c.json(await agent.send(c.get('userId'), id, content, c.req.raw.signal), 200);
  });
  app.openapi(resolveChange, async (c) => {
    const { id, changeId } = c.req.valid('param');
    const { approve } = c.req.valid('json');
    return c.json(await agent.resolveChange(c.get('userId'), id, changeId, approve), 200);
  });
  app.openapi(getRun, async (c) =>
    c.json(await runs.get(c.get('userId'), c.req.valid('param').id), 200),
  );
  app.openapi(confirm, async (c) =>
    c.json(await runs.confirm(c.get('userId'), c.req.valid('json')), 201),
  );
  app.openapi(listConfirmed, async (c) =>
    c.json({ schedules: await runs.listConfirmed(c.get('userId')) }, 200),
  );
}
