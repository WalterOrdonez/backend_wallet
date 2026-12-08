import request from 'supertest';
import { createApp } from '../../src/app';
import { TokenVerifier } from '../../src/application/ports';
import { DomainError } from '../../src/domain/errors';
import { InMemoryStore } from '../support/in-memory-store';

const verifier: TokenVerifier = {
  verify: async (token) => {
    if (token === 'token-u1') return 'u1';
    if (token === 'boom') throw new Error('falla interna del verificador');
    throw new DomainError('UNAUTHENTICATED');
  },
};

function setup(clock = () => new Date('2026-12-05T10:00:00Z')) {
  const store = new InMemoryStore();
  store.addProduct({ uid: 'u1', productId: 'A', balanceMinor: 100_000, accountNumber: '1111' });
  store.addProduct({ uid: 'u1', productId: 'B', balanceMinor: 20_000, accountNumber: '2222' });
  store.addProduct({ uid: 'u1', productId: 'D', balanceMinor: 5_000, currency: 'usd', accountNumber: '3333' });
  store.addProduct({ uid: 'u2', productId: 'X', accountNumber: '9999' });
  store.directory.set('9999', { uid: 'u2', productId: 'X', holderName: 'Walter Ordóñez' });
  const app = createApp({ runner: store, reader: store, verifier, clock });
  const api = (method: 'get' | 'post', path: string) => request(app)[method](path).set('Authorization', 'Bearer token-u1');
  return { store, app, api };
}

const transferBody = { transferId: 'transfer-0001', sourceProductId: 'A', destinationProductId: 'B', amountMinor: 10_000 };

describe('app · base (T-00)', () => {
  it('health no exige token', async () => {
    const { app } = setup();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
  it('ruta inexistente: INVALID_REQUEST', async () => {
    const res = await setup().api('get', '/nope');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ code: 'INVALID_REQUEST' });
  });
  it('JSON mal formado: INVALID_REQUEST', async () => {
    const { app } = setup();
    const res = await request(app).post('/transfers').set('Authorization', 'Bearer token-u1')
      .set('Content-Type', 'application/json').send('{"a":');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ code: 'INVALID_REQUEST' });
  });
  it('cuerpo demasiado grande: INVALID_REQUEST', async () => {
    const { app } = setup();
    const res = await request(app).post('/transfers').set('Authorization', 'Bearer token-u1')
      .send({ big: 'x'.repeat(20_000) });
    expect(res.status).toBe(400);
  });
  it.each([undefined, 'Basic abc', 'Bearer', 'Bearer a b'])('sin token válido (%p): UNAUTHENTICATED 401', async (header) => {
    const { app } = setup();
    const req = request(app).get('/accounts');
    const res = await (header ? req.set('Authorization', header) : req);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ code: 'UNAUTHENTICATED' });
  });
  it('token rechazado por el verificador: 401', async () => {
    const res = await request(setup().app).get('/accounts').set('Authorization', 'Bearer otro');
    expect(res.status).toBe(401);
  });
  it('una falla inesperada del verificador también es 401', async () => {
    const res = await request(setup().app).get('/accounts').set('Authorization', 'Bearer boom');
    expect(res.status).toBe(401);
  });
  it('error no clasificado: INTERNAL sin detalles', async () => {
    const { store, api } = setup();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    store.listAccounts = async () => { throw new Error('secreto de Firestore'); };
    const res = await api('get', '/accounts');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ code: 'INTERNAL' });
    expect(JSON.stringify(res.body)).not.toContain('secreto');
  });
});

