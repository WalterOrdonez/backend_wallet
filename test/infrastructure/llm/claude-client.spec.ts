import { LlmMessage } from '../../../src/application/agent/llm-client';
import { ClaudeClient, DEFAULT_LLM_MODEL, MessagesApi, toAnthropicMessages } from '../../../src/infrastructure/llm/claude-client';

const tools = [{ name: 'listar_cuentas', description: 'Lista cuentas', inputSchema: { type: 'object', properties: {} } }];

function setup(content: Awaited<ReturnType<MessagesApi['create']>>['content']) {
  const create = jest.fn(async () => ({ content }));
  const client = new ClaudeClient({ apiKey: 'sk-ant-secreto', model: 'modelo-x', maxTokens: 500, messagesApi: { create } });
  return { create, client };
}

describe('toAnthropicMessages', () => {
  it('convierte usuario, asistente con tools y resultados juntos en un solo mensaje', () => {
    const messages: LlmMessage[] = [
      { role: 'user', content: 'hola' },
      {
        role: 'assistant', content: '',
        toolCalls: [{ id: 't1', name: 'a', arguments: { x: 1 } }, { id: 't2', name: 'b', arguments: {} }],
      },
      { role: 'tool', toolCallId: 't1', name: 'a', content: '{"ok":1}' },
      { role: 'tool', toolCallId: 't2', name: 'b', content: '{"ok":2}' },
    ];
    expect(toAnthropicMessages(messages)).toEqual([
      { role: 'user', content: 'hola' },
      {
        role: 'assistant',
        content: [{ type: 'tool_use', id: 't1', name: 'a', input: { x: 1 } }, { type: 'tool_use', id: 't2', name: 'b', input: {} }],
      },
      {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 't1', content: '{"ok":1}' },
          { type: 'tool_result', tool_use_id: 't2', content: '{"ok":2}' },
        ],
      },
    ]);
  });

  it('el asistente con texto y tools conserva el texto; sin tools queda como texto', () => {
    const out = toAnthropicMessages([
      { role: 'assistant', content: 'voy a consultar', toolCalls: [{ id: 't1', name: 'a', arguments: {} }] },
      { role: 'assistant', content: 'listo' },
      { role: 'assistant', content: '  ' },
    ]);
    expect(out[0].content).toEqual([{ type: 'text', text: 'voy a consultar' }, { type: 'tool_use', id: 't1', name: 'a', input: {} }]);
    expect(out[1].content).toEqual([{ type: 'text', text: 'listo' }]);
    expect(out[2].content).toBe('  ');
  });

  it('un resultado de tool después de un mensaje de usuario de texto abre un mensaje nuevo', () => {
    const out = toAnthropicMessages([
      { role: 'user', content: 'x' },
      { role: 'tool', toolCallId: 't1', name: 'a', content: '1' },
    ]);
    expect(out).toHaveLength(2);
  });
});

describe('ClaudeClient (ADR-010)', () => {
  it('envía modelo, prompt, mensajes y tools con input_schema', async () => {
    const { create, client } = setup([{ type: 'text', text: 'hola' }]);
    await client.complete({ system: 'sistema', messages: [{ role: 'user', content: 'hola' }], tools });
    expect(create).toHaveBeenCalledWith({
      model: 'modelo-x', max_tokens: 500, system: 'sistema',
      messages: [{ role: 'user', content: 'hola' }],
      tools: [{ name: 'listar_cuentas', description: 'Lista cuentas', input_schema: { type: 'object', properties: {} } }],
    });
  });

  it('devuelve el texto de los bloques de texto', async () => {
    const { client } = setup([{ type: 'text', text: 'uno' }, { type: 'text', text: 'dos' }, { type: 'text' }]);
    expect(await client.complete({ system: 's', messages: [], tools })).toEqual({ text: 'uno\ndos\n', toolCalls: [] });
  });

  it('devuelve las llamadas a tools con sus argumentos', async () => {
    const { client } = setup([
      { type: 'text', text: 'consulto' },
      { type: 'tool_use', id: 'tu1', name: 'listar_cuentas', input: { a: 1 } },
      { type: 'tool_use', id: 'tu2', name: 'listar_cuentas' },
    ]);
    const res = await client.complete({ system: 's', messages: [], tools });
    expect(res.toolCalls).toEqual([
      { id: 'tu1', name: 'listar_cuentas', arguments: { a: 1 } },
      { id: 'tu2', name: 'listar_cuentas', arguments: {} },
    ]);
  });

  it('un error del proveedor se propaga (el agente lo convierte en AGENT_UNAVAILABLE)', async () => {
    const create = jest.fn(async () => { throw new Error('401'); });
    const client = new ClaudeClient({ apiKey: 'k', messagesApi: { create } });
    await expect(client.complete({ system: 's', messages: [], tools })).rejects.toThrow('401');
  });

  it('usa el modelo y los tokens por defecto y crea el cliente real sin llamar a la red', () => {
    const create = jest.fn(async () => ({ content: [] }));
    new ClaudeClient({ apiKey: 'k', messagesApi: { create } }).complete({ system: 's', messages: [], tools });
    expect(create.mock.calls[0]).toMatchObject([{ model: DEFAULT_LLM_MODEL, max_tokens: 1024 }]);
    expect(new ClaudeClient({ apiKey: 'sk-ant-falsa' })).toBeInstanceOf(ClaudeClient);
  });
});
