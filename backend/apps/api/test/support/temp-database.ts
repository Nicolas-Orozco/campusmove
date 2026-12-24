import { randomUUID } from 'node:crypto';
import pg from 'pg';

export interface TempDatabase {
  url: string;
  drop: () => Promise<void>;
}

/** Crea una base de datos desechable para no tocar los datos de desarrollo. */
export async function createTempDatabase(): Promise<TempDatabase> {
  const adminUrl = process.env['DATABASE_URL'];
  if (!adminUrl) {
    throw new Error('DATABASE_URL es obligatoria para las pruebas de integración');
  }

  const name = `test_${randomUUID().replaceAll('-', '')}`;
  await runAsAdmin(adminUrl, `create database ${name}`);

  const url = new URL(adminUrl);
  url.pathname = `/${name}`;

  return {
    url: url.toString(),
    drop: () => runAsAdmin(adminUrl, `drop database if exists ${name} with (force)`),
  };
}

async function runAsAdmin(connectionString: string, statement: string): Promise<void> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}
