/** Flujo HTTP completo: PostgreSQL y Better Auth reales, extractor simulado. */
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDatabase } from '../../src/db/client.js';
import { runMigrations } from '../../src/db/migrations.js';
import { createPool } from '../../src/db/pool.js';
import type { AgentService } from '../../src/modules/agent/service.js';
import type { ContextService } from '../../src/modules/context/service.js';
import type { CompanionService } from '../../src/modules/companion/service.js';
import type { RunService } from '../../src/modules/scheduling/runs.js';
import { AppError } from '../../src/lib/errors.js';
import { createAuth } from '../../src/modules/auth/auth.js';
import type { Extraction } from '../../src/modules/enrollment-import/extraction-schema.js';
import type { ExtractionInput } from '../../src/modules/enrollment-import/input.js';
import {
  createImportService,
  type ImportView,
} from '../../src/modules/enrollment-import/service.js';
import { createEnginePool, type EnginePool } from '../../src/modules/scheduling/engine-pool.js';
import type { ScheduleResponse } from '../../src/modules/scheduling/schema.js';
import { createSchedulingService } from '../../src/modules/scheduling/service.js';
import { course, sampleExtraction, section, session } from '../support/extraction.js';
import { createTempDatabase, type TempDatabase } from '../support/temp-database.js';

const ORIGIN = 'http://localhost:4321';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const TEXT = 'ZZ101 A1 lunes 08:00-10:00';

let database: TempDatabase;
let pool: pg.Pool;
let engines: EnginePool;
let app: ReturnType<typeof createApp>;
let next: () => Promise<Extraction>;
const received: ExtractionInput[] = [];

beforeAll(async () => {
  database = await createTempDatabase();
  pool = createPool(database.url);
  const db = createDatabase(pool);
  await runMigrations(db);
  engines = createEnginePool();
  const imports = createImportService({
    db,
    extractor: (input) => {
      received.push(input);
      return next();
    },
    maxImportsPerHour: 50,
  });
  app = createApp({
    checkDatabase: () => Promise.resolve(true),
    auth: createAuth({
      db,
      secret: 'solo-para-pruebas-0123456789-abcdefghij',
      baseURL: 'http://localhost:3000',
      trustedOrigins: [ORIGIN],
    }),
    imports,
    scheduling: createSchedulingService({
      getCatalog: (userId, id) => imports.getCatalog(userId, id),
      engine: engines.run,
    }),
    agent: {} as AgentService,
    runs: {} as RunService,
    companion: {} as CompanionService,
    context: {} as ContextService,
    frontendOrigins: [ORIGIN],
  });
});

afterAll(async () => {
  await engines.close();
  await pool.end();
  await database.drop();
});

async function signUp(email: string): Promise<string> {
  const response = await app.request('/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ name: 'Persona', email, password: 'contraseña-de-prueba' }),
  });
  expect(response.status).toBe(200);
  return response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
}

const json = (cookie: string, method: string, body?: unknown): RequestInit => ({
  method,
  headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' },
  ...(body !== undefined && { body: JSON.stringify(body) }),
});

function upload(cookie: string, text: string | null, images: Uint8Array<ArrayBuffer>[] = []) {
  const form = new FormData();
  if (text !== null) form.set('text', text);
  for (const image of images) form.append('images', new Blob([image]), 'captura.png');
  return app.request('/api/imports', {
    method: 'POST',
    headers: { cookie, origin: ORIGIN },
    body: form,
  });
}

async function createImport(cookie: string, extraction = sampleExtraction()): Promise<ImportView> {
  next = () => Promise.resolve(extraction);
  const response = await upload(cookie, TEXT);
  expect(response.status).toBe(201);
  return (await response.json()) as ImportView;
}

const errorCode = async (response: Response) =>
  ((await response.json()) as { error: { code: string } }).error.code;

const broken = (): Extraction => ({
  courses: [course({ sections: [section({ sessions: [session({ day: null })] })] })],
});

