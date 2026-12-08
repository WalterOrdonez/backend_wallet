import { DomainError } from '../domain/errors';
import { assertValidAmount } from '../domain/money';
import { ProductRecord, validateTransfer } from '../domain/transfer-validation';
import { PartyReader, TransactionRunner, TransferRecord } from './ports';

export interface CreateTransferInput {
  readonly uid: string;
  readonly transferId: unknown;
  readonly sourceProductId: unknown;
  readonly destinationProductId?: unknown;
  readonly destinationAccountNumber?: unknown;
  readonly amountMinor: unknown;
}

export interface CreateTransferResult {
  readonly transfer: TransferRecord;
  /** false cuando es un reintento idempotente que devuelve el resultado original. */
  readonly created: boolean;
}

export const TITLE_DEBIT = 'Transferencia enviada';
export const TITLE_CREDIT = 'Transferencia recibida';

export const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
export const ACCOUNT_NUMBER_PATTERN = /^[A-Za-z0-9-]{1,64}$/;

/** Entrada ya validada en su forma (paso 1 y 2 de ADR-005). */
export interface ParsedTransferInput {
  readonly uid: string;
  readonly transferId: string;
  readonly sourceProductId: string;
  readonly destinationProductId?: string;
  readonly destinationAccountNumber?: string;
  readonly amountMinor: number;
}

/** Valida la forma de la solicitud y el monto, sin tocar Firestore. */
export function parseTransferInput(input: Omit<CreateTransferInput, 'transferId'> & { transferId?: unknown }, requireTransferId: boolean): ParsedTransferInput {
  const isId = (v: unknown): v is string => typeof v === 'string' && ID_PATTERN.test(v);
  const hasProduct = input.destinationProductId !== undefined;
  const hasAccount = input.destinationAccountNumber !== undefined;
  const transferIdOk = requireTransferId ? isId(input.transferId) : true;
  if (!transferIdOk || !isId(input.sourceProductId) || hasProduct === hasAccount) {
    throw new DomainError('INVALID_REQUEST');
  }
  if (hasProduct && !isId(input.destinationProductId)) throw new DomainError('INVALID_REQUEST');
  if (
    hasAccount &&
    !(typeof input.destinationAccountNumber === 'string' && ACCOUNT_NUMBER_PATTERN.test(input.destinationAccountNumber))
  ) {
    throw new DomainError('INVALID_REQUEST');
  }
  assertValidAmount(input.amountMinor);
  return {
    uid: input.uid,
    transferId: (input.transferId as string | undefined) ?? '',
    sourceProductId: input.sourceProductId,
    destinationProductId: input.destinationProductId as string | undefined,
    destinationAccountNumber: input.destinationAccountNumber as string | undefined,
    amountMinor: input.amountMinor,
  };
}

/** Lee y valida origen y destino (propio o de tercero) dentro de la transacción. */
export async function resolveParties(
  tx: PartyReader,
  input: ParsedTransferInput,
): Promise<{ source: ProductRecord; destination: ProductRecord }> {
  const source = await tx.getProduct(input.uid, input.sourceProductId);
  if (!source) throw new DomainError('PRODUCT_NOT_FOUND');

  let destination: ProductRecord | null;
  if (input.destinationProductId !== undefined) {
    destination = await tx.getProduct(input.uid, input.destinationProductId);
  } else {
    // Tercero: el directorio apunta al producto y el número debe coincidir.
    const entry = await tx.getDirectoryEntry(input.destinationAccountNumber as string);
    destination = entry ? await tx.getProduct(entry.uid, entry.productId) : null;
    if (destination && destination.accountNumber !== input.destinationAccountNumber) destination = null;
  }
  if (!destination) throw new DomainError('ACCOUNT_NOT_FOUND');
  return { source, destination };
}

/** Un reintento es idempotente solo si origen, destino y monto coinciden con el original. */
function matchesExisting(existing: TransferRecord, input: ParsedTransferInput): boolean {
  const sameDestination =
    input.destinationProductId !== undefined
      ? existing.destinationUid === input.uid && existing.destinationProductId === input.destinationProductId
      : existing.destinationAccountNumber === input.destinationAccountNumber;
  return existing.sourceProductId === input.sourceProductId && existing.amountMinor === input.amountMinor && sameDestination;
}

/**
 * Crea una transferencia (misma moneda o con conversión) en una sola transacción atómica.
 * Idempotente por transferId (ADR-002). Lecturas primero, validaciones y luego cinco escrituras.
 */
export function createTransfer(runner: TransactionRunner, clock: () => Date = () => new Date()) {
  return async (rawInput: CreateTransferInput): Promise<CreateTransferResult> => {
    const input = parseTransferInput(rawInput, true);
    return runner.run(async (tx) => {
      // 1. Idempotencia: el documento de la transferencia es la llave.
      const existing = await tx.getTransfer(input.uid, input.transferId);
      if (existing) {
        if (!matchesExisting(existing, input)) throw new DomainError('IDEMPOTENCY_CONFLICT');
        return { transfer: existing, created: false };
      }

      // 2. Lecturas y validaciones (ADR-005).
      const { source, destination } = await resolveParties(tx, input);
      const { sourceCurrency, conversion } = validateTransfer(source, destination, input.amountMinor);

      // 3. Cinco escrituras: dos saldos, la transferencia y una transacción por lado.
      const date = clock();
      const transfer: TransferRecord = {
        transferId: input.transferId,
        type: destination.uid === input.uid ? 'own' : 'third_party',
        status: 'approved',
        reference: input.transferId.slice(0, 8),
        date,
        rate: conversion.rate,
        sourceProductId: source.productId,
        sourceAccountNumber: source.accountNumber,
        sourceCurrency,
        amountMinor: input.amountMinor,
        destinationUid: destination.uid,
        destinationProductId: destination.productId,
        destinationAccountNumber: destination.accountNumber,
        destinationCurrency: conversion.destination.currency,
        destinationAmountMinor: conversion.destination.amountMinor,
      };
      tx.setBalance(source.uid, source.productId, source.balanceMinor - input.amountMinor);
      tx.setBalance(destination.uid, destination.productId, destination.balanceMinor + conversion.destination.amountMinor);
      tx.createTransfer(input.uid, transfer);
      tx.createTransaction(source.uid, source.productId, {
        id: `${input.transferId}_debit`,
        transferId: input.transferId,
        type: 'debit',
        status: 'approved',
        currency: sourceCurrency,
        amountMinor: input.amountMinor,
        title: TITLE_DEBIT,
        date,
      });
      tx.createTransaction(destination.uid, destination.productId, {
        id: `${input.transferId}_credit`,
        transferId: input.transferId,
        type: 'credit',
        status: 'approved',
        currency: conversion.destination.currency,
        amountMinor: conversion.destination.amountMinor,
        title: TITLE_CREDIT,
        date,
      });
      return { transfer, created: true };
    });
  };
}