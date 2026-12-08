import { DEFAULT_LLM_MODEL } from '../infrastructure/llm/claude-client';

/** Configuración leída del entorno en un solo lugar. Sin secretos en el repositorio. */
export interface Env {
  port: number;
  /** LLM_API_KEY: sin ella el agente queda desactivado (AGENT_UNAVAILABLE). */
  llmApiKey?: string;
  /** LLM_MODEL: modelo de Claude a usar. */
  llmModel: string;
}

export function readEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const port = Number(source.PORT ?? 3000);
  const apiKey = source.LLM_API_KEY?.trim();
  return {
    port: Number.isInteger(port) && port > 0 ? port : 3000,
    llmApiKey: apiKey ? apiKey : undefined,
    llmModel: source.LLM_MODEL?.trim() || DEFAULT_LLM_MODEL,
  };
}
