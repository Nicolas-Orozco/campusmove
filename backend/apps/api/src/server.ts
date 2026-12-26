import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createDatabase } from './db/client.js';
import { createPool, isDatabaseUp } from './db/pool.js';
import { createChatModel } from './lib/gemini.js';
import { createModelMeter } from './lib/model-meter.js';
import { createAgentRunner } from './modules/agent/runner.js';
import { createAgentService } from './modules/agent/service.js';
import { createAuth } from './modules/auth/auth.js';
import { createCompanionQueue } from './modules/companion/queue.js';
import { createCompanionService } from './modules/companion/service.js';
import { createGeminiExtractor } from './modules/enrollment-import/extractor.js';
import { createContextService } from './modules/context/service.js';
import { createImportService } from './modules/enrollment-import/service.js';
import { createEnginePool } from './modules/scheduling/engine-pool.js';
import { createRunService } from './modules/scheduling/runs.js';
import { createSchedulingService } from './modules/scheduling/service.js';

// El material de los estudiantes no debe salir hacia servicios de trazas de LangChain.
process.env['LANGSMITH_TRACING'] = 'false';
process.env['LANGCHAIN_TRACING_V2'] = 'false';

const env = loadEnv(process.env);
const pool = createPool(env.DATABASE_URL);
const db = createDatabase(pool);

const meter = createModelMeter();
const imports = createImportService({
  db,
  extractor: createGeminiExtractor({
    apiKey: env.GOOGLE_API_KEY,
    model: env.GEMINI_MODEL,
    ...(env.GOOGLE_API_KEY && { apiClient: meter.client('extraction', env.GOOGLE_API_KEY) }),
  }),
});

const engine = createEnginePool();

const scheduling = createSchedulingService({
  getCatalog: (userId, id) => imports.getCatalog(userId, id),
  engine: engine.run,
});
const runnerFor = (source: 'conversation' | 'proactive') =>
  env.GOOGLE_API_KEY
    ? createAgentRunner(
        createChatModel(
          {
            apiKey: env.GOOGLE_API_KEY,
            model: env.GEMINI_MODEL,
            apiClient: meter.client(source, env.GOOGLE_API_KEY),
          },
          source,
        ),
      )
    : null;
const runner = runnerFor('conversation');
const companionRunner = runnerFor('proactive');
const queue = createCompanionQueue(env.DATABASE_URL);
const companion = createCompanionService({
  db,
  runner: companionRunner,
  enqueue: queue.enqueue,
  dailyBudget: env.COMPANION_DAILY_BUDGET,
});
const runs = createRunService({
  db,
  listCatalogs: (userId) => imports.listCatalogs(userId),
  onConfirmed: (userId) => companion.notify(userId, 'schedule'),
});
const agent = createAgentService({
  db,
  getCatalog: (userId, id) => imports.getCatalog(userId, id),
  scheduling,
  runs,
  runner,
  companion,
});

const app = createApp({
  checkDatabase: () => isDatabaseUp(pool),
  auth: createAuth({
    db,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: env.FRONTEND_ORIGINS,
  }),
  imports,
  scheduling,
  agent,
  runs,
  companion,
  context: createContextService(db),
  frontendOrigins: env.FRONTEND_ORIGINS,
  publicOrigin: new URL(env.BETTER_AUTH_URL).origin,
});

const server = serve({ fetch: app.fetch, hostname: env.HOST, port: env.PORT }, (info) => {
  console.log(`CampusMove API en http://${env.HOST}:${info.port}`);
});

// Si la base de datos no está disponible, la API sigue en pie sin proactividad.
queue.start(companion).catch((error: unknown) => {
  console.error(`No se inició pg-boss: ${error instanceof Error ? error.name : 'error'}`);
});

function shutdown(): void {
  server.close(() => {
    void queue
      .stop()
      .then(() => Promise.all([engine.close(), pool.end()]))
      .then(() => process.exit(0));
  });
  // Límite por si quedan conexiones HTTP abiertas.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
