import { Currency, resolveCurrency } from '../domain/currency';
import { DomainError } from '../domain/errors';
import { maskHolderName } from '../domain/holder-mask';
import { ACCOUNT_PRODUCT_TYPE, validateTransfer } from '../domain/transfer-validation';
import { CreateTransferInput, parseTransferInput, resolveParties } from './create-transfer';
import { TransactionRecord, TransferRecord, WalletReader } from './ports';

export const DEFAULT_TRANSACTIONS_LIMIT = 20;
export const MAX_TRANSACTIONS_LIMIT = 100;

export interface AccountView {
  productId: string;
  accountNumber: string;
  currency: Currency;
  balanceMinor: number;
}

export interface TransferQuote {
  amountMinor: number;
  destinationAmountMinor: number;
  rate: number;
  sourceCurrency: Currency;
  destinationCurrency: Currency;
  destinationHolderName?: string;
}

/** SPEC-003 R1: cuentas del titular (sin tarjetas), con moneda y saldo. */
export function listAccounts(reader: WalletReader) {
  return async (uid: string): Promise<AccountView[]> => {
    const products = await reader.listAccounts(uid);
    return products
      .filter((p) => p.productType === ACCOUNT_PRODUCT_TYPE)
      .map((p) => ({
        productId: p.productId,
        accountNumber: p.accountNumber,
        currency: resolveCurrency(p.currency),
        balanceMinor: p.balanceMinor,
      }));
  };
}

/** SPEC-003 R2: busca un tercero y devuelve solo titular enmascarado y moneda. */
export function lookupAccount(reader: WalletReader) {
  return async (accountNumber: string): Promise<{ holderName: string; currency: Currency }> => {
    const entry = await reader.getDirectoryEntry(accountNumber);
    const product = entry ? await reader.getProduct(entry.uid, entry.productId) : null;
    if (!entry || !product || product.productType !== ACCOUNT_PRODUCT_TYPE || product.accountNumber !== accountNumber) {
      throw new DomainError('ACCOUNT_NOT_FOUND');
    }
    return { holderName: maskHolderName(entry.holderName), currency: resolveCurrency(product.currency) };
  };
}

/** SPEC-003 R3: previsualiza una transferencia con las mismas validaciones que ejecutar, sin escribir. */
export function quoteTransfer(reader: WalletReader) {
  return async (raw: Omit<CreateTransferInput, 'transferId'>): Promise<TransferQuote> => {
    const input = parseTransferInput(raw, false);
    const { source, destination } = await resolveParties(reader, input);
    const { sourceCurrency, conversion } = validateTransfer(source, destination, input.amountMinor);
    const quote: TransferQuote = {
      amountMinor: input.amountMinor,
      destinationAmountMinor: conversion.destination.amountMinor,
      rate: conversion.rate,
      sourceCurrency,
      destinationCurrency: conversion.destination.currency,
    };
    // Solo se muestra el titular de terceros, enmascarado.
    if (destination.uid !== input.uid) quote.destinationHolderName = maskHolderName(destination.holderName);
    return quote;
  };
}

/** SPEC-003 R4: transferencia del titular por id. */
export function getTransfer(reader: WalletReader) {
  return async (uid: string, transferId: string): Promise<TransferRecord> => {
    const transfer = await reader.getTransfer(uid, transferId);
    if (!transfer) throw new DomainError('TRANSFER_NOT_FOUND');
    return transfer;
  };
}

/** Normaliza el límite: por defecto 20, máximo 100; no entero o menor que 1 es INVALID_REQUEST. */
export function parseLimit(raw: unknown): number {
  if (raw === undefined) return DEFAULT_TRANSACTIONS_LIMIT;
  const n = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(n) || n < 1) throw new DomainError('INVALID_REQUEST');
  return Math.min(n, MAX_TRANSACTIONS_LIMIT);
}

/** SPEC-003 R5: movimientos de una cuenta propia, del más reciente al más antiguo. */
export function listTransactions(reader: WalletReader) {
  return async (uid: string, productId: string, limit: number): Promise<TransactionRecord[]> => {
    const product = await reader.getProduct(uid, productId);
    if (!product) throw new DomainError('PRODUCT_NOT_FOUND');
    return reader.listTransactions(uid, productId, limit);
  };
}
