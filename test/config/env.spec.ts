import { readEnv } from '../../src/config/env';
import { DEFAULT_LLM_MODEL } from '../../src/infrastructure/llm/claude-client';

describe('readEnv', () => {
  it('usa los valores por defecto', () => {
    expect(readEnv({})).toEqual({ port: 3000, llmApiKey: undefined, llmModel: DEFAULT_LLM_MODEL });
  });
  it('lee PORT', () => {
    expect(readEnv({ PORT: '8080' }).port).toBe(8080);
  });
  it.each(['abc', '-1', '0', '1.5'])('PORT inválido (%s) vuelve a 3000', (port) => {
    expect(readEnv({ PORT: port }).port).toBe(3000);
  });
  it('lee la llave y el modelo del LLM sin espacios', () => {
    expect(readEnv({ LLM_API_KEY: ' sk-ant-x ', LLM_MODEL: ' claude-haiku-4-5 ' })).toMatchObject({
      llmApiKey: 'sk-ant-x', llmModel: 'claude-haiku-4-5',
    });
  });
  it.each(['', '   '])('una llave vacía (%p) deja el agente desactivado y un modelo vacío usa el defecto', (v) => {
    expect(readEnv({ LLM_API_KEY: v, LLM_MODEL: v })).toMatchObject({ llmApiKey: undefined, llmModel: DEFAULT_LLM_MODEL });
  });
});
