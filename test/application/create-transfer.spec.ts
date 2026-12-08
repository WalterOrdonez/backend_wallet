import { createTransfer, CreateTransferInput } from '../../src/application/create-transfer';
import { DomainError } from '../../src/domain/errors';
import { InMemoryStore } from '../support/in-memory-store';

const NOW = new Date('2026-12-05T10:00:00Z');

function setup() {
  const store = new InMemoryStore();
  store.addProduct({ uid: 'u1', productId: 'A', balanceMinor: 100_000, accountNumber: '1111' });
  store.addProduct({ uid: 'u1', productId: 'B', balanceMinor: 20_000, accountNumber: '2222' });
  store.addProduct({ uid: 'u1', productId: 'D', balanceMinor: 5_000, currency: 'usd', accountNumber: '3333' });
  store.addProduct({ uid: 'u1', productId: 'T', balanceMinor: 0, productType: 'Card', accountNumber: '4444' });
  store.addProduct({ uid: 'u2', productId: 'X', balanceMinor: 0, accountNumber: '9999' });
  store.directory.set('9999', { uid: 'u2', productId: 'X', holderName: 'Walter Ordóñez' });
  const execute = createTransfer(store, () => NOW);
  const base = { uid: 'u1', transferId: 'transfer-0001', sourceProductId: 'A', destinationProductId: 'B', amountMinor: 10_000 };
  const run = (over: Partial<CreateTransferInput> = {}) => execute({ ...base, ...over });
  return { store, run };
}

const expectNothingWritten = (store: InMemoryStore) => {
  expect(store.transfers.size).toBe(0);
  expect(store.transactions.size).toBe(0);
};

