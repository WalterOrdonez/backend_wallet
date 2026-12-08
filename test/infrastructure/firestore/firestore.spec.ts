import { Firestore } from 'firebase-admin/firestore';
import { createTransfer } from '../../../src/application/create-transfer';
import { getTransfer, listAccounts, listTransactions, lookupAccount } from '../../../src/application/queries';
import { DomainError } from '../../../src/domain/errors';
import { FirestoreTransactionRunner } from '../../../src/infrastructure/firestore/firestore-transaction-runner';
import { FirestoreWalletReader } from '../../../src/infrastructure/firestore/firestore-wallet-reader';
import {
  productFromDoc, transactionFromDoc, transactionToDoc, transferFromDoc, transferToDoc,
} from '../../../src/infrastructure/firestore/mappers';
import { FakeFirestore } from '../../support/fake-firestore';

const NOW = new Date('2026-12-05T10:00:00Z');

function setup() {
  const fake = new FakeFirestore();
  fake.seed('users/u1/products/A', { productType: 'Account', balance: 1000, currency: 'quetzal', accountNumber: '1111', holderName: 'Walter Ordóñez' });
  fake.seed('users/u1/products/B', { productType: 'Account', balance: 200, accountNumber: '2222', holderName: 'Walter Ordóñez' });
  fake.seed('users/u1/products/D', { productType: 'Account', balance: 50, currency: 'usd', accountNumber: '3333', holderName: 'Walter Ordóñez' });
  fake.seed('users/u1/products/T', { productType: 'Card', balance: 0, accountNumber: '4444', holderName: 'Walter Ordóñez' });
  fake.seed('users/u2/products/X', { productType: 'Account', balance: 0, currency: 'quetzal', accountNumber: '9999', holderName: 'Ana López' });
  fake.seed('accounts/9999', { uid: 'u2', productId: 'X', holderName: 'Ana López' });
  const db = fake as unknown as Firestore;
  return { fake, runner: new FirestoreTransactionRunner(db), reader: new FirestoreWalletReader(db) };
}

describe('mappers', () => {
  it('productFromDoc convierte el saldo a centavos y tolera campos faltantes', () => {
    expect(productFromDoc('u', 'p', { productType: 'Account', balance: 10.01, accountNumber: 123 })).toMatchObject({
      balanceMinor: 1001, accountNumber: '123', holderName: '', currency: undefined,
    });
    expect(productFromDoc('u', 'p', {})).toMatchObject({ productType: '', balanceMinor: 0, accountNumber: '' });
  });
  it('transferencia: ida y vuelta con decimales', () => {
    const t = transferFromDoc('T1', {
      type: 'third_party', reference: 'T1', date: { toDate: () => NOW }, rate: 8, sourceProductId: 'A', sourceAccountNumber: '1',
      sourceCurrency: 'usd', amount: 10.5, destinationUid: 'u2', destinationProductId: 'X', destinationAccountNumber: '9',
      destinationCurrency: 'quetzal', destinationAmount: 84,
    });
    expect(t).toMatchObject({ type: 'third_party', amountMinor: 1050, destinationAmountMinor: 8400, date: NOW });
    expect(transferToDoc(t)).toMatchObject({ amount: 10.5, destinationAmount: 84, date: NOW, type: 'third_party' });
  });
  it('transferencia: tipo desconocido es own, sin referencia ni fecha válidas', () => {
    const t = transferFromDoc('T1', {
      rate: 1, sourceProductId: 'A', sourceAccountNumber: '1', sourceCurrency: 'quetzal', amount: 1, destinationUid: 'u',
      destinationProductId: 'B', destinationAccountNumber: '2', destinationCurrency: 'quetzal', destinationAmount: 1, date: NOW,
    });
    expect(t).toMatchObject({ type: 'own', reference: '', date: NOW });
    expect(transferFromDoc('T2', { ...transferToDoc(t), date: undefined }).date.getTime()).toBe(0);
  });
  it('transacción: ida y vuelta, con y sin transferId', () => {
    const tx = transactionFromDoc('T1_credit', { transferId: 'T1', type: 'credit', currency: 'usd', amount: 1.25, title: 'x', date: NOW });
    expect(tx).toMatchObject({ type: 'credit', amountMinor: 125, transferId: 'T1' });
    expect(transactionToDoc(tx)).toMatchObject({ amount: 1.25, type: 'credit', transferId: 'T1' });
    expect(transactionFromDoc('z', { currency: 'quetzal', amount: 1, date: NOW })).toMatchObject({ transferId: '', type: 'debit', title: '' });
  });
});

