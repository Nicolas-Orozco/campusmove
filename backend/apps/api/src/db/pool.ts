import pg from 'pg';

export function createPool(connectionString: string): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 2000,
    query_timeout: 5000,
  });
  // Sin este listener, un error en una conexión inactiva termina el proceso.
  pool.on('error', (error) => {
    console.error('Error en una conexión inactiva de PostgreSQL:', error.message);
  });
  return pool;
}

export async function isDatabaseUp(pool: pg.Pool): Promise<boolean> {
  try {
    await pool.query('select 1');
    return true;
  } catch {
    return false;
  }
}
