import { DomainError } from '../../domain/errors';
import { AgentTools } from './agent-tools';
import { LlmClient, LlmMessage } from './llm-client';
import { Proposal } from './proposal-store';
import { SYSTEM_PROMPT } from './system-prompt';

export const MAX_MESSAGES = 20;
export const MAX_MESSAGE_LENGTH = 2000;
/** Rondas máximas de tools por mensaje (R10). */
export const MAX_TOOL_ROUNDS = 5;

export interface AgentReply {
  readonly reply: string;
  /** Última propuesta creada en este turno; sus datos salen de la cotización, no del texto (R6). */
  readonly proposal?: Proposal;
}

/** Valida messages (R2): 1 a 20, rol user o assistant, texto no vacío de hasta 2000, el último del usuario. */
export function parseMessages(raw: unknown): LlmMessage[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_MESSAGES) throw new DomainError('INVALID_REQUEST');
  const messages = raw.map((m): LlmMessage => {
    const role = (m as { role?: unknown } | null)?.role;
    const content = (m as { content?: unknown } | null)?.content;
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') throw new DomainError('INVALID_REQUEST');
    if (content.trim() === '' || content.length > MAX_MESSAGE_LENGTH) throw new DomainError('INVALID_REQUEST');
    return { role, content };
  });
  if (messages[messages.length - 1].role !== 'user') throw new DomainError('INVALID_REQUEST');
  return messages;
}

/**
 * Bucle del agente: el LLM responde o pide tools; las tools se ejecutan con el uid del token.
 * Un error de una tool de dominio se devuelve al LLM como dato; un fallo del LLM es AGENT_UNAVAILABLE.
 */
export function createAgentService(llm: LlmClient, tools: AgentTools) {
  return async (uid: string, rawMessages: unknown): Promise<AgentReply> => {
    const messages = parseMessages(rawMessages);
    let proposal: Proposal | undefined;

    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      let response;
      try {
        response = await llm.complete({ system: SYSTEM_PROMPT, messages, tools: tools.definitions });
      } catch (err) {
        // Solo el nombre del error: el mensaje del proveedor podría incluir datos sensibles.
        console.error('Fallo del LLM', err instanceof Error ? err.name : 'desconocido');
        throw new DomainError('AGENT_UNAVAILABLE');
      }

      if (response.toolCalls.length === 0) {
        if (response.text.trim() === '') throw new DomainError('AGENT_UNAVAILABLE');
        return { reply: response.text, ...(proposal && { proposal }) };
      }
      if (round === MAX_TOOL_ROUNDS) throw new DomainError('AGENT_UNAVAILABLE');

      messages.push({ role: 'assistant', content: response.text, toolCalls: response.toolCalls });
      for (const call of response.toolCalls) {
        let content: string;
        try {
          const outcome = await tools.execute(uid, call.name, call.arguments);
          if (outcome.proposal) proposal = outcome.proposal;
          content = JSON.stringify(outcome.result);
        } catch (err) {
          if (!(err instanceof DomainError)) throw err;
          content = JSON.stringify({ error: err.code });
        }
        messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content });
      }
    }
    throw new DomainError('AGENT_UNAVAILABLE');
  };
}
