import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { integer, pgTable, text } from 'drizzle-orm/pg-core';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createPool, isDatabaseUp } from '../../src/db/pool.js';
import { applySchema } from '../support/drizzle-schema.js';
import { createTempDatabase, type TempDatabase } from '../support/temp-database.js';

const probe = pgTable('probe', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  label: text().notNull(),
});

let database: TempDatabase;
let pool: pg.Pool;

beforeAll(async () => {
  database = await createTempDatabase();
  pool = createPool(database.url);
});

afterAll(async () => {
  await pool.end();
  await database.drop();
});

describe('PostgreSQL', () => {
  it('es la versión 17', async () => {
    const result = await pool.query<{ server_version_num: string }>('show server_version_num');
    expect(Number(result.rows[0]?.server_version_num)).toBeGreaterThanOrEqual(170_000);
    expect(Number(result.rows[0]?.server_version_num)).toBeLessThan(180_000);
  });

  it('funciona con Drizzle sobre node-postgres', async () => {
    await applySchema(pool, { probe });
    const db = drizzle(pool);

    await db.insert(probe).values({ label: 'hola' });
    const rows = await db.select().from(probe).where(eq(probe.label, 'hola'));

    expect(rows).toEqual([{ id: 1, label: 'hola' }]);
  });

  it('se refleja en GET /health', async () => {
    const app = createApp({ checkDatabase: () => isDatabaseUp(pool) });
    expect((await app.request('/health')).status).toBe(200);
  });

  it('responde 503 si no hay servidor', async () => {
    const unreachable = createPool('postgres://nobody:nothing@127.0.0.1:1/none');
    const app = createApp({ checkDatabase: () => isDatabaseUp(unreachable) });

    expect((await app.request('/health')).status).toBe(503);
    await unreachable.end();
  });
});
