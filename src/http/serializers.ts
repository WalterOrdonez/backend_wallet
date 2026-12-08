import { TransactionRecord, TransferRecord } from '../application/ports';

/** TransferResult del contrato. No expone el uid del destinatario. */
export function toTransferResult(t: TransferRecord) {
  return {
    transferId: t.transferId,
    type: t.type,
    status: t.status,
    reference: t.reference,
    date: t.date.toISOString(),
    rate: t.rate,
    sourceProductId: t.sourceProductId,
    sourceAccountNumber: t.sourceAccountNumber,
    sourceCurrency: t.sourceCurrency,
    amountMinor: t.amountMinor,
    destinationAccountNumber: t.destinationAccountNumber,
    destinationCurrency: t.destinationCurrency,
    destinationAmountMinor: t.destinationAmountMinor,
  };
}

/** Transaction del contrato. */
export function toTransactionResult(t: TransactionRecord) {
  return {
    id: t.id,
    date: t.date.toISOString(),
    title: t.title,
    amountMinor: t.amountMinor,
    currency: t.currency,
    type: t.type,
    status: t.status,
    ...(t.transferId && { transferId: t.transferId }),
  };
}
