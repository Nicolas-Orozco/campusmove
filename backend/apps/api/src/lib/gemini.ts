/** Los tres usos de Gemini, con sus reintentos y su medición. */
import { ChatGoogle } from '@langchain/google';
import type { ModelClient } from './model-meter.js';

/**
 * El chat reintenta una vez dentro del cliente. La evaluación proactiva, ninguna: de eso se encarga
 * la cola.
 */
export function createChatModel(
  options: { apiKey: string; model: string; apiClient: ModelClient },
  source: 'conversation' | 'proactive',
) {
  return new ChatGoogle({ ...options, maxRetries: source === 'conversation' ? 1 : 0 });
}
