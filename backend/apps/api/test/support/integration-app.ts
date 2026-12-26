/** App completa sobre una base desechable, con extractor y modelo simulados. */
import type pg from 'pg';
import { createApp } from '../../src/app.js';
import { createDatabase, type Database } from '../../src/db/client.js';
import { runMigrations } from '../../src/db/migrations.js';
import { createPool } from '../../src/db/pool.js';
import { createAgentRunner } from '../../src/modules/agent/runner.js';
import { createAgentService, type AgentServiceOptions } from '../../src/modules/agent/service.js';
import type { CompanionOptions, Trigger } from '../../src/modules/companion/service.js';
import { createCompanionService } from '../../src/modules/companion/service.js';
import { createAuth } from '../../src/modules/auth/auth.js';
import type { Extraction } from '../../src/modules/enrollment-import/extraction-schema.js';
import type { Extractor } from '../../src/modules/enrollment-import/extractor.js';
import { createContextService } from '../../src/modules/context/service.js';
import { createImportService } from '../../src/modules/enrollment-import/service.js';
import { createEnginePool } from '../../src/modules/scheduling/engine-pool.js';
import { createRunService } from '../../src/modules/scheduling/runs.js';
import { createSchedulingService } from '../../src/modules/scheduling/service.js';
import { ScriptedModel } from './scripted-model.js';
import { createTempDatabase } from './temp-database.js';

export const ORIGIN = 'http://localhost:4321';

export async function createIntegrationApp(
  overrides: Partial<Pick<AgentServiceOptions, 'maxTurnsPerHour' | 'timeoutMs' | 'runner'>> = {},
  /** El smoke pasa aquí el extractor real. */
  extractor?: Extractor,
  companionOverrides: Partial<Omit<CompanionOptions, 'db'>> = {},
) {
  const database = await createTempDatabase();
  const pool: pg.Pool = createPool(database.url);
  const db: Database = createDatabase(pool);
  await runMigrations(db);

  const engines = createEnginePool();
  /** Simula un motor que agotó su presupuesto. */
  const flags = { incompleteSearch: false };
  const model = new ScriptedModel();
  let extraction: Extraction = { courses: [] };
  const imports = createImportService({
    db,
    extractor: extractor ?? (() => Promise.resolve(extraction)),
    maxImportsPerHour: 100,
  });
  const scheduling = createSchedulingService({
    getCatalog: (userId, id) => imports.getCatalog(userId, id),
    engine: async (request, signal) => {
      const result = await engines.run(request, signal);
      return flags.incompleteSearch ? { ...result, exhaustive: false } : result;
    },
    maxPerHour: 1000,
  });
  /** Reloj controlado: las pruebas fijan `clock.now`. */
  const clock = { now: new Date() };
  const enqueued: { userId: string; trigger: Trigger }[] = [];
  const companionModel = new ScriptedModel();
  const companion = createCompanionService({
    db,
    runner: createAgentRunner(companionModel),
    now: () => clock.now,
    enqueue: (userId, trigger) => {
      enqueued.push({ userId, trigger });
      return Promise.resolve();
    },
    ...companionOverrides,
  });
  const runs = createRunService({
    db,
    listCatalogs: (userId) => imports.listCatalogs(userId),
    onConfirmed: (userId) => companion.notify(userId, 'schedule'),
  });
  const app = createApp({
    checkDatabase: () => Promise.resolve(true),
    frontendOrigins: [ORIGIN],
    auth: createAuth({
      db,
      secret: 'solo-para-pruebas-0123456789-abcdefghij',
      baseURL: 'http://localhost:3000',
      trustedOrigins: [ORIGIN],
    }),
    imports,
    scheduling,
    runs,
    companion,
    context: createContextService(db),
    agent: createAgentService({
      companion,
      db,
      getCatalog: (userId, id) => imports.getCatalog(userId, id),
      scheduling,
      runs,
      runner: createAgentRunner(model),
      maxTurnsPerHour: 1000,
      ...overrides,
    }),
  });

  // El tipo lo declara quien llama: es el contrato que la prueba espera.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
  async function call<T = unknown>(cookie: string, method: string, path: string, body?: unknown) {
    const response = await app.request(path, {
      method,
      headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as T };
  }

  async function signUp(email: string): Promise<string> {
    const response = await app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ name: 'Persona', email, password: 'contraseña-de-prueba' }),
    });
    return response.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
  }

  /** Importa y confirma un catálogo ficticio por la API. */
  async function createCatalog(
    cookie: string,
    content: Extraction,
    material = 'material ficticio',
  ): Promise<string> {
    extraction = content;
    const form = new FormData();
    form.set('text', material);
    const created = await app.request('/api/imports', {
      method: 'POST',
      headers: { cookie, origin: ORIGIN },
      body: form,
    });
    const { id, version } = (await created.json()) as { id: string; version: number };
    const confirmed = await call<{ catalogId: string }>(
      cookie,
      'POST',
      `/api/imports/${id}/confirm`,
      { version },
    );
    return confirmed.body.catalogId;
  }

  return {
    app,
    db,
    pool,
    url: database.url,
    model,
    flags,
    companion,
    companionModel,
    clock,
    enqueued,
    call,
    signUp,
    createCatalog,
    async close() {
      await engines.close();
      await pool.end();
      await database.drop();
    },
  };
}