describe('createTransfer · misma moneda (SPEC-001)', () => {
  it('transfiere entre mis cuentas y escribe los cinco documentos (R9, R12, R13)', async () => {
    const { store, run } = setup();
    const { transfer, created } = await run();
    expect(created).toBe(true);
    expect(store.balance('u1', 'A')).toBe(90_000);
    expect(store.balance('u1', 'B')).toBe(30_000);
    expect(transfer).toMatchObject({
      type: 'own', status: 'approved', rate: 1, reference: 'transfer', date: NOW,
      sourceProductId: 'A', sourceAccountNumber: '1111', sourceCurrency: 'quetzal', amountMinor: 10_000,
      destinationUid: 'u1', destinationProductId: 'B', destinationAccountNumber: '2222',
      destinationCurrency: 'quetzal', destinationAmountMinor: 10_000,
    });
    expect(store.transfers.size).toBe(1);
    expect(store.transactions.get('u1/A/transfer-0001_debit')).toMatchObject({
      type: 'debit', status: 'approved', title: 'Transferencia enviada', transferId: 'transfer-0001', amountMinor: 10_000,
    });
    expect(store.transactions.get('u1/B/transfer-0001_credit')).toMatchObject({
      type: 'credit', title: 'Transferencia recibida', transferId: 'transfer-0001',
    });
  });

  it('transfiere a un tercero por número de cuenta (R7)', async () => {
    const { store, run } = setup();
    const { transfer } = await run({ destinationProductId: undefined, destinationAccountNumber: '9999', amountMinor: 5_000 });
    expect(transfer.type).toBe('third_party');
    expect(transfer.destinationUid).toBe('u2');
    expect(store.balance('u1', 'A')).toBe(95_000);
    expect(store.balance('u2', 'X')).toBe(5_000);
    expect(store.transactions.has('u2/X/transfer-0001_credit')).toBe(true);
  });

  it.each([
    ['tarjeta como origen', { sourceProductId: 'T' }, 'INVALID_PRODUCT_TYPE'],
    ['tarjeta como destino', { destinationProductId: 'T' }, 'INVALID_PRODUCT_TYPE'],
    ['origen inexistente', { sourceProductId: 'NOPE' }, 'PRODUCT_NOT_FOUND'],
    ['destino propio inexistente', { destinationProductId: 'NOPE' }, 'ACCOUNT_NOT_FOUND'],
    ['tercero inexistente', { destinationProductId: undefined, destinationAccountNumber: '0000' }, 'ACCOUNT_NOT_FOUND'],
    ['mismo origen y destino', { destinationProductId: 'A' }, 'SAME_ACCOUNT'],
    ['mi propia cuenta por número', { destinationProductId: undefined, destinationAccountNumber: '1111' }, 'ACCOUNT_NOT_FOUND'],
    ['monto sobre el máximo', { amountMinor: 1_000_001 }, 'AMOUNT_OVER_LIMIT'],
    ['saldo insuficiente', { amountMinor: 150_000 }, 'INSUFFICIENT_FUNDS'],
    ['monto cero', { amountMinor: 0 }, 'INVALID_AMOUNT'],
    ['monto decimal', { amountMinor: 10.5 }, 'INVALID_AMOUNT'],
    ['id inválido', { transferId: 'a/b' }, 'INVALID_REQUEST'],
    ['sin id', { transferId: undefined }, 'INVALID_REQUEST'],
    ['origen inválido', { sourceProductId: 5 }, 'INVALID_REQUEST'],
    ['sin destino', { destinationProductId: undefined }, 'INVALID_REQUEST'],
    ['dos destinos', { destinationAccountNumber: '9999' }, 'INVALID_REQUEST'],
    ['destino propio inválido', { destinationProductId: 'a b' }, 'INVALID_REQUEST'],
    ['número de cuenta inválido', { destinationProductId: undefined, destinationAccountNumber: 'a/b' }, 'INVALID_REQUEST'],
  ] as const)('rechaza: %s', async (_name, over, code) => {
    const { store, run } = setup();
    await expect(run(over as Partial<CreateTransferInput>)).rejects.toThrow(new DomainError(code));
    expectNothingWritten(store);
    expect(store.balance('u1', 'A')).toBe(100_000);
  });

  it('el directorio apunta a un producto con otro número de cuenta (R7)', async () => {
    const { store, run } = setup();
    store.directory.set('7777', { uid: 'u2', productId: 'X', holderName: 'x' });
    await expect(run({ destinationProductId: undefined, destinationAccountNumber: '7777' })).rejects.toThrow(
      new DomainError('ACCOUNT_NOT_FOUND'),
    );
  });

  it('el directorio apunta a un producto que no existe (R7)', async () => {
    const { store, run } = setup();
    store.directory.set('8888', { uid: 'u2', productId: 'GONE', holderName: 'x' });
    await expect(run({ destinationProductId: undefined, destinationAccountNumber: '8888' })).rejects.toThrow(
      new DomainError('ACCOUNT_NOT_FOUND'),
    );
  });

  it('acepta transferir todo el saldo y el monto máximo exacto', async () => {
    const { store, run } = setup();
    await run({ amountMinor: 100_000 });
    expect(store.balance('u1', 'A')).toBe(0);
  });

  it('rechaza una moneda no soportada sin mover saldos (INV-3)', async () => {
    const { store, run } = setup();
    store.addProduct({ uid: 'u1', productId: 'E', currency: 'eur', accountNumber: '5555' });
    await expect(run({ destinationProductId: 'E' })).rejects.toThrow(new DomainError('UNSUPPORTED_CURRENCY'));
    expectNothingWritten(store);
  });

  it('un producto sin moneda se trata como quetzal', async () => {
    const { store, run } = setup();
    store.addProduct({ uid: 'u1', productId: 'N', currency: undefined, accountNumber: '6666' });
    const { transfer } = await run({ destinationProductId: 'N' });
    expect(transfer.destinationCurrency).toBe('quetzal');
  });

  it('un fallo a mitad de la escritura no deja estado parcial (INV-2)', async () => {
    const { store, run } = setup();
    store.failOnWrite = (kind, key) => kind === 'transaction' && key.endsWith('_credit');
    await expect(run()).rejects.toThrow('fallo simulado');
    expectNothingWritten(store);
    expect(store.balance('u1', 'A')).toBe(100_000);
    expect(store.balance('u1', 'B')).toBe(20_000);
  });

  it('dos transferencias simultáneas no dejan el saldo negativo (INV-1)', async () => {
    const { store, run } = setup();
    const results = await Promise.allSettled([
      run({ transferId: 'concurrent-1', amountMinor: 80_000 }),
      run({ transferId: 'concurrent-2', amountMinor: 80_000 }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toEqual(new DomainError('INSUFFICIENT_FUNDS'));
    expect(store.balance('u1', 'A')).toBe(20_000);
  });
});

describe('createTransfer · idempotencia (R10)', () => {
  it('el mismo id con los mismos datos devuelve el original sin escribir de nuevo', async () => {
    const { store, run } = setup();
    const first = await run();
    const second = await run();
    expect(second.created).toBe(false);
    expect(second.transfer).toEqual(first.transfer);
    expect(store.balance('u1', 'A')).toBe(90_000);
    expect(store.transfers.size).toBe(1);
    expect(store.transactions.size).toBe(2);
  });

  it('idempotente también hacia un tercero', async () => {
    const { store, run } = setup();
    const over = { destinationProductId: undefined, destinationAccountNumber: '9999' };
    await run(over);
    const again = await run(over);
    expect(again.created).toBe(false);
    expect(store.balance('u2', 'X')).toBe(10_000);
  });

  it.each([
    ['monto', { amountMinor: 20_000 }],
    ['origen', { sourceProductId: 'D' }],
    ['destino propio', { destinationProductId: 'D' }],
    ['destino tercero', { destinationProductId: undefined, destinationAccountNumber: '9999' }],
  ] as const)('el mismo id con otro %s da IDEMPOTENCY_CONFLICT', async (_n, over) => {
    const { store, run } = setup();
    await run();
    await expect(run(over as Partial<CreateTransferInput>)).rejects.toThrow(new DomainError('IDEMPOTENCY_CONFLICT'));
    expect(store.balance('u1', 'A')).toBe(90_000);
  });

  it('un tercero con el mismo id pero otro número de cuenta da conflicto', async () => {
    const { run } = setup();
    await run({ destinationProductId: undefined, destinationAccountNumber: '9999' });
    await expect(run({ destinationProductId: undefined, destinationAccountNumber: '1234' })).rejects.toThrow(
      new DomainError('IDEMPOTENCY_CONFLICT'),
    );
  });
});

describe('createTransfer · conversión (SPEC-002)', () => {
  it('usd a quetzal: tasa 8 y monedas por lado', async () => {
    const { store, run } = setup();
    const { transfer } = await run({ sourceProductId: 'D', destinationProductId: 'A', amountMinor: 1_000 });
    expect(store.balance('u1', 'D')).toBe(4_000);
    expect(store.balance('u1', 'A')).toBe(108_000);
    expect(transfer).toMatchObject({ rate: 8, sourceCurrency: 'usd', destinationCurrency: 'quetzal', destinationAmountMinor: 8_000 });
    expect(store.transactions.get('u1/D/transfer-0001_debit')).toMatchObject({ currency: 'usd', amountMinor: 1_000 });
    expect(store.transactions.get('u1/A/transfer-0001_credit')).toMatchObject({ currency: 'quetzal', amountMinor: 8_000 });
  });

  it('quetzal a usd con half-up', async () => {
    const { store, run } = setup();
    await run({ sourceProductId: 'A', destinationProductId: 'D', amountMinor: 1_001 });
    expect(store.balance('u1', 'D')).toBe(5_125);
    expect(store.balance('u1', 'A')).toBe(98_999);
  });

  it('conversión hacia un tercero', async () => {
    const { store, run } = setup();
    await run({ sourceProductId: 'D', destinationProductId: undefined, destinationAccountNumber: '9999', amountMinor: 1_000 });
    expect(store.balance('u2', 'X')).toBe(8_000);
  });

  it('valida saldo y límite en la moneda del origen', async () => {
    const { store, run } = setup();
    await expect(run({ sourceProductId: 'D', destinationProductId: 'A', amountMinor: 6_000 })).rejects.toThrow(
      new DomainError('INSUFFICIENT_FUNDS'),
    );
    store.addProduct({ uid: 'u1', productId: 'D', balanceMinor: 1_000_000, currency: 'usd', accountNumber: '3333' });
    await expect(run({ sourceProductId: 'D', destinationProductId: 'A', amountMinor: 125_001 })).rejects.toThrow(
      new DomainError('AMOUNT_OVER_LIMIT'),
    );
    await expect(run({ sourceProductId: 'D', destinationProductId: 'A', amountMinor: 125_000 })).resolves.toBeDefined();
  });

  it('un monto que se convierte a 0 se rechaza', async () => {
    const { store, run } = setup();
    await expect(run({ sourceProductId: 'A', destinationProductId: 'D', amountMinor: 3 })).rejects.toThrow(
      new DomainError('INVALID_AMOUNT'),
    );
    expectNothingWritten(store);
  });

  it('es atómica: un fallo en el saldo destino no cambia nada', async () => {
    const { store, run } = setup();
    store.failOnWrite = (kind, key) => kind === 'balance' && key === 'u1/A';
    await expect(run({ sourceProductId: 'D', destinationProductId: 'A', amountMinor: 1_000 })).rejects.toThrow();
    expect(store.balance('u1', 'D')).toBe(5_000);
    expectNothingWritten(store);
  });

  it('la tasa no se puede enviar en la solicitud', async () => {
    const { run } = setup();
    const { transfer } = await run({ sourceProductId: 'D', destinationProductId: 'A', amountMinor: 1_000, rate: 10 } as never);
    expect(transfer.rate).toBe(8);
    expect(transfer.destinationAmountMinor).toBe(8_000);
  });
});