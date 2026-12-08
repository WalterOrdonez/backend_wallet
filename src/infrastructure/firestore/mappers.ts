import { Firestore } from 'firebase-admin/firestore';
import { Currency, resolveCurrency } from '../../domain/currency';
import { toFirestoreAmount, toMinor } from '../../domain/money-mapper';
import { ProductRecord } from '../../domain/transfer-validation';
import { DirectoryEntry, TransactionRecord, TransferRecord } from '../../application/ports';

/** Rutas de Firestore: la estructura del frontend manda (ADR-006). */
export const paths = {
  product: (db: Firestore, uid: string, productId: string) => db.doc(`users/${uid}/products/${productId}`),
  products: (db: Firestore, uid: string) => db.collection(`users/${uid}/products`),
  transactions: (db: Firestore, uid: string, productId: string) =>
    db.collection(`users/${uid}/products/${productId}/transactions`),
  transaction: (db: Firestore, uid: string, productId: string, id: string) =>
    db.doc(`users/${uid}/products/${productId}/transactions/${id}`),
  transfer: (db: Firestore, uid: string, transferId: string) => db.doc(`users/${uid}/transfers/${transferId}`),
  account: (db: Firestore, accountNumber: string) => db.doc(`accounts/${accountNumber}`),
};

type Doc = Record<string, unknown>;

/** Timestamp de Firestore (o Date) a Date. */
function toDate(value: unknown): Date {
  if (value instanceof Date) return value;
  const maybe = value as { toDate?: () => Date } | undefined;
  return maybe?.toDate ? maybe.toDate() : new Date(0);
}

export function productFromDoc(uid: string, productId: string, data: Doc): ProductRecord {
  return {
    uid,
    productId,
    productType: String(data.productType ?? ''),
    balanceMinor: toMinor(Number(data.balance ?? 0)),
    currency: data.currency,
    accountNumber: String(data.accountNumber ?? ''),
    holderName: String(data.holderName ?? ''),
  };
}

export function directoryFromDoc(data: Doc): DirectoryEntry {
  return { uid: String(data.uid ?? ''), productId: String(data.productId ?? ''), holderName: String(data.holderName ?? '') };
}

export function transferToDoc(t: TransferRecord): Doc {
  return {
    type: t.type,
    status: t.status,
    reference: t.reference,
    date: t.date,
    rate: t.rate,
    sourceProductId: t.sourceProductId,
    sourceAccountNumber: t.sourceAccountNumber,
    sourceCurrency: t.sourceCurrency,
    amount: toFirestoreAmount(t.amountMinor),
    destinationUid: t.destinationUid,
    destinationProductId: t.destinationProductId,
    destinationAccountNumber: t.destinationAccountNumber,
    destinationCurrency: t.destinationCurrency,
    destinationAmount: toFirestoreAmount(t.destinationAmountMinor),
  };
}

export function transferFromDoc(transferId: string, d: Doc): TransferRecord {
  return {
    transferId,
    type: d.type === 'third_party' ? 'third_party' : 'own',
    status: 'approved',
    reference: String(d.reference ?? ''),
    date: toDate(d.date),
    rate: Number(d.rate),
    sourceProductId: String(d.sourceProductId),
    sourceAccountNumber: String(d.sourceAccountNumber),
    sourceCurrency: resolveCurrency(d.sourceCurrency) as Currency,
    amountMinor: toMinor(Number(d.amount)),
    destinationUid: String(d.destinationUid),
    destinationProductId: String(d.destinationProductId),
    destinationAccountNumber: String(d.destinationAccountNumber),
    destinationCurrency: resolveCurrency(d.destinationCurrency) as Currency,
    destinationAmountMinor: toMinor(Number(d.destinationAmount)),
  };
}

export function transactionToDoc(t: TransactionRecord): Doc {
  return {
    transferId: t.transferId,
    type: t.type,
    status: t.status,
    currency: t.currency,
    amount: toFirestoreAmount(t.amountMinor),
    title: t.title,
    date: t.date,
  };
}

export function transactionFromDoc(id: string, d: Doc): TransactionRecord {
  return {
    id,
    transferId: d.transferId === undefined ? '' : String(d.transferId),
    type: d.type === 'credit' ? 'credit' : 'debit',
    status: 'approved',
    currency: resolveCurrency(d.currency) as Currency,
    amountMinor: toMinor(Number(d.amount)),
    title: String(d.title ?? ''),
    date: toDate(d.date),
  };
}
