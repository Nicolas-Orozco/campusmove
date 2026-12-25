import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createDatabase } from './db/client.js';
import { createPool, isDatabaseUp } from './db/pool.js';
import { createAuth } from './modules/auth/auth.js';
import { createGeminiExtractor } from './modules/enrollment-import/extractor.js';
import { createImportService } from './modules/enrollment-import/service.js';
import { createEnginePool } from './modules/scheduling/engine-pool.js';
import { createSchedulingService } from './modules/scheduling/service.js';

// El material de los estudiantes no debe salir hacia servicios de trazas de LangChain.
process.env['LANGSMITH_TRACING'] = 'false';
process.env['LANGCHAIN_TRACING_V2'] = 'false';

const env = loadEnv(process.env);
const pool = createPool(env.DATABASE_URL);
const db = createDatabase(pool);

const imports = createImportService({
  db,
  extractor: createGeminiExtractor({ apiKey: env.GOOGLE_API_KEY, model: env.GEMINI_MODEL }),
});

const engine = createEnginePool();

const app = createApp({
  checkDatabase: () => isDatabaseUp(pool),
  auth: createAuth({
    db,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: env.FRONTEND_ORIGINS,
  }),
  imports,
  scheduling: createSchedulingService({
    getCatalog: (userId, id) => imports.getCatalog(userId, id),
    engine: engine.run,
  }),
  frontendOrigins: env.FRONTEND_ORIGINS,
  publicOrigin: new URL(env.BETTER_AUTH_URL).origin,
});

const server = serve({ fetch: app.fetch, hostname: env.HOST, port: env.PORT }, (info) => {
  console.log(`CampusMove API en http://${env.HOST}:${info.port}`);
});

function shutdown(): void {
  server.close(() => {
    void Promise.all([engine.close(), pool.end()]).then(() => process.exit(0));
  });
  // Límite por si quedan conexiones HTTP abiertas.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
