import { LlmClient, LlmMessage, LlmResponse, LlmToolCall, LlmToolDefinition } from '../../src/application/agent/llm-client';

interface RecordedCall {
  system: string;
  messages: LlmMessage[];
  tools: readonly LlmToolDefinition[];
}

export type FakeLlmStep = LlmResponse | Error;

/** LLM simulado con guion: devuelve las respuestas en orden y registra lo que recibe. */
export class FakeLlm implements LlmClient {
  calls: RecordedCall[] = [];

  constructor(private readonly script: FakeLlmStep[]) {}

  async complete(input: { system: string; messages: readonly LlmMessage[]; tools: readonly LlmToolDefinition[] }): Promise<LlmResponse> {
    // Copia: el servicio sigue agregando mensajes al mismo arreglo.
    this.calls.push({ system: input.system, messages: [...input.messages], tools: input.tools });
    const next = this.script.shift();
    if (!next) throw new Error('guion agotado');
    if (next instanceof Error) throw next;
    return next;
  }
}

export const say = (text: string): LlmResponse => ({ text, toolCalls: [] });

export const callTool = (name: string, args: Record<string, unknown> = {}, id = `call-${name}`): LlmResponse => ({
  text: '',
  toolCalls: [{ id, name, arguments: args } as LlmToolCall],
});
