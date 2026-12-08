import request from 'supertest';
import { createApp } from '../../src/app';
import { PROPOSAL_TTL_MS, ProposalStore } from '../../src/application/agent/proposal-store';
import { TokenVerifier } from '../../src/application/ports';
import { DomainError } from '../../src/domain/errors';
import { callTool, FakeLlm, FakeLlmStep, say } from '../support/fake-llm';
import { InMemoryStore } from '../support/in-memory-store';

const verifier: TokenVerifier = {
  verify: async (token) => {
    if (token === 'token-u1') return 'u1';
    if (token === 'token-u2') return 'u2';
    throw new DomainError('UNAUTHENTICATED');
  },
};

function setup(script: FakeLlmStep[] = []) {
  let now = new Date('2026-12-05T10:00:00Z').getTime();
  const clock = () => new Date(now);
  const store = new InMemoryStore();
  store.addProduct({ uid: 'u1', productId: 'A', balanceMinor: 100_000, accountNumber: '1111' });
  store.addProduct({ uid: 'u1', productId: 'D', balanceMinor: 5_000, currency: 'usd', accountNumber: '3333' });
  store.addProduct({ uid: 'u2', productId: 'X', accountNumber: '9999', holderName: 'Walter Ordóñez' });
  store.directory.set('9999', { uid: 'u2', productId: 'X', holderName: 'Walter Ordóñez' });
  const llm = new FakeLlm(script);
  const proposals = new ProposalStore(clock);
  const app = createApp({ runner: store, reader: store, verifier, clock, llm, proposals });
  const as = (token: string) => (path: string) => request(app).post(path).set('Authorization', `Bearer ${token}`);
  return { store, llm, app, as, u1: as('token-u1'), advance: (ms: number) => { now += ms; } };
}

const chat = { messages: [{ role: 'user', content: 'transfiere Q 100 de A a D' }] };
const propose = (amountMinor = 10_000, destination: Record<string, string> = { destinationProductId: 'D' }) =>
  callTool('proponer_transferencia', { sourceProductId: 'A', amountMinor, ...destination });

describe('agente · acceso (R1)', () => {
  it('sin token: UNAUTHENTICATED', async () => {
    const { app } = setup();
    const res = await request(app).post('/agent/chat').send(chat);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ code: 'UNAUTHENTICATED' });
    expect((await request(app).post('/agent/confirm').send({})).status).toBe(401);
  });
});

