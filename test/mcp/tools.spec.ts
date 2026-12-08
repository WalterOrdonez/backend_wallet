import { z } from 'zod';
import { createMcpServer } from '../../src/mcp/server';
import { buildTools, ToolDefinition, WalletApiClient } from '../../src/mcp/tools';

type Call = { url: string; method: string; headers: Record<string, string>; body?: string };

function setup(status = 200, responseText = '{"ok":true}') {
  const calls: Call[] = [];
  const fetchImpl = jest.fn(async (url: string, init: Omit<Call, 'url'>) => {
    calls.push({ url, ...init });
    return { status, text: async () => responseText };
  });
  const tools = buildTools(new WalletApiClient('http://api', 'tok', fetchImpl));
  const tool = (name: string) => tools.find((t) => t.name === name) as ToolDefinition;
  return { calls, tools, tool, fetchImpl };
}

describe('tools MCP (SPEC-MCP)', () => {
  it('expone exactamente las seis tools', () => {
    expect(setup().tools.map((t) => t.name)).toEqual([
      'listar_cuentas', 'buscar_cuenta_tercero', 'cotizar_transferencia',
      'crear_transferencia', 'consultar_transferencia', 'consultar_movimientos',
    ]);
  });

  it('listar_cuentas llama GET /accounts con el token del titular', async () => {
    const { calls, tool } = setup();
    const res = await tool('listar_cuentas').handler({});
    expect(calls[0]).toMatchObject({ url: 'http://api/accounts', method: 'GET' });
    expect(calls[0].headers.Authorization).toBe('Bearer tok');
    expect(calls[0].body).toBeUndefined();
    expect(res).toEqual({ content: [{ type: 'text', text: '{"ok":true}' }] });
  });

  it('buscar_cuenta_tercero codifica el número', async () => {
    const { calls, tool } = setup();
    await tool('buscar_cuenta_tercero').handler({ accountNumber: '99/9' });
    expect(calls[0].url).toBe('http://api/directory/99%2F9');
  });

  it('crear_transferencia envía transferId y descarta cualquier tasa (R3, R5)', async () => {
    const { calls, tool } = setup();
    await tool('crear_transferencia').handler({
      transferId: 'T1', sourceProductId: 'A', destinationProductId: 'B', amountMinor: 100, rate: 99,
    });
    expect(JSON.parse(calls[0].body as string)).toEqual({
      transferId: 'T1', sourceProductId: 'A', destinationProductId: 'B', amountMinor: 100,
    });
    expect(calls[0]).toMatchObject({ url: 'http://api/transfers', method: 'POST' });
  });

  it('crear_transferencia exige transferId y ninguna tool acepta tasa', () => {
    const { tools, tool } = setup();
    const schema = z.object(tool('crear_transferencia').inputSchema);
    expect(schema.safeParse({ sourceProductId: 'A', amountMinor: 1 }).success).toBe(false);
    for (const t of tools) expect(Object.keys(t.inputSchema)).not.toContain('rate');
    expect(Object.keys(tool('crear_transferencia').inputSchema)).toContain('transferId');
  });

  it('cotizar_transferencia llama POST /transfers/quote sin transferId', async () => {
    const { calls, tool } = setup();
    await tool('cotizar_transferencia').handler({ sourceProductId: 'A', destinationAccountNumber: '9999', amountMinor: 5 });
    expect(calls[0].url).toBe('http://api/transfers/quote');
    expect(JSON.parse(calls[0].body as string)).not.toHaveProperty('transferId');
  });

  it('consultar_transferencia y consultar_movimientos', async () => {
    const { calls, tool } = setup();
    await tool('consultar_transferencia').handler({ transferId: 'T 1' });
    await tool('consultar_movimientos').handler({ productId: 'A' });
    await tool('consultar_movimientos').handler({ productId: 'A', limit: 5 });
    expect(calls.map((c) => c.url)).toEqual([
      'http://api/transfers/T%201', 'http://api/accounts/A/transactions', 'http://api/accounts/A/transactions?limit=5',
    ]);
  });

  it('un error del API llega solo como código (R8)', async () => {
    const { tool } = setup(422, '{"code":"INSUFFICIENT_FUNDS","message":"detalle interno de Firestore"}');
    const res = await tool('crear_transferencia').handler({ transferId: 'T1' });
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toBe('{"code":"INSUFFICIENT_FUNDS"}');
  });

  it.each(['no es json', '{"sin":"codigo"}', '{"code":5}'])('error con cuerpo %p se informa como INTERNAL', async (body) => {
    const res = await setup(500, body).tool('listar_cuentas').handler({});
    expect(res).toEqual({ content: [{ type: 'text', text: '{"code":"INTERNAL"}' }], isError: true });
  });

  it('una falla de red se informa como INTERNAL', async () => {
    const fetchImpl = jest.fn(async () => { throw new Error('ECONNREFUSED'); });
    const tools = buildTools(new WalletApiClient('http://api', 'tok', fetchImpl));
    const res = await tools[0].handler({});
    expect(res).toEqual({ content: [{ type: 'text', text: '{"code":"INTERNAL"}' }], isError: true });
  });

  it('createMcpServer registra todas las tools', () => {
    const { tools } = setup();
    const server = createMcpServer(tools);
    expect(server).toBeDefined();
  });
});