describe('FirestoreTransactionRunner (ADR-001)', () => {
  it('ejecuta la transferencia con las cinco escrituras y los mismos campos que el frontend', async () => {
    const { fake, runner } = setup();
    await createTransfer(runner, () => NOW)({
      uid: 'u1', transferId: 'transfer-0001', sourceProductId: 'D', destinationProductId: 'A', amountMinor: 1_000,
    });
    expect(fake.data('users/u1/products/D')?.balance).toBe(40);
    expect(fake.data('users/u1/products/A')?.balance).toBe(1080);
    expect(fake.data('users/u1/transfers/transfer-0001')).toMatchObject({
      type: 'own', status: 'approved', rate: 8, amount: 10, destinationAmount: 80, sourceCurrency: 'usd',
      destinationCurrency: 'quetzal', date: NOW,
    });
    expect(fake.data('users/u1/products/D/transactions/transfer-0001_debit')).toMatchObject({
      type: 'debit', currency: 'usd', amount: 10, title: 'Transferencia enviada', transferId: 'transfer-0001',
    });
    expect(fake.data('users/u1/products/A/transactions/transfer-0001_credit')).toMatchObject({
      type: 'credit', currency: 'quetzal', amount: 80, title: 'Transferencia recibida',
    });
  });

  it('a un tercero escribe el crédito en el producto del tercero y es idempotente', async () => {
    const { fake, runner } = setup();
    const run = createTransfer(runner, () => NOW);
    const input = { uid: 'u1', transferId: 'tp-0001', sourceProductId: 'A', destinationAccountNumber: '9999', amountMinor: 5_000 };
    await run(input);
    const again = await run(input);
    expect(again.created).toBe(false);
    expect(fake.data('users/u2/products/X')?.balance).toBe(50);
    expect(fake.data('users/u2/products/X/transactions/tp-0001_credit')).toBeDefined();
  });

  it('un fallo no deja escrituras (INV-2)', async () => {
    const { fake, runner } = setup();
    fake.failOnCommit = true;
    await expect(
      createTransfer(runner, () => NOW)({
        uid: 'u1', transferId: 'transfer-0002', sourceProductId: 'A', destinationProductId: 'B', amountMinor: 100,
      }),
    ).rejects.toThrow('commit fallido');
    expect(fake.data('users/u1/products/A')?.balance).toBe(1000);
    expect(fake.data('users/u1/transfers/transfer-0002')).toBeUndefined();
  });

  it('una validación fallida no escribe nada', async () => {
    const { fake, runner } = setup();
    await expect(
      createTransfer(runner)({ uid: 'u1', transferId: 'transfer-0003', sourceProductId: 'A', destinationProductId: 'B', amountMinor: 999_999 }),
    ).rejects.toThrow(new DomainError('INSUFFICIENT_FUNDS'));
    expect(fake.data('users/u1/transfers/transfer-0003')).toBeUndefined();
  });

  it('un directorio incompleto no encuentra la cuenta', async () => {
    const { fake, runner } = setup();
    fake.seed('accounts/7777', {});
    await expect(
      createTransfer(runner)({ uid: 'u1', transferId: 'transfer-0004', sourceProductId: 'A', destinationAccountNumber: '7777', amountMinor: 100 }),
    ).rejects.toThrow(new DomainError('ACCOUNT_NOT_FOUND'));
  });
});

describe('FirestoreWalletReader (SPEC-003)', () => {
  it('lista solo cuentas, busca terceros y lee transferencias', async () => {
    const { runner, reader } = setup();
    const accounts = await listAccounts(reader)('u1');
    expect(accounts.map((a) => a.productId).sort()).toEqual(['A', 'B', 'D']);
    expect(accounts.find((a) => a.productId === 'B')?.currency).toBe('quetzal');
    expect(await lookupAccount(reader)('9999')).toEqual({ holderName: 'Ana L.', currency: 'quetzal' });
    await expect(lookupAccount(reader)('0000')).rejects.toThrow(new DomainError('ACCOUNT_NOT_FOUND'));

    await createTransfer(runner, () => NOW)({
      uid: 'u1', transferId: 'transfer-0001', sourceProductId: 'A', destinationProductId: 'B', amountMinor: 100,
    });
    expect((await getTransfer(reader)('u1', 'transfer-0001')).amountMinor).toBe(100);
    await expect(getTransfer(reader)('u1', 'nope')).rejects.toThrow(new DomainError('TRANSFER_NOT_FOUND'));
    await expect(listTransactions(reader)('u1', 'ZZZ', 5)).rejects.toThrow(new DomainError('PRODUCT_NOT_FOUND'));
  });

  it('movimientos del más reciente al más antiguo con límite', async () => {
    const { runner, reader } = setup();
    for (let i = 1; i <= 3; i++) {
      await createTransfer(runner, () => new Date(2026, 0, i))({
        uid: 'u1', transferId: `transfer-000${i}`, sourceProductId: 'A', destinationProductId: 'B', amountMinor: 100,
      });
    }
    const items = await listTransactions(reader)('u1', 'A', 2);
    expect(items.map((t) => t.transferId)).toEqual(['transfer-0003', 'transfer-0002']);
  });
});
