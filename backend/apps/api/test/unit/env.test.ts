import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';

const DATABASE_URL = 'postgres://user:secret@localhost:5432/db';

describe('loadEnv', () => {
  it('aplica valores por defecto', () => {
    expect(loadEnv({ DATABASE_URL })).toEqual({
      NODE_ENV: 'development',
      HOST: '127.0.0.1',
      PORT: 3000,
      DATABASE_URL,
    });
  });

  it('acepta cualquier puerto TCP válido', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 65535 }), (port) => {
        expect(loadEnv({ DATABASE_URL, PORT: String(port) }).PORT).toBe(port);
      }),
    );
  });

  it('rechaza cualquier puerto fuera de rango', async () => {
    const outOfRange = fc.oneof(fc.integer({ max: 0 }), fc.integer({ min: 65536 }));
    await fc.assert(
      fc.property(outOfRange, (port) => {
        expect(() => loadEnv({ DATABASE_URL, PORT: String(port) })).toThrow('PORT');
      }),
    );
  });

  it('no filtra valores en el mensaje de error', () => {
    const load = () => loadEnv({ DATABASE_URL: 'mysql://user:secret@localhost/db' });

    expect(load).toThrow('DATABASE_URL');
    expect(load).not.toThrow('secret');
  });
});
