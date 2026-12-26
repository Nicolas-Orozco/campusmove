/** Servidor HTTP real: la API sigue respondiendo mientras un hilo busca. */
import { serve } from '@hono/node-server';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { AgentService } from '../../src/modules/agent/service.js';
import type { ContextService } from '../../src/modules/context/service.js';
import type { CompanionService } from '../../src/modules/companion/service.js';
import type { RunService } from '../../src/modules/scheduling/runs.js';
import type { ImportService } from '../../src/modules/enrollment-import/service.js';
import { createEnginePool } from '../../src/modules/scheduling/engine-pool.js';
import type { SchedulingService } from '../../src/modules/scheduling/service.js';
import { heavyRequest, smallRequest } from '../support/heavy-schedule.js';

const engines = createEnginePool({ threads: 1 });
let request = heavyRequest;
let outcome: Promise<unknown> = Promise.resolve();
let server: ReturnType<typeof serve>;
let url: string;

const scheduling: SchedulingService = {
  generate: (_userId, _input, signal) => {
    const result = engines.run(request, signal);
    outcome = result.catch((error: unknown) => error);
    return result.then(() => Promise.reject(new Error('solo interesa la carga')));
  },
};

beforeAll(async () => {
  const app = createApp({
    checkDatabase: () => Promise.resolve(true),
    auth: {
      handler: () => Promise.resolve(new Response(null, { status: 404 })),
      getUserId: () => Promise.resolve('ana'),
    },
    imports: {} as ImportService,
    scheduling,
    agent: {} as AgentService,
    runs: {} as RunService,
    companion: {} as CompanionService,
    context: {} as ContextService,
  });
  url = await new Promise((resolve) => {
    server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }, (info: AddressInfo) => {
      resolve(`http://127.0.0.1:${String(info.port)}`);
    });
  });
});

afterAll(async () => {
  server.close();
  await engines.close();
});

const body = JSON.stringify({
  catalogId: '00000000-0000-4000-8000-000000000000',
  courses: [{ courseId: '00000000-0000-4000-8000-000000000001' }],
  availability: [{ day: 'lunes', start: '07:00', end: '22:00' }],
});

const generate = (signal: AbortSignal) =>
  fetch(`${url}/api/schedules/generate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    signal,
  });

describe('API bajo carga', () => {
  it('responde /health durante una búsqueda intensiva y la cancela si el cliente se va', async () => {
    const client = new AbortController();
    const pending = generate(client.signal).catch(() => 'abortada');
    while (engines.stats().running === 0) await sleep(10);

    const latencies: number[] = [];
    for (let i = 0; i < 10; i++) {
      const start = performance.now();
      expect((await fetch(`${url}/health`)).status).toBe(200);
      latencies.push(performance.now() - start);
      await sleep(50);
    }
    // La búsqueda seguía en marcha mientras se respondía.
    expect(engines.stats().running).toBe(1);
    expect(Math.max(...latencies)).toBeLessThan(500);

    client.abort();
    expect(await pending).toBe('abortada');
    await expect(outcome).resolves.toMatchObject({ code: 'cancelled' });

    request = smallRequest;
    await expect(engines.run(request)).resolves.toMatchObject({ outcome: 'found' });
  }, 30_000);
});
