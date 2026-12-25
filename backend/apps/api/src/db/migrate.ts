import { loadEnv } from '../config/env.js';
import { createDatabase } from './client.js';
import { runMigrations } from './migrations.js';
import { createPool } from './pool.js';

const pool = createPool(loadEnv(process.env).DATABASE_URL);
try {
  await runMigrations(createDatabase(pool));
  console.log('Migraciones aplicadas.');
} finally {
  await pool.end();
}