describe('importación y catálogo', () => {
  let ana: string;
  let beto: string;

  beforeAll(async () => {
    ana = await signUp('ana@example.com');
    beto = await signUp('beto@example.com');
  });

  it('exige sesión en todas las rutas de datos', async () => {
    for (const path of ['/api/imports', '/api/catalogs']) {
      expect((await app.request(path)).status).toBe(401);
    }
    expect((await upload('', TEXT)).status).toBe(401);
  });

  it.each([
    ['texto', TEXT, 0, ['text']],
    ['imágenes', null, 2, ['image-1', 'image-2']],
    ['ambos', TEXT, 1, ['image-1', 'text']],
  ])('crea un borrador desde %s', async (_, text, count, sources) => {
    next = () => Promise.resolve(sampleExtraction());

    const response = await upload(ana, text, Array<Uint8Array<ArrayBuffer>>(count).fill(PNG));
    const body = (await response.json()) as ImportView;

    expect(response.status).toBe(201);
    expect(body).toMatchObject({ status: 'draft', version: 1, sources });
    expect(body.draft.courses[0]?.sections[0]?.sessions).toHaveLength(2);
    expect(received.at(-1)?.images).toHaveLength(count);
  });

  it('corrige un borrador con errores, lo confirma y lo lee como catálogo', async () => {
    const created = await createImport(ana, broken());
    expect(created.issues.map((i) => i.code)).toContain('missing_schedule');

    const rejected = await app.request(
      `/api/imports/${created.id}/confirm`,
      json(ana, 'POST', { version: 1 }),
    );
    expect(rejected.status).toBe(422);
    expect(await errorCode(rejected)).toBe('draft_has_errors');

    const draft = structuredClone(created.draft);
    const target = draft.courses[0]?.sections[0]?.sessions[0];
    if (target) target.day = 'martes';
    const updated = await app.request(
      `/api/imports/${created.id}/draft`,
      json(ana, 'PUT', { version: 1, draft }),
    );
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ version: 2, issues: [] });

    const stale = await app.request(
      `/api/imports/${created.id}/draft`,
      json(ana, 'PUT', { version: 1, draft }),
    );
    expect(await errorCode(stale)).toBe('version_conflict');

    const confirmed = await app.request(
      `/api/imports/${created.id}/confirm`,
      json(ana, 'POST', { version: 2 }),
    );
    expect(confirmed.status).toBe(201);
    const { catalogId } = (await confirmed.json()) as { catalogId: string };

    const catalog = await app.request(`/api/catalogs/${catalogId}`, json(ana, 'GET'));
    expect(await catalog.json()).toMatchObject({
      courses: [
        {
          code: 'ZZ101',
          credits: 4,
          sections: [
            {
              code: 'A1',
              modality: 'presencial',
              sessions: [{ day: 'martes', start: '08:00' }],
            },
          ],
        },
      ],
    });

    for (const [method, path, body] of [
      ['PUT', `/api/imports/${created.id}/draft`, { version: 2, draft }],
      ['POST', `/api/imports/${created.id}/confirm`, { version: 2 }],
    ] as const) {
      const again = await app.request(path, json(ana, method, body));
      expect(await errorCode(again)).toBe('already_confirmed');
    }
  });

  it('aísla los datos entre estudiantes', async () => {
    const own = await createImport(ana);
    const confirmed = await app.request(
      `/api/imports/${own.id}/confirm`,
      json(ana, 'POST', { version: 1 }),
    );
    const { catalogId } = (await confirmed.json()) as { catalogId: string };
    const draft = await createImport(ana);

    for (const [method, path, body] of [
      ['GET', `/api/imports/${draft.id}`, undefined],
      ['PUT', `/api/imports/${draft.id}/draft`, { version: 1, draft: draft.draft }],
      ['POST', `/api/imports/${draft.id}/confirm`, { version: 1 }],
      ['DELETE', `/api/imports/${draft.id}`, undefined],
      ['GET', `/api/catalogs/${catalogId}`, undefined],
    ] as const) {
      const response = await app.request(path, json(beto, method, body));
      expect(response.status, `${method} ${path}`).toBe(404);
    }
    for (const path of ['/api/imports', '/api/catalogs']) {
      const response = await app.request(path, json(beto, 'GET'));
      expect(Object.values((await response.json()) as object)).toEqual([[]]);
    }
    expect((await app.request(`/api/imports/${draft.id}`, json(ana, 'GET'))).status).toBe(200);
  });

  it('genera horarios solo desde el catálogo propio y sin modificar nada', async () => {
    const draft = await createImport(ana);
    const confirmed = await app.request(
      `/api/imports/${draft.id}/confirm`,
      json(ana, 'POST', { version: draft.version }),
    );
    const { catalogId } = (await confirmed.json()) as { catalogId: string };
    const read = () => app.request(`/api/catalogs/${catalogId}`, json(ana, 'GET'));
    const before = (await (await read()).json()) as { courses: { id: string }[] };
    const courseId = before.courses[0]?.id;
    const body = {
      catalogId,
      courses: [{ courseId }],
      availability: ['lunes', 'jueves'].map((day) => ({ day, start: '07:00', end: '22:00' })),
      preferences: [{ type: 'shift', shift: 'morning' }],
    };
    const generate = (cookie: string, payload: unknown = body) =>
      app.request('/api/schedules/generate', json(cookie, 'POST', payload));

    const response = await generate(ana);
    const result = (await response.json()) as ScheduleResponse;
    expect(response.status).toBe(200);
    expect(result).toMatchObject({ outcome: 'found', exhaustive: true, timezone: 'America/Lima' });
    expect(result.alternatives[0]).toMatchObject({ rank: 1, score: 50 });
    expect(result.alternatives[0]?.sections[0]?.section.sessions).toHaveLength(2);
    expect(result.alternatives[0]?.freeSlots[0]).toEqual({
      day: 'lunes',
      start: '07:00',
      end: '08:00',
      minutes: 60,
    });
    expect(await (await read()).json()).toEqual(before);

    expect((await generate('')).status).toBe(401);
    const foreign = await generate(beto);
    expect(foreign.status).toBe(404);
    expect(await errorCode(foreign)).toBe('not_found');

    const unknown = await generate(ana, { ...body, courses: [{ courseId: catalogId }] });
    expect(await errorCode(unknown)).toBe('unknown_course');
    const invalid = await generate(ana, {
      ...body,
      preferences: [{ type: 'travel', required: true }],
    });
    expect(invalid.status).toBe(400);
  });

  it('borra la importación junto con su catálogo', async () => {
    const own = await createImport(ana);
    const confirmed = await app.request(
      `/api/imports/${own.id}/confirm`,
      json(ana, 'POST', { version: 1 }),
    );
    const { catalogId } = (await confirmed.json()) as { catalogId: string };

    const removed = await app.request(`/api/imports/${own.id}`, json(ana, 'DELETE'));

    expect(removed.status).toBe(204);
    expect((await app.request(`/api/catalogs/${catalogId}`, json(ana, 'GET'))).status).toBe(404);
    const orphans = await pool.query('select 1 from catalog_course where catalog_id = $1', [
      catalogId,
    ]);
    expect(orphans.rowCount).toBe(0);
  });

  it('no guarda imágenes ni el texto pegado', async () => {
    const secret = 'texto-pegado-que-no-debe-guardarse';
    next = () => Promise.resolve(sampleExtraction());
    await upload(ana, `${TEXT} ${secret}`, [PNG]);

    const dump = await pool.query<{ row: string }>(
      'select row_to_json(e)::text as row from enrollment_import e',
    );
    const stored = dump.rows.map((r) => r.row).join();
    expect(stored).not.toContain(secret);
    expect(stored).not.toContain(Buffer.from(PNG).toString('base64'));
  });

  it('rechaza entradas inválidas sin llamar al extractor', async () => {
    const before = received.length;

    expect(await errorCode(await upload(ana, ''))).toBe('empty_input');
    expect(
      await errorCode(await upload(ana, null, Array<Uint8Array<ArrayBuffer>>(6).fill(PNG))),
    ).toBe('too_many_images');
    expect(await errorCode(await upload(ana, null, [new Uint8Array([1, 2, 3])]))).toBe(
      'unsupported_image',
    );
    const huge = await upload(ana, null, [new Uint8Array(12 * 1024 * 1024)]);
    expect(huge.status).toBe(413);

    const badId = await app.request('/api/imports/no-es-uuid', json(ana, 'GET'));
    expect(badId.status).toBe(400);
    const badDraft = await app.request(
      `/api/imports/${crypto.randomUUID()}/draft`,
      json(ana, 'PUT', { version: 1, draft: { courses: [{}] } }),
    );
    expect(badDraft.status).toBe(400);
    expect(received).toHaveLength(before);
  });

  it('informa los fallos del extractor y no crea borradores vacíos', async () => {
    next = () => Promise.reject(new AppError(504, 'extraction_timeout', 'Tardó demasiado.'));
    expect((await upload(ana, TEXT)).status).toBe(504);

    next = () => Promise.resolve({ courses: [] });
    expect(await errorCode(await upload(ana, TEXT))).toBe('nothing_found');
  });

  it('solo permite una extracción simultánea por estudiante', async () => {
    let release: (value: Extraction) => void = () => undefined;
    const pending = new Promise<Extraction>((resolve) => {
      release = resolve;
    });
    next = () => pending;
    const first = upload(ana, TEXT);
    await expect.poll(() => received.at(-1)?.text).toBe(TEXT);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const second = await upload(ana, TEXT);
    release(sampleExtraction());

    expect(await errorCode(second)).toBe('import_in_progress');
    expect((await first).status).toBe(201);
  });

  it('acepta imágenes legítimas cercanas al límite', async () => {
    next = () => Promise.resolve(sampleExtraction());
    const large = new Uint8Array(3.5 * 1024 * 1024);
    large.set(PNG);

    expect((await upload(ana, null, [large, large])).status).toBe(201);
  });

  it('rechaza escrituras enviadas desde un origen no permitido', async () => {
    const form = new FormData();
    form.set('text', TEXT);
    const before = received.length;

    const response = await app.request('/api/imports', {
      method: 'POST',
      headers: { cookie: ana, origin: 'http://localhost:9999' },
      body: form,
    });

    expect(response.status).toBe(403);
    expect(received).toHaveLength(before);
  });

  it('los errores de autenticación tienen la forma que documenta el contrato', async () => {
    const response = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ email: 'ana@example.com', password: 'contraseña-equivocada' }),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: expect.any(String) as string });
  });

  it('responde CORS solo al origen configurado', async () => {
    const preflight = (origin: string) =>
      app.request('/api/imports', {
        method: 'OPTIONS',
        headers: { origin, 'access-control-request-method': 'POST' },
      });

    expect((await preflight(ORIGIN)).headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(
      (await preflight('http://otro.example')).headers.get('access-control-allow-origin'),
    ).toBeNull();
  });
});
