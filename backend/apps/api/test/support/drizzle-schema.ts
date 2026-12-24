import { createRequire } from 'node:module';
import type pg from 'pg';

// drizzle-kit/api solo funciona cargado como CommonJS.
const { generateDrizzleJson, generateMigration } = createRequire(import.meta.url)(
  'drizzle-kit/api',
) as typeof import('drizzle-kit/api');

/** Genera con drizzle-kit el SQL de un esquema y lo aplica a una base vacía. */
export async function applySchema(pool: pg.Pool, schema: Record<string, unknown>): Promise<void> {
  const statements = await generateMigration(generateDrizzleJson({}), generateDrizzleJson(schema));
  for (const statement of statements) {
    await pool.query(statement);
  }
}
