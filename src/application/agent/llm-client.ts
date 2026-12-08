/** Puerto del LLM (ADR-010): el agente solo depende de esta interfaz. */

/** Definición de una tool que el LLM puede pedir. `inputSchema` es un JSON Schema. */
export interface LlmToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
}

export interface LlmToolCall {
  readonly id: string;
  readonly name: string;
  readonly arguments: Record<string, unknown>;
}

export type LlmMessage =
  | { readonly role: 'user'; readonly content: string }
  | { readonly role: 'assistant'; readonly content: string; readonly toolCalls?: readonly LlmToolCall[] }
  | { readonly role: 'tool'; readonly toolCallId: string; readonly name: string; readonly content: string };

export interface LlmResponse {
  readonly text: string;
  readonly toolCalls: readonly LlmToolCall[];
}

export interface LlmClient {
  complete(input: {
    system: string;
    messages: readonly LlmMessage[];
    tools: readonly LlmToolDefinition[];
  }): Promise<LlmResponse>;
}
