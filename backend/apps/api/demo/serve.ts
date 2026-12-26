/** La API de siempre, apuntando a la base de demostración. */
import { databaseUrl, DEMO_DATABASE } from './database.js';

const base = process.env['DATABASE_URL'];
if (!base) throw new Error('DATABASE_URL es obligatoria.');
process.env['DATABASE_URL'] = databaseUrl(base, DEMO_DATABASE);
await import('../src/server.js');
