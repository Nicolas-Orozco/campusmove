/** Recorrido de punta a punta de la demo, sin Gemini, sobre una base desechable. */
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { extraction, renderMaterial } from '../../demo/data.js';
import { runDemo } from '../../demo/flow.js';
import { createDatabase } from '../../src/db/client.js';
import { runMigrations } from '../../src/db/migrations.js';
import { createPool } from '../../src/db/pool.js';
import { createTempDatabase } from '../support/temp-database.js';

describe('demo reproducible', () => {
  it('el material en texto coincide con los datos precargados', async () => {
    const text = await readFile(new URL('../../demo/matricula.txt', import.meta.url), 'utf8');
    expect(text).toBe(renderMaterial(extraction));
  });

  // Fechas distintas: el recorrido no depende del día en que se prepare.
  it.each(['2026-12-27T09:00:00-05:00', '2027-03-17T23:00:00-05:00'])(
    'importa, optimiza, confirma, acompaña y aprende (%s)',
    async (now) => {
      const database = await createTempDatabase();
      const pool = createPool(database.url);
      try {
        const db = createDatabase(pool);
        await runMigrations(db);
        const summary = await runDemo({
          db,
          secret: 'solo-para-pruebas-0123456789-abcdefghij',
          now: new Date(now),
        });

        expect(summary).toMatchObject({
          catalogCourses: 5,
          travelVerified: true,
          durations: [{ kind: 'study', minutes: 30 }],
          lastMinutes: 30,
        });
        expect(summary.alternatives).toBeGreaterThan(1);
      } finally {
        await pool.end();
        await database.drop();
      }
    },
  );
});
