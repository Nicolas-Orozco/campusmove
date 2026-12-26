import { OpenAPIHono } from '@hono/zod-openapi';
import { cors } from 'hono/cors';
import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';
import { routePath } from 'hono/route';
import { registerContextRoutes } from './modules/context/routes.js';
import type { ContextService } from './modules/context/service.js';
import { AppError } from './lib/errors.js';
import type { AppEnv } from './lib/http.js';
import type { AuthGateway } from './modules/auth/auth.js';
import { registerAgentRoutes } from './modules/agent/routes.js';
import type { AgentService } from './modules/agent/service.js';
import { registerAuthRoutes } from './modules/auth/routes.js';
import { registerImportRoutes } from './modules/enrollment-import/routes.js';
import type { ImportService } from './modules/enrollment-import/service.js';
import { registerCompanionRoutes } from './modules/companion/routes.js';
import type { CompanionService } from './modules/companion/service.js';
import { registerHealthRoutes, type HealthDependencies } from './modules/health/routes.js';
import type { RunService } from './modules/scheduling/runs.js';
import { registerSchedulingRoutes } from './modules/scheduling/routes.js';
import type { SchedulingService } from './modules/scheduling/service.js';

export interface AppDependencies extends HealthDependencies {
  auth: AuthGateway;
  imports: ImportService;
  scheduling: SchedulingService;
  agent: AgentService;
  runs: RunService;
  companion: CompanionService;
  context: ContextService;
  frontendOrigins?: string[];
  /** Origen público de la propia API, por si hay un proxy delante. */
  publicOrigin?: string;
}

export const OPENAPI_INFO = {
  openapi: '3.1.0',
  info: { title: 'CampusMove API', version: '0.1.0' },
};

export function createApp(deps: AppDependencies): OpenAPIHono<AppEnv> {
  const app = new OpenAPIHono<AppEnv>({
    defaultHook: (result, c) => {
      if (result.success) return;
      // Solo rutas y motivo: nunca los valores recibidos.
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return c.json(
        { error: { code: 'invalid_request', message: 'La petición no es válida.', details } },
        400,
      );
    },
  });

  app.onError((error, c) => {
    if (error instanceof AppError) {
      const { code, message, details } = error;
      return c.json({ error: { code, message, details } }, error.status);
    }
    if (error instanceof HTTPException) {
      return c.json(
        { error: { code: 'invalid_request', message: 'La petición no es válida.' } },
        error.status,
      );
    }
    // Ni mensaje ni traza: podrían contener datos del estudiante.
    console.error(`Error interno: ${error.name} en ${c.req.method} ${routePath(c)}`);
    return c.json({ error: { code: 'internal', message: 'Error interno.' } }, 500);
  });

  const origins = deps.frontendOrigins ?? [];
  if (origins.length > 0) {
    app.use('/api/*', cors({ origin: origins, credentials: true }));
  }

  const allowed = new Set([...origins, ...(deps.publicOrigin ? [deps.publicOrigin] : [])]);

  const requireUser = createMiddleware<AppEnv>(async (c, next) => {
    // Un formulario `multipart` se envía sin preflight: CORS no basta para frenarlo.
    const origin = c.req.header('origin');
    const safe = c.req.method === 'GET' || c.req.method === 'HEAD';
    if (!safe && origin && origin !== new URL(c.req.url).origin && !allowed.has(origin)) {
      throw new AppError(403, 'forbidden_origin', 'Origen no permitido.');
    }
    const userId = await deps.auth.getUserId(c.req.raw.headers);
    if (!userId) throw new AppError(401, 'unauthenticated', 'Inicia sesión.');
    c.set('userId', userId);
    c.header('Cache-Control', 'no-store');
    await next();
  });
  // Cada patrón `/*` cubre también su ruta base.
  for (const path of [
    '/api/imports/*',
    '/api/catalogs/*',
    '/api/schedules/*',
    '/api/schedule-runs/*',
    '/api/conversations/*',
    '/api/companion/*',
    '/api/context/*',
    '/api/tasks/*',
    '/api/recommendations/*',
  ]) {
    app.use(path, requireUser);
  }

  registerHealthRoutes(app, deps);
  registerAuthRoutes(app, deps.auth);
  registerImportRoutes(app, deps.imports);
  registerSchedulingRoutes(app, deps.scheduling);
  registerAgentRoutes(app, deps.agent, deps.runs);
  registerCompanionRoutes(app, deps.companion);
  registerContextRoutes(app, deps.context);

  app.doc31('/openapi.json', OPENAPI_INFO);

  return app;
}

/** El contrato no depende de la base de datos ni de Gemini. */
export function buildOpenApiDocument() {
  const unused = () => Promise.reject(new Error('Solo para generar el contrato'));
  const app = createApp({
    checkDatabase: unused,
    auth: { handler: unused, getUserId: unused },
    imports: {} as ImportService,
    scheduling: {} as SchedulingService,
    agent: {} as AgentService,
    runs: {} as RunService,
    companion: {} as CompanionService,
    context: {} as ContextService,
  });
  return app.getOpenAPI31Document(OPENAPI_INFO);
}
