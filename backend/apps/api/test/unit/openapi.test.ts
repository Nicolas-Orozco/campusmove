import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { buildOpenApiDocument } from '../../src/app.js';

describe('contrato OpenAPI', () => {
  const document = buildOpenApiDocument();

  it('coincide con docs/openapi.json (si falla: pnpm openapi)', async () => {
    const committed = await readFile(
      new URL('../../../../docs/openapi.json', import.meta.url),
      'utf8',
    );
    expect(JSON.parse(committed)).toEqual(JSON.parse(JSON.stringify(document)));
  });

  it('expone autenticación, importaciones y catálogos', () => {
    expect(Object.keys(document.paths ?? {}).sort()).toEqual([
      '/api/auth/get-session',
      '/api/auth/sign-in/email',
      '/api/auth/sign-out',
      '/api/auth/sign-up/email',
      '/api/catalogs',
      '/api/catalogs/{id}',
      '/api/companion',
      '/api/companion/free-slots',
      '/api/companion/open',
      '/api/companion/profile',
      '/api/context',
      '/api/conversations',
      '/api/conversations/{id}',
      '/api/conversations/{id}/changes/{changeId}',
      '/api/conversations/{id}/messages',
      '/api/imports',
      '/api/imports/{id}',
      '/api/imports/{id}/confirm',
      '/api/imports/{id}/draft',
      '/api/recommendations',
      '/api/recommendations/{id}/decision',
      '/api/schedule-runs/{id}',
      '/api/schedules/confirm',
      '/api/schedules/confirmed',
      '/api/schedules/generate',
      '/api/tasks',
      '/api/tasks/{id}',
      '/health',
    ]);
  });
});
