import { createTransfer } from '../../src/application/create-transfer';
import {
  getTransfer,
  listAccounts,
  listTransactions,
  lookupAccount,
  parseLimit,
  quoteTransfer,
} from '../../src/application/queries';
import { DomainError } from '../../src/domain/errors';
import { maskHolderName } from '../../src/domain/holder-mask';
import { InMemoryStore } from '../support/in-memory-store';

function setup() {
  const store = new InMemoryStore();
  store.addProduct({ uid: 'u1', productId: 'A', balanceMinor: 100_000, accountNumber: '1111' });
  store.addProduct({ uid: 'u1', productId: 'B', balanceMinor: 20_000, currency: undefined, accountNumber: '2222' });
  store.addProduct({ uid: 'u1', productId: 'D', balanceMinor: 5_000, currency: 'usd', accountNumber: '3333' });
  store.addProduct({ uid: 'u1', productId: 'T', productType: 'Card', accountNumber: '4444' });
  store.addProduct({ uid: 'u2', productId: 'X', accountNumber: '9999' });
  store.addProduct({ uid: 'u2', productId: 'C', productType: 'Card', accountNumber: '5555' });
  store.directory.set('9999', { uid: 'u2', productId: 'X', holderName: 'Walter Ordóñez' });
  store.addProduct({ uid: 'u2', productId: 'Y', accountNumber: '8888' });
  store.directory.set('8888', { uid: 'u2', productId: 'Y', holderName: 'Walter' });
  store.directory.set('5555', { uid: 'u2', productId: 'C', holderName: 'Tarjeta' });
  return store;
}

describe('maskHolderName (SPEC-003 R2)', () => {
  it.each([
    ['Walter Ordóñez', 'Walter O.'],
    ['Walter', 'Walter'],
    ['  Ana María  López García ', 'Ana G.'],
    ['', ''],
    ['   ', ''],
    ['Walter Émile', 'Walter É.'],
  ])('%p -> %p', (input, expected) => {
    expect(maskHolderName(input)).toBe(expected);
  });
});

describe('listAccounts (R1)', () => {
  it('lista solo cuentas del titular con moneda; sin moneda es quetzal', async () => {
    const accounts = await listAccounts(setup())('u1');
    expect(accounts.map((a) => a.productId).sort()).toEqual(['A', 'B', 'D']);
    expect(accounts.find((a) => a.productId === 'B')?.currency).toBe('quetzal');
    expect(accounts.find((a) => a.productId === 'D')).toEqual({
      productId: 'D', accountNumber: '3333', currency: 'usd', balanceMinor: 5_000,
    });
  });
});

describe('lookupAccount (R2)', () => {
  it('devuelve solo titular enmascarado y moneda', async () => {
    const result = await lookupAccount(setup())('9999');
    expect(result).toEqual({ holderName: 'Walter O.', currency: 'quetzal' });
    expect(JSON.stringify(result)).not.toMatch(/u2|balance|productId/);
  });
  it('titular de una sola palabra tal cual', async () => {
    expect((await lookupAccount(setup())('8888')).holderName).toBe('Walter');
  });
  it.each([
    ['no existe', '0000'],
    ['apunta a una tarjeta', '5555'],
  ])('ACCOUNT_NOT_FOUND cuando %s', async (_n, number) => {
    await expect(lookupAccount(setup())(number)).rejects.toThrow(new DomainError('ACCOUNT_NOT_FOUND'));
  });
  it('ACCOUNT_NOT_FOUND cuando el número no coincide o el producto no existe', async () => {
    const store = setup();
    store.directory.set('7777', { uid: 'u2', productId: 'X', holderName: 'x' });
    store.directory.set('6666', { uid: 'u2', productId: 'GONE', holderName: 'x' });
    await expect(lookupAccount(store)('7777')).rejects.toThrow(new DomainError('ACCOUNT_NOT_FOUND'));
    await expect(lookupAccount(store)('6666')).rejects.toThrow(new DomainError('ACCOUNT_NOT_FOUND'));
  });
});

describe('quoteTransfer (R3)', () => {
  const base = { uid: 'u1', sourceProductId: 'A', destinationProductId: 'D', amountMinor: 10_000 };

  it('cotiza con conversión sin escribir nada', async () => {
    const store = setup();
    const before = JSON.stringify([...store.products]);
    const quote = await quoteTransfer(store)(base);
    expect(quote).toEqual({
      amountMinor: 10_000, destinationAmountMinor: 1_250, rate: 8, sourceCurrency: 'quetzal', destinationCurrency: 'usd',
    });
    expect(JSON.stringify([...store.products])).toBe(before);
    expect(store.transfers.size).toBe(0);
  });
  it('a un tercero muestra el titular enmascarado', async () => {
    const quote = await quoteTransfer(setup())({
      uid: 'u1', sourceProductId: 'A', destinationAccountNumber: '9999', amountMinor: 5_000,
    });
    expect(quote.destinationHolderName).toBe('Walter O.');
    expect(quote.rate).toBe(1);
  });
  it('devuelve el mismo error que fallaría al ejecutar', async () => {
    const store = setup();
    const over = { ...base, destinationProductId: 'B', amountMinor: 150_000 };
    await expect(quoteTransfer(store)(over)).rejects.toThrow(new DomainError('INSUFFICIENT_FUNDS'));
    await expect(createTransfer(store)({ ...over, transferId: 'q-1' })).rejects.toThrow(new DomainError('INSUFFICIENT_FUNDS'));
  });
  it('exige monto y destino válidos', async () => {
    await expect(quoteTransfer(setup())({ ...base, amountMinor: 0 })).rejects.toThrow(new DomainError('INVALID_AMOUNT'));
    await expect(quoteTransfer(setup())({ ...base, sourceProductId: 'NOPE' })).rejects.toThrow(
      new DomainError('PRODUCT_NOT_FOUND'),
    );
  });
});

describe('getTransfer (R4)', () => {
  it('devuelve la transferencia del titular y TRANSFER_NOT_FOUND si no existe', async () => {
    const store = setup();
    await createTransfer(store)({ uid: 'u1', transferId: 'T1', sourceProductId: 'A', destinationProductId: 'B', amountMinor: 100 });
    expect((await getTransfer(store)('u1', 'T1')).amountMinor).toBe(100);
    await expect(getTransfer(store)('u1', 'NOPE')).rejects.toThrow(new DomainError('TRANSFER_NOT_FOUND'));
    await expect(getTransfer(store)('u2', 'T1')).rejects.toThrow(new DomainError('TRANSFER_NOT_FOUND'));
  });
});

describe('parseLimit y listTransactions (R5, R6)', () => {
  it.each([
    [undefined, 20],
    ['5', 5],
    ['100', 100],
    ['500', 100],
  ])('parseLimit(%p) = %p', (raw, expected) => {
    expect(parseLimit(raw)).toBe(expected);
  });
  it.each(['0', '-1', '1.5', 'abc', '', ['1'], 7])('parseLimit(%p) es INVALID_REQUEST', (raw) => {
    expect(() => parseLimit(raw)).toThrow(new DomainError('INVALID_REQUEST'));
  });

  it('lista del más reciente al más antiguo con límite, y trae transferId', async () => {
    const store = setup();
    for (let i = 1; i <= 3; i++) {
      await createTransfer(store, () => new Date(2026, 0, i))({
        uid: 'u1', transferId: `T${i}`, sourceProductId: 'A', destinationProductId: 'B', amountMinor: 100,
      });
    }
    const all = await listTransactions(store)('u1', 'A', 20);
    expect(all.map((t) => t.transferId)).toEqual(['T3', 'T2', 'T1']);
    expect(all[0].title).toBe('Transferencia enviada');
    expect(await listTransactions(store)('u1', 'A', 2)).toHaveLength(2);
  });
  it('un producto ajeno o inexistente es PRODUCT_NOT_FOUND', async () => {
    const store = setup();
    await expect(listTransactions(store)('u1', 'X', 20)).rejects.toThrow(new DomainError('PRODUCT_NOT_FOUND'));
  });
});
