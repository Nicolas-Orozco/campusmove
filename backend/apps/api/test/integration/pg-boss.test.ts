import { PgBoss } from 'pg-boss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTempDatabase, type TempDatabase } from '../support/temp-database.js';

let database: TempDatabase;
let boss: PgBoss;

beforeAll(async () => {
  database = await createTempDatabase();
  boss = new PgBoss(database.url);
  boss.on('error', (error) => {
    console.error(error);
  });
  await boss.start();
});

afterAll(async () => {
  await boss.stop({ graceful: false });
  await database.drop();
});

describe('pg-boss', () => {
  it('encola un trabajo y un worker lo procesa', async () => {
    await boss.createQueue('probe');
    const received = new Promise<unknown>((resolve) => {
      void boss.work('probe', { pollingIntervalSeconds: 0.5 }, (jobs) => {
        resolve(jobs[0]?.data);
        return Promise.resolve();
      });
    });

    await boss.send('probe', { value: 42 });

    await expect(received).resolves.toEqual({ value: 42 });
  });
});
