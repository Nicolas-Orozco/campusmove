import type { ScheduleRequest } from '@campusmove/scheduling-engine';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createEnginePool,
  type EnginePool,
  type EnginePoolOptions,
} from '../../src/modules/scheduling/engine-pool.js';
import { heavyRequest, smallRequest } from '../support/heavy-schedule.js';

const pools: EnginePool[] = [];
const create = (options?: EnginePoolOptions) => {
  const pool = createEnginePool(options);
  pools.push(pool);
  return pool;
};
afterEach(async () => {
  await Promise.all(pools.splice(0).map((pool) => pool.close()));
});

describe('hilos del motor', () => {
  it('devuelve el resultado y reutiliza el hilo', async () => {
    const pool = create();
    await expect(pool.run(smallRequest)).resolves.toMatchObject({ outcome: 'found' });
    await expect(pool.run(smallRequest)).resolves.toMatchObject({ outcome: 'found' });
    expect(pool.stats()).toEqual({ threads: 1, running: 0, queued: 0 });
  });

  it('traduce una petición inválida', async () => {
    const invalid: ScheduleRequest = { ...smallRequest, courses: [] };
    await expect(create().run(invalid)).rejects.toMatchObject({ status: 400 });
  });

  it('no crea más hilos que el máximo y rechaza cuando la cola está llena', async () => {
    const pool = create({ threads: 1, maxQueued: 1 });
    const running = pool.run(heavyRequest);
    const queued = pool.run(smallRequest);
    await expect(pool.run(smallRequest)).rejects.toMatchObject({ code: 'engine_busy' });
    expect(pool.stats()).toEqual({ threads: 1, running: 1, queued: 1 });
    const rejected = Promise.all(
      [running, queued].map((job) => expect(job).rejects.toMatchObject({ status: 503 })),
    );
    await pool.close();
    await rejected;
  });

  it('cancelar detiene la búsqueda en curso o la saca de la cola', async () => {
    const pool = create({ threads: 1 });
    const first = new AbortController();
    const second = new AbortController();
    const running = pool.run(heavyRequest, first.signal);
    const queued = pool.run(smallRequest, second.signal);
    second.abort();
    await expect(queued).rejects.toMatchObject({ code: 'cancelled' });
    first.abort();
    await expect(running).rejects.toMatchObject({ code: 'cancelled' });
    // El hilo terminado se sustituye.
    await expect(pool.run(smallRequest)).resolves.toMatchObject({ outcome: 'found' });
  });

  it('corta las búsquedas que superan el plazo', async () => {
    const pool = create({ threads: 1, timeoutMs: 200 });
    await expect(pool.run(heavyRequest)).rejects.toMatchObject({ status: 504 });
  });

  it('se recupera si un hilo muere', async () => {
    const crash = new URL('data:text/javascript,throw new Error("boom")');
    const pool = create({ threads: 1, workerUrl: crash });
    await expect(pool.run(smallRequest)).rejects.toThrow('terminó inesperadamente');
    await expect(pool.run(smallRequest)).rejects.toThrow('terminó inesperadamente');
  });
});
