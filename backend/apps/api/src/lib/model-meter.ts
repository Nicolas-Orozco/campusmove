/**
 * Cuenta cada petición HTTP a Gemini, incluidos reintentos y fallos. Solo registra el origen, el
 * código HTTP y la duración: nunca la URL, las cabeceras ni los cuerpos.
 */
import type { ChatGoogleParams } from '@langchain/google';

export type ModelSource = 'extraction' | 'conversation' | 'proactive';
/** Forma que `ChatGoogle` espera para hacer sus peticiones. */
export type ModelClient = NonNullable<ChatGoogleParams['apiClient']>;

export interface ModelTotals {
  attempts: number;
  failed: number;
}

export interface ModelMeterOptions {
  log?: (line: string) => void;
  fetch?: (request: Request) => Promise<Response>;
}

export function createModelMeter({
  log = console.log,
  fetch: send = fetch,
}: ModelMeterOptions = {}) {
  const totals: Record<ModelSource, ModelTotals> = {
    extraction: { attempts: 0, failed: 0 },
    conversation: { attempts: 0, failed: 0 },
    proactive: { attempts: 0, failed: 0 },
  };

  function record(source: ModelSource, result: string, started: number): void {
    const total = totals[source];
    total.attempts += 1;
    if (result !== '200') total.failed += 1;
    log(
      `gemini source=${source} result=${result} ms=${String(Date.now() - started)} ` +
        `attempts=${String(total.attempts)} failed=${String(total.failed)}`,
    );
  }

  return {
    totals: () => structuredClone(totals),

    /** Cliente autenticado con la clave, igual que el de la librería, pero contando. */
    client(source: ModelSource, apiKey: string): ModelClient {
      // La librería no exporta su clase base; basta con la misma forma.
      // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
      return {
        hasApiKey: () => true,
        getProjectId: () => Promise.resolve('unknown-project-id'),
        async fetch(request: Request) {
          request.headers.set('X-Goog-Api-Key', apiKey);
          const started = Date.now();
          try {
            const response = await send(request);
            record(source, String(response.status), started);
            return response;
          } catch (error) {
            // `aborted` cubre el límite de tiempo y la cancelación.
            record(source, request.signal.aborted ? 'aborted' : 'network_error', started);
            throw error;
          }
        },
      };
    },
  };
}
