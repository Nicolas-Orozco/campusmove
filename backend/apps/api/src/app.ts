import { OpenAPIHono } from '@hono/zod-openapi';
import { registerHealthRoutes, type HealthDependencies } from './modules/health/routes.js';

export type AppDependencies = HealthDependencies;

export function createApp(deps: AppDependencies): OpenAPIHono {
  const app = new OpenAPIHono();

  registerHealthRoutes(app, deps);

  app.doc31('/openapi.json', {
    openapi: '3.1.0',
    info: { title: 'CampusMove API', version: '0.0.0' },
  });

  return app;
}
