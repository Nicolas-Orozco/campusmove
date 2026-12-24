import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createPool, isDatabaseUp } from './db/pool.js';

const env = loadEnv(process.env);
const pool = createPool(env.DATABASE_URL);
const app = createApp({ checkDatabase: () => isDatabaseUp(pool) });

const server = serve({ fetch: app.fetch, hostname: env.HOST, port: env.PORT }, (info) => {
  console.log(`CampusMove API en http://${env.HOST}:${info.port}`);
});

function shutdown(): void {
  server.close(() => {
    void pool.end().then(() => process.exit(0));
  });
  // Límite por si quedan conexiones HTTP abiertas.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
