/** `ChatGoogle` real contra un Gemini simulado por HTTP: intentos, 429, 504 y límite de tiempo. */
import { describe, expect, it } from 'vitest';
import { createChatModel } from '../../src/lib/gemini.js';
import { createModelMeter } from '../../src/lib/model-meter.js';
import { isTransient } from '../../src/lib/retry.js';
import { createAgentRunner } from '../../src/modules/agent/runner.js';
import { createGeminiExtractor } from '../../src/modules/enrollment-import/extractor.js';

const KEY = 'clave-ficticia';
const PROMPT = 'texto privado del estudiante';

const reply = (text: string) =>
  Response.json({
    candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }],
  });
const failure = (status: number) =>
  Response.json({ error: { code: status, message: 'fallo simulado' } }, { status });

/** Responde en orden; el último se repite. */
function gemini(...responses: (() => Response | Promise<Response>)[]) {
  const lines: string[] = [];
  let next = 0;
  const meter = createModelMeter({
    log: (line) => lines.push(line),
    fetch: () => Promise.resolve((responses[next++] ?? responses.at(-1) ?? (() => reply('')))()),
  });
  return { meter, lines };
}

const run = (meter: ReturnType<typeof createModelMeter>, source: 'conversation' | 'proactive') => {
  const model = createChatModel(
    { apiKey: KEY, model: 'gemini-3.5-flash-lite', apiClient: meter.client(source, KEY) },
    source,
  );
  return createAgentRunner(model)({
    system: 'sistema',
    history: [],
    message: PROMPT,
    tools: [],
    signal: AbortSignal.timeout(20_000),
  });
};

const failed = async (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => error,
  );

const extractor = (meter: ReturnType<typeof createModelMeter>, timeoutMs = 5_000) =>
  createGeminiExtractor({
    apiKey: KEY,
    model: 'gemini-3.5-flash-lite',
    apiClient: meter.client('extraction', KEY),
    limits: { attempts: 2, timeoutMs, baseDelayMs: 1 },
  });

describe('medición de llamadas a Gemini', () => {
  it('cuenta los intentos fallidos sin registrar la clave ni el contenido', async () => {
    const { meter, lines } = gemini(
      () => failure(504),
      () => reply('Hola'),
    );
    await run(meter, 'conversation');

    expect(meter.totals().conversation).toEqual({ attempts: 2, failed: 1 });
    expect(meter.totals().proactive).toEqual({ attempts: 0, failed: 0 });
    expect(lines).toEqual([
      expect.stringContaining('source=conversation result=504'),
      expect.stringContaining('source=conversation result=200'),
    ]);
    expect(lines.join('\n')).not.toMatch(new RegExp(`${KEY}|${PROMPT}|https?:`));
  });

  // La librería no reintenta un 429 aunque admita un reintento; un 504 sí.
  it.each([
    [429, 1],
    [504, 2],
  ])('el chat ante un %i hace %i intento(s) y lo entrega como transitorio', async (status, n) => {
    const { meter } = gemini(() => failure(status));
    const error = await failed(run(meter, 'conversation'));

    expect(isTransient(error)).toBe(true);
    expect(meter.totals().conversation).toEqual({ attempts: n, failed: n });
  });

  it.each([429, 504])(
    'la proactividad hace un intento ante un %i; reintenta la cola',
    async (status) => {
      const { meter } = gemini(() => failure(status));
      const error = await failed(run(meter, 'proactive'));

      expect(isTransient(error)).toBe(true);
      expect(meter.totals().proactive).toEqual({ attempts: 1, failed: 1 });
    },
  );

  it.each([429, 504])('la extracción reintenta un %i y responde 503', async (status) => {
    const { meter } = gemini(() => failure(status));

    await expect(extractor(meter)({ text: PROMPT, images: [] })).rejects.toMatchObject({
      status: 503,
      code: 'extraction_unavailable',
    });
    expect(meter.totals().extraction).toEqual({ attempts: 2, failed: 2 });
  });

  it('la extracción se recupera si el reintento responde', async () => {
    const { meter } = gemini(
      () => failure(429),
      () => reply('{"courses":[]}'),
    );

    await expect(extractor(meter)({ text: PROMPT, images: [] })).resolves.toEqual({ courses: [] });
    expect(meter.totals().extraction).toEqual({ attempts: 2, failed: 1 });
  });

  it('corta una petición que no contesta y la cuenta', async () => {
    const lines: string[] = [];
    const meter = createModelMeter({
      log: (line) => lines.push(line),
      fetch: (request) =>
        new Promise((_resolve, reject) => {
          request.signal.addEventListener('abort', () => {
            reject(request.signal.reason as Error);
          });
        }),
    });

    await expect(extractor(meter, 50)({ text: PROMPT, images: [] })).rejects.toMatchObject({
      status: 504,
      code: 'extraction_timeout',
    });
    expect(meter.totals().extraction).toEqual({ attempts: 2, failed: 2 });
    expect(lines[0]).toContain('result=aborted');
  });
});
