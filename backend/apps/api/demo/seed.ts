/**
 * Prepara la base de demostración. No toca ninguna otra.
 *
 *   pnpm demo:seed             sin Gemini
 *   pnpm demo:seed --live      extracción y última sugerencia con Gemini
 *   pnpm demo:seed --reset     borra SOLO `campusmove_demo` y la vuelve a crear
 */
import pg from 'pg';
import { loadEnv } from '../src/config/env.js';
import { createDatabase } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrations.js';
import { createPool } from '../src/db/pool.js';
import { createChatModel } from '../src/lib/gemini.js';
import { createModelMeter } from '../src/lib/model-meter.js';
import { createGeminiExtractor } from '../src/modules/enrollment-import/extractor.js';
import { databaseUrl, DEMO_DATABASE } from './database.js';
import { runDemo, type DemoOptions } from './flow.js';

const env = loadEnv(process.env);
const args = new Set(process.argv.slice(2));

function liveOptions(): DemoOptions['live'] {
  const apiKey = env.GOOGLE_API_KEY;
  if (!apiKey) throw new Error('--live necesita GOOGLE_API_KEY en .env.');
  const meter = createModelMeter();
  return {
    extractor: createGeminiExtractor({
      apiKey,
      model: env.GEMINI_MODEL,
      apiClient: meter.client('extraction', apiKey),
    }),
    model: createChatModel(
      { apiKey, model: env.GEMINI_MODEL, apiClient: meter.client('proactive', apiKey) },
      'proactive',
    ),
  };
}

const admin = new pg.Client({ connectionString: databaseUrl(env.DATABASE_URL, 'postgres') });
await admin.connect();
try {
  const live = args.has('--live') ? liveOptions() : undefined;
  if (args.has('--reset')) await admin.query(`drop database if exists ${DEMO_DATABASE}`);
  const found = await admin.query('select 1 from pg_database where datname = $1', [DEMO_DATABASE]);
  if (found.rowCount) {
    throw new Error(`${DEMO_DATABASE} ya existe. Usa --reset para recrearla.`);
  }
  await admin.query(`create database ${DEMO_DATABASE}`);

  const pool = createPool(databaseUrl(env.DATABASE_URL, DEMO_DATABASE));
  try {
    const db = createDatabase(pool);
    await runMigrations(db);
    await runDemo({
      db,
      secret: env.BETTER_AUTH_SECRET,
      ...(live && { live }),
      log: console.log,
    });
  } finally {
    await pool.end();
  }
  console.log('\nLista. Arranca la API sobre estos datos con: pnpm demo:serve');
  console.log('Cuenta: demo@example.com / demo-campusmove-2026');
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Error al preparar la demo.');
  if (args.has('--live')) console.error('Sin Gemini: pnpm demo:seed --reset (datos precargados).');
  process.exitCode = 1;
} finally {
  await admin.end();
}