describe('POST /agent/chat (R2, R6, R11)', () => {
  it('responde con el texto del asistente', async () => {
    const { u1 } = setup([say('Hola, ¿en qué te ayudo?')]);
    const res = await u1('/agent/chat').send({ messages: [{ role: 'user', content: 'hola' }] });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ reply: 'Hola, ¿en qué te ayudo?' });
  });

  it('una propuesta viene de la cotización, sin uid ni transferId, y no escribe', async () => {
    const { u1, store } = setup([propose(), say('Revisa la tarjeta y confirma')]);
    const res = await u1('/agent/chat').send(chat);
    expect(res.status).toBe(200);
    expect(res.body.proposal).toMatchObject({
      sourceProductId: 'A', destinationProductId: 'D', amountMinor: 10_000, destinationAmountMinor: 1_250, rate: 8,
      sourceCurrency: 'quetzal', destinationCurrency: 'usd', expiresAt: '2026-12-05T10:05:00.000Z',
    });
    expect(typeof res.body.proposal.proposalId).toBe('string');
    expect(JSON.stringify(res.body)).not.toMatch(/u1|transferId/);
    expect(store.transfers.size).toBe(0);
    expect(store.balance('u1', 'A')).toBe(100_000);
  });

  it('a un tercero muestra el titular enmascarado y no expone uid ni productId', async () => {
    const { u1 } = setup([propose(5_000, { destinationAccountNumber: '9999' }), say('ok')]);
    const res = await u1('/agent/chat').send(chat);
    expect(res.body.proposal).toMatchObject({ destinationAccountNumber: '9999', destinationHolderName: 'Walter O.' });
    expect(res.body.proposal).not.toHaveProperty('destinationProductId');
    expect(JSON.stringify(res.body)).not.toMatch(/u2|"X"/);
  });

  it('un error de la tool (saldo insuficiente) no genera propuesta', async () => {
    const { u1, llm } = setup([propose(150_000), say('No tienes saldo suficiente')]);
    const res = await u1('/agent/chat').send(chat);
    expect(res.body).toEqual({ reply: 'No tienes saldo suficiente' });
    expect(llm.calls[1].messages.at(-1)).toMatchObject({ content: '{"error":"INSUFFICIENT_FUNDS"}' });
  });

  it.each([
    ['lista vacía', { messages: [] }],
    ['último del asistente', { messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] }],
    ['21 mensajes', { messages: Array.from({ length: 21 }, () => ({ role: 'user', content: 'x' })) }],
    ['mensaje de 2001 caracteres', { messages: [{ role: 'user', content: 'x'.repeat(2001) }] }],
    ['sin messages', {}],
  ])('entrada inválida (%s): INVALID_REQUEST', async (_n, body) => {
    const { u1 } = setup([say('x')]);
    const res = await u1('/agent/chat').send(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ code: 'INVALID_REQUEST' });
  });

  it('acepta 20 mensajes de 2000 caracteres con acentos (límite de cuerpo del chat)', async () => {
    const { u1 } = setup([say('ok')]);
    const messages = Array.from({ length: 20 }, (_, i) => ({ role: i === 19 ? 'user' : i % 2 ? 'assistant' : 'user', content: 'é'.repeat(2000) }));
    const res = await u1('/agent/chat').send({ messages });
    expect(res.status).toBe(200);
  });

  it('un cuerpo que no es un objeto: INVALID_REQUEST', async () => {
    const { u1 } = setup();
    const res = await u1('/agent/chat').set('Content-Type', 'application/json').send('[1]');
    expect(res.status).toBe(400);
  });

  it('sin LLM configurado: AGENT_UNAVAILABLE 502', async () => {
    const store = new InMemoryStore();
    const app = createApp({ runner: store, reader: store, verifier });
    const res = await request(app).post('/agent/chat').set('Authorization', 'Bearer token-u1').send(chat);
    expect(res.status).toBe(502);
    expect(res.body).toEqual({ code: 'AGENT_UNAVAILABLE' });
  });

  it('el LLM falla: 502 sin detalles', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const { u1 } = setup([new Error('detalle del proveedor')]);
    const res = await u1('/agent/chat').send(chat);
    expect(res.status).toBe(502);
    expect(res.body).toEqual({ code: 'AGENT_UNAVAILABLE' });
  });

  it('un error no controlado en una tool: INTERNAL 500', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const { u1, store } = setup([callTool('listar_cuentas')]);
    store.listAccounts = async () => { throw new Error('secreto'); };
    const res = await u1('/agent/chat').send(chat);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ code: 'INTERNAL' });
  });
});

