import Anthropic from '@anthropic-ai/sdk';
import { LlmClient, LlmMessage, LlmResponse, LlmToolDefinition } from '../../application/agent/llm-client';

/** Modelo por defecto si no se define LLM_MODEL. */
export const DEFAULT_LLM_MODEL = 'claude-sonnet-4-6';

type TextBlock = { type: 'text'; text: string };
type ToolUseBlock = { type: 'tool_use'; id: string; name: string; input: unknown };
type ToolResultBlock = { type: 'tool_result'; tool_use_id: string; content: string };
type AnthropicMessage = { role: 'user' | 'assistant'; content: string | Array<TextBlock | ToolUseBlock | ToolResultBlock> };

/** Parte de la API de mensajes que usamos; permite simularla en las pruebas. */
export interface MessagesApi {
  create(params: {
    model: string;
    max_tokens: number;
    system: string;
    messages: AnthropicMessage[];
    tools: Array<{ name: string; description: string; input_schema: Record<string, unknown> }>;
  }): Promise<{ content: Array<{ type: string; text?: string; id?: string; name?: string; input?: unknown }> }>;
}

export interface ClaudeClientOptions {
  apiKey: string;
  model?: string;
  maxTokens?: number;
  /** Solo para pruebas. */
  messagesApi?: MessagesApi;
}

/**
 * Convierte los mensajes del agente al formato de Anthropic.
 * Los resultados de varias tools seguidas van juntos en un solo mensaje de usuario.
 */
export function toAnthropicMessages(messages: readonly LlmMessage[]): AnthropicMessage[] {
  const out: AnthropicMessage[] = [];
  for (const m of messages) {
    if (m.role === 'user') {
      out.push({ role: 'user', content: m.content });
    } else if (m.role === 'assistant') {
      const blocks: Array<TextBlock | ToolUseBlock> = [];
      // Anthropic rechaza bloques de texto vacíos.
      if (m.content.trim() !== '') blocks.push({ type: 'text', text: m.content });
      for (const call of m.toolCalls ?? []) blocks.push({ type: 'tool_use', id: call.id, name: call.name, input: call.arguments });
      out.push({ role: 'assistant', content: blocks.length > 0 ? blocks : m.content });
    } else {
      const result: ToolResultBlock = { type: 'tool_result', tool_use_id: m.toolCallId, content: m.content };
      const last = out[out.length - 1];
      if (last?.role === 'user' && Array.isArray(last.content) && last.content.every((b) => b.type === 'tool_result')) {
        last.content.push(result);
      } else {
        out.push({ role: 'user', content: [result] });
      }
    }
  }
  return out;
}

/** Adaptador del puerto LlmClient para Claude (ADR-010). La llave solo se usa aquí. */
export class ClaudeClient implements LlmClient {
  private readonly messagesApi: MessagesApi;
  private readonly model: string;
  private readonly maxTokens: number;

  constructor(options: ClaudeClientOptions) {
    this.model = options.model ?? DEFAULT_LLM_MODEL;
    this.maxTokens = options.maxTokens ?? 1024;
    // Un reintento y 25 s por llamada: la app espera como máximo 30 s por respuesta.
    this.messagesApi =
      options.messagesApi ??
      (new Anthropic({ apiKey: options.apiKey, timeout: 25_000, maxRetries: 1 }).messages as unknown as MessagesApi);
  }

  async complete(input: {
    system: string;
    messages: readonly LlmMessage[];
    tools: readonly LlmToolDefinition[];
  }): Promise<LlmResponse> {
    const response = await this.messagesApi.create({
      model: this.model,
      max_tokens: this.maxTokens,
      system: input.system,
      messages: toAnthropicMessages(input.messages),
      tools: input.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema })),
    });
    const text = response.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text ?? '')
      .join('\n');
    const toolCalls = response.content
      .filter((b) => b.type === 'tool_use')
      .map((b) => ({ id: b.id as string, name: b.name as string, arguments: (b.input ?? {}) as Record<string, unknown> }));
    return { text, toolCalls };
  }
}
