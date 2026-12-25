/** Modelo simulado: cada paso del guion es una respuesta, con o sin llamadas a herramientas. */
import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { AIMessage, ToolMessage, type BaseMessage } from '@langchain/core/messages';
import type { ChatResult } from '@langchain/core/outputs';

export type Step = string | { tool: string; args?: Record<string, unknown> };
/** Un paso fijo o calculado a partir de lo que el modelo ha visto. */
export type Script = (Step | ((seen: BaseMessage[]) => Step))[];

export class ScriptedModel extends BaseChatModel {
  script: Script = [];
  /** Contexto recibido en cada llamada. */
  readonly calls: BaseMessage[][] = [];

  constructor() {
    super({});
  }

  _llmType(): string {
    return 'scripted';
  }

  override bindTools(): this {
    return this;
  }

  toolResults(): string[] {
    return (this.calls.at(-1) ?? []).filter((m) => ToolMessage.isInstance(m)).map((m) => m.text);
  }

  _generate(messages: BaseMessage[]): Promise<ChatResult> {
    this.calls.push(messages);
    const next = this.script.shift() ?? 'Listo.';
    const step = typeof next === 'function' ? next(messages) : next;
    const message =
      typeof step === 'string'
        ? new AIMessage(step)
        : new AIMessage({
            content: '',
            tool_calls: [{ name: step.tool, args: step.args ?? {}, id: `c${this.calls.length}` }],
          });
    return Promise.resolve({ generations: [{ message, text: message.text }] });
  }
}