describe('POST /transfers (SPEC-001, SPEC-002)', () => {
  it('crea la transferencia: 201 y TransferResult sin uid del destinatario', async () => {
    const { store, api } = setup();
    const res = await api('post', '/transfers').send(transferBody);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      transferId: 'transfer-0001', type: 'own', status: 'approved', reference: 'transfer', rate: 1,
      amountMinor: 10_000, destinationAmountMinor: 10_000, date: '2026-12-05T10:00:00.000Z',
    });
    expect(JSON.stringify(res.body)).not.toContain('destinationUid');
    expect(store.balance('u1', 'A')).toBe(90_000);
  });
  it('el reintento idempotente devuelve 200 y no mueve saldos', async () => {
    const { store, api } = setup();
    await api('post', '/transfers').send(transferBody);
    const res = await api('post', '/transfers').send(transferBody);
    expect(res.status).toBe(200);
    expect(store.balance('u1', 'A')).toBe(90_000);
  });
  it('mismo id con otro monto: 409 IDEMPOTENCY_CONFLICT', async () => {
    const { api } = setup();
    await api('post', '/transfers').send(transferBody);
    const res = await api('post', '/transfers').send({ ...transferBody, amountMinor: 20_000 });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ code: 'IDEMPOTENCY_CONFLICT' });
  });
  it('conversión a tasa 8 ignorando la tasa del cuerpo', async () => {
    const { api } = setup();
    const res = await api('post', '/transfers').send({
      transferId: 'fx-0001', sourceProductId: 'D', destinationProductId: 'A', amountMinor: 1_000, rate: 99,
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ rate: 8, destinationAmountMinor: 8_000, sourceCurrency: 'usd', destinationCurrency: 'quetzal' });
  });
  it('a un tercero: tipo third_party', async () => {
    const { store, api } = setup();
    const res = await api('post', '/transfers').send({
      transferId: 'tp-0001', sourceProductId: 'A', destinationAccountNumber: '9999', amountMinor: 5_000,
    });
    expect(res.body.type).toBe('third_party');
    expect(store.balance('u2', 'X')).toBe(5_000);
  });
  it.each([
    [{ amountMinor: 150_000 }, 422, 'INSUFFICIENT_FUNDS'],
    [{ amountMinor: 0 }, 422, 'INVALID_AMOUNT'],
    [{ amountMinor: 1_000_001 }, 422, 'AMOUNT_OVER_LIMIT'],
    [{ destinationProductId: 'A' }, 422, 'SAME_ACCOUNT'],
    [{ sourceProductId: 'NOPE' }, 404, 'PRODUCT_NOT_FOUND'],
    [{ destinationProductId: undefined, destinationAccountNumber: '0000' }, 404, 'ACCOUNT_NOT_FOUND'],
    [{ transferId: undefined }, 400, 'INVALID_REQUEST'],
  ])('rechazo %j -> %i %s', async (over, status, code) => {
    const res = await setup().api('post', '/transfers').send({ ...transferBody, ...over });
    expect(res.status).toBe(status);
    expect(res.body).toEqual({ code });
  });
  it.each([[[1, 2]], ['texto']])('cuerpo que no es un objeto (%j): INVALID_REQUEST', async (body) => {
    const res = await setup().api('post', '/transfers').set('Content-Type', 'application/json').send(JSON.stringify(body));
    expect(res.status).toBe(400);
  });
  it('sin cuerpo: INVALID_REQUEST', async () => {
    const res = await setup().api('post', '/transfers');
    expect(res.status).toBe(400);
  });
});

describe('consultas (SPEC-003)', () => {
  it('GET /accounts', async () => {
    const res = await setup().api('get', '/accounts');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(3);
    expect(res.body[0]).toHaveProperty('balanceMinor');
  });
  it('GET /directory/:accountNumber: enmascarado y sin datos internos', async () => {
    const res = await setup().api('get', '/directory/9999');
    expect(res.body).toEqual({ holderName: 'Walter O.', currency: 'quetzal' });
    expect((await setup().api('get', '/directory/0000')).status).toBe(404);
  });
  it('POST /transfers/quote no escribe y no acepta tasa', async () => {
    const { store, api } = setup();
    const res = await api('post', '/transfers/quote').send({
      sourceProductId: 'A', destinationProductId: 'D', amountMinor: 10_000, rate: 1,
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ destinationAmountMinor: 1_250, rate: 8 });
    expect(store.transfers.size).toBe(0);
    const bad = await api('post', '/transfers/quote').send({ sourceProductId: 'A', destinationProductId: 'B', amountMinor: 999_999_999 });
    expect(bad.status).toBe(422);
  });
  it('GET /transfers/:id', async () => {
    const { api } = setup();
    await api('post', '/transfers').send(transferBody);
    expect((await api('get', '/transfers/transfer-0001')).body.transferId).toBe('transfer-0001');
    expect((await api('get', '/transfers/NOPE')).body).toEqual({ code: 'TRANSFER_NOT_FOUND' });
  });
  it('GET /accounts/:productId/transactions con límite', async () => {
    const { api } = setup();
    await api('post', '/transfers').send(transferBody);
    const res = await api('get', '/accounts/A/transactions?limit=5');
    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({ id: 'transfer-0001_debit', type: 'debit', transferId: 'transfer-0001' });
    expect((await api('get', '/accounts/A/transactions?limit=0')).status).toBe(400);
    expect((await api('get', '/accounts/X/transactions')).status).toBe(404);
  });
  it('un movimiento sin transferId no incluye el campo', async () => {
    const { store, api } = setup();
    store.transactions.set('u1/A/legacy', {
      id: 'legacy', transferId: '', type: 'credit', status: 'approved', currency: 'quetzal',
      amountMinor: 100, title: 'Depósito', date: new Date('2026-01-01'),
    });
    const res = await api('get', '/accounts/A/transactions');
    expect(res.body[0]).not.toHaveProperty('transferId');
  });
  it.each(['/directory/a%20b', '/transfers/a.b', '/accounts/a.b/transactions'])(
    'identificadores inseguros en la ruta (%s): INVALID_REQUEST',
    async (path) => {
      const res = await setup().api('get', path);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ code: 'INVALID_REQUEST' });
    },
  );
});
