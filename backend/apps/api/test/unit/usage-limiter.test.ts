import { describe, expect, it } from 'vitest';
import { createUsageLimiter } from '../../src/lib/usage-limiter.js';

describe('límite de uso', () => {
  it('cuenta por usuario y se libera al pasar una hora', async () => {
    let now = 0;
    const limit = createUsageLimiter(
      2,
      {
        busy: { code: 'busy', message: '' },
        quota: { code: 'too_many_imports', message: '' },
      },
      () => now,
    );
    const task = () => Promise.resolve('ok');

    await limit('ana', task);
    await expect(limit('ana', () => Promise.reject(new Error('falló')))).rejects.toThrow('falló');
    await expect(limit('ana', task)).rejects.toMatchObject({ code: 'too_many_imports' });
    await expect(limit('beto', task)).resolves.toBe('ok');

    now = 3_600_001;
    await expect(limit('ana', task)).resolves.toBe('ok');
  });
});