describe('POST /agent/confirm (R7, R8, R9)', () => {
  async function withProposal(amountMinor = 10_000) {
    const ctx = setup([propose(amountMinor), say('confirma')]);
    const res = await ctx.u1('/agent/chat').send(chat);
    return { ...ctx, proposalId: res.body.proposal.proposalId as string };
  }

  it('confirmar ejecuta la transferencia con los datos de la propuesta', async () => {
    const { u1, store, proposalId } = await withProposal();
    const res = await u1('/agent/confirm').send({ proposalId });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      type: 'own', status: 'approved', rate: 8, amountMinor: 10_000, destinationAmountMinor: 1_250,
      sourceCurrency: 'quetzal', destinationCurrency: 'usd',
    });
    expect(store.balance('u1', 'A')).toBe(90_000);
    expect(store.balance('u1', 'D')).toBe(6_250);
  });

  it('confirmar dos veces devuelve el resultado original con 200 y no duplica', async () => {
    const { u1, store, proposalId } = await withProposal();
    const first = await u1('/agent/confirm').send({ proposalId });
    const second = await u1('/agent/confirm').send({ proposalId });
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    expect(store.balance('u1', 'A')).toBe(90_000);
    expect(store.transfers.size).toBe(1);
  });

  it('a un tercero acredita su cuenta', async () => {
    const ctx = setup([propose(5_000, { destinationAccountNumber: '9999' }), say('ok')]);
    const { body } = await ctx.u1('/agent/chat').send(chat);
    const res = await ctx.u1('/agent/confirm').send({ proposalId: body.proposal.proposalId });
    expect(res.body.type).toBe('third_party');
    expect(ctx.store.balance('u2', 'X')).toBe(5_000);
  });

  it('un proposalId desconocido o de otro usuario: PROPOSAL_NOT_FOUND y no escribe', async () => {
    const { as, store, proposalId } = await withProposal();
    const unknown = await as('token-u1')('/agent/confirm').send({ proposalId: 'nope' });
    const foreign = await as('token-u2')('/agent/confirm').send({ proposalId });
    for (const res of [unknown, foreign]) {
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ code: 'PROPOSAL_NOT_FOUND' });
    }
    expect(store.transfers.size).toBe(0);
  });

  it('una propuesta vencida: PROPOSAL_EXPIRED y no escribe', async () => {
    const { u1, store, proposalId, advance } = await withProposal();
    advance(PROPOSAL_TTL_MS);
    const res = await u1('/agent/confirm').send({ proposalId });
    expect(res.status).toBe(422);
    expect(res.body).toEqual({ code: 'PROPOSAL_EXPIRED' });
    expect(store.transfers.size).toBe(0);
  });

  it('si el saldo cambió entre proponer y confirmar: INSUFFICIENT_FUNDS sin escribir (R9)', async () => {
    const { u1, store, proposalId } = await withProposal(80_000);
    store.addProduct({ uid: 'u1', productId: 'A', balanceMinor: 50_000, accountNumber: '1111' });
    const res = await u1('/agent/confirm').send({ proposalId });
    expect(res.status).toBe(422);
    expect(res.body).toEqual({ code: 'INSUFFICIENT_FUNDS' });
    expect(store.transfers.size).toBe(0);
    expect(store.balance('u1', 'A')).toBe(50_000);
  });

  it.each([{}, { proposalId: '' }, { proposalId: 5 }])('proposalId inválido (%j): INVALID_REQUEST', async (body) => {
    const { u1 } = setup();
    const res = await u1('/agent/confirm').send(body);
    expect(res.status).toBe(400);
  });
});

describe('límite de solicitudes (R14)', () => {
  it('la solicitud 21 en un minuto es RATE_LIMITED 429', async () => {
    const { u1, advance } = setup();
    for (let i = 0; i < 20; i++) expect((await u1('/agent/confirm').send({ proposalId: 'x' })).status).toBe(404);
    const res = await u1('/agent/confirm').send({ proposalId: 'x' });
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ code: 'RATE_LIMITED' });
    advance(60_000);
    expect((await u1('/agent/confirm').send({ proposalId: 'x' })).status).toBe(404);
  });

  it('el límite es por usuario y cuenta chat y confirm juntos', async () => {
    const { as } = setup([]);
    const u1 = as('token-u1');
    for (let i = 0; i < 20; i++) await u1(i % 2 ? '/agent/chat' : '/agent/confirm').send({});
    expect((await u1('/agent/chat').send({})).status).toBe(429);
    expect((await as('token-u2')('/agent/confirm').send({ proposalId: 'x' })).status).toBe(404);
  });
});

describe('la llave del LLM no se expone (R15)', () => {
  it('ninguna respuesta de error contiene la llave', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    process.env.LLM_API_KEY = 'sk-ant-valor-secreto';
    const { u1 } = setup([new Error('401 sk-ant-valor-secreto')]);
    const res = await u1('/agent/chat').send(chat);
    expect(JSON.stringify(res.body)).not.toContain('sk-ant-valor-secreto');
    delete process.env.LLM_API_KEY;
  });
});
