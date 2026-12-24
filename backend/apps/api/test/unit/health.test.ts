import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';

describe('GET /health', () => {
  it('responde 200 si la base de datos responde', async () => {
    const app = createApp({ checkDatabase: () => Promise.resolve(true) });
    const response = await app.request('/health');

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ status: 'ok', checks: { database: 'up' } });
  });

  it('responde 503 si la base de datos no responde', async () => {
    const app = createApp({ checkDatabase: () => Promise.resolve(false) });
    const response = await app.request('/health');

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: 'degraded', checks: { database: 'down' } });
  });
});

describe('GET /openapi.json', () => {
  it('documenta /health con sus dos respuestas', async () => {
    const app = createApp({ checkDatabase: () => Promise.resolve(true) });
    const response = await app.request('/openapi.json');

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      openapi: '3.1.0',
      paths: { '/health': { get: { responses: { 200: {}, 503: {} } } } },
      components: { schemas: { Health: { type: 'object' } } },
    });
  });
});
