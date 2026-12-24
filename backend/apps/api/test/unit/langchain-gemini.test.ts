/**
 * Compatibilidad de LangChain.js con Gemini sin red ni API key real:
 * se sustituye `fetch` y se inspecciona la petición que habría salido.
 */
import { FakeToolCallingModel, createAgent, tool } from 'langchain';
import { HumanMessage } from '@langchain/core/messages';
import { ChatGoogle } from '@langchain/google';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

afterEach(() => vi.unstubAllGlobals());

function stubGemini(text: string): Request[] {
  const requests: Request[] = [];
  vi.stubGlobal('fetch', (input: Request | string, init?: RequestInit) => {
    requests.push(new Request(input, init));
    return Promise.resolve(
      Response.json({
        candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }],
      }),
    );
  });
  return requests;
}

describe('LangChain + Gemini', () => {
  it('envía texto e imagen y valida la salida estructurada con Zod', async () => {
    const requests = stubGemini('{"courses":["Cálculo"]}');
    const model = new ChatGoogle({ model: 'gemini-3.5-flash-lite', apiKey: 'test-key' });
    const structured = model.withStructuredOutput(z.object({ courses: z.array(z.string()) }), {
      method: 'jsonSchema',
    });

    const result = await structured.invoke([
      new HumanMessage({
        contentBlocks: [
          { type: 'text', text: 'Extrae los cursos' },
          { type: 'image', mimeType: 'image/png', data: 'aGVsbG8=' },
        ],
      }),
    ]);

    expect(result).toEqual({ courses: ['Cálculo'] });
    expect(requests).toHaveLength(1);
    const body: unknown = await requests[0]?.json();
    expect(body).toMatchObject({
      contents: [
        {
          parts: [
            { text: 'Extrae los cursos' },
            { inlineData: { mimeType: 'image/png', data: 'aGVsbG8=' } },
          ],
        },
      ],
      generationConfig: { responseMimeType: 'application/json' },
    });
  });

  it('ejecuta una herramienta de dominio dentro de un agente', async () => {
    const calls: string[] = [];
    const lookup = tool(
      ({ code }) => {
        calls.push(code);
        return 'disponible';
      },
      { name: 'lookup_section', description: 'Consulta', schema: z.object({ code: z.string() }) },
    );
    const model = new FakeToolCallingModel({
      toolCalls: [[{ name: 'lookup_section', args: { code: 'SI01' }, id: '1' }], []],
    });

    await createAgent({ model, tools: [lookup] }).invoke({
      messages: [new HumanMessage('¿Está disponible SI01?')],
    });

    expect(calls).toEqual(['SI01']);
  });
});
