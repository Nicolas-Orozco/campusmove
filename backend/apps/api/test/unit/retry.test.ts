import { HumanMessage } from '@langchain/core/messages';
import { ChatGoogle } from '@langchain/google';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isTransient, withRetry } from '../../src/lib/retry.js';

const options = { attempts: 3, timeoutMs: 50, baseDelayMs: 1 };
const httpError = (statusCode: number) => Object.assign(new Error('http'), { statusCode });

/** Operación que no termina hasta que vence su límite. */
const hang = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => {
      reject(signal.reason as Error);
    });
  });

afterEach(() => vi.unstubAllGlobals());

describe('withRetry', () => {
  it('da a cada intento su propio límite de tiempo', async () => {
    const signals: AbortSignal[] = [];

    await expect(
      withRetry((signal) => {
        signals.push(signal);
        expect(signal.aborted).toBe(false);
        return hang(signal);
      }, options),
    ).rejects.toMatchObject({ name: 'TimeoutError' });

    expect(new Set(signals).size).toBe(3);
  });

  it('reintenta un error transitorio y devuelve el resultado', async () => {
    const operation = vi.fn().mockRejectedValueOnce(httpError(503)).mockResolvedValue('ok');

    await expect(withRetry(operation, options)).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('no reintenta un error permanente', async () => {
    const operation = vi.fn().mockRejectedValue(httpError(400));

    await expect(withRetry(operation, options)).rejects.toThrow('http');
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it.each([
    [429, true],
    [503, true],
    [401, false],
    [404, false],
  ])('clasifica el HTTP %i que lanza ChatGoogle', async (status, expected) => {
    const fetchStub = vi.fn(() => Promise.resolve(Response.json({ error: {} }, { status })));
    vi.stubGlobal('fetch', fetchStub);
    const model = new ChatGoogle({ model: 'gemini-3.5-flash-lite', apiKey: 'x', maxRetries: 0 });

    const error: unknown = await model.invoke([new HumanMessage('hola')]).catch((e: unknown) => e);

    expect(isTransient(error)).toBe(expected);
    // LangChain no debe añadir reintentos por su cuenta.
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });
});
