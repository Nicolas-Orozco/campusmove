/** El único agente: LangChain `createAgent` con límites de llamadas. */
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { AIMessage, HumanMessage, ToolMessage } from '@langchain/core/messages';
import { createAgent, createMiddleware } from 'langchain';
import type { ClientTool } from '@langchain/core/tools';

export const MODEL_CALLS = 8;
export const TOOL_CALLS = 12;

export interface AgentInput {
  system: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  message: string;
  tools: ClientTool[];
  signal: AbortSignal;
  /** Tope propio, menor que `MODEL_CALLS`. */
  maxModelCalls?: number;
}

export interface AgentOutput {
  /** `null` si el agente agotó sus límites sin responder. */
  text: string | null;
  modelCalls: number;
  toolCalls: number;
}

export type AgentRunner = (input: AgentInput) => Promise<AgentOutput>;

export function createAgentRunner(model: BaseChatModel): AgentRunner {
  return async ({ system, history, message, tools, signal, maxModelCalls = MODEL_CALLS }) => {
    let modelCalls = 0;
    let toolCalls = 0;
    // Límites por turno. Al agotar las llamadas al modelo, una respuesta vacía cierra el agente.
    const limits = createMiddleware({
      name: 'turn-limits',
      wrapModelCall: (request, handler) => {
        if (modelCalls >= maxModelCalls) return new AIMessage('');
        modelCalls += 1;
        return handler(request);
      },
      wrapToolCall: (request, handler) => {
        if (toolCalls >= TOOL_CALLS) {
          return new ToolMessage({
            content: 'Límite de herramientas de este turno alcanzado.',
            tool_call_id: request.toolCall.id ?? '',
          });
        }
        toolCalls += 1;
        return handler(request);
      },
    });
    const agent = createAgent({ model, tools, systemPrompt: system, middleware: [limits] });
    const messages = [
      ...history.map(({ role, content }) =>
        role === 'user' ? new HumanMessage(content) : new AIMessage(content),
      ),
      new HumanMessage(message),
    ];
    const result = await agent.invoke({ messages }, { signal, recursionLimit: 50 });

    const last = result.messages.slice(messages.length).findLast((m) => AIMessage.isInstance(m));
    const text = last?.text.trim() ?? '';
    return { text: text === '' ? null : text, modelCalls, toolCalls };
  };
}
