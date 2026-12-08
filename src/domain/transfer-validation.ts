import { Currency, resolveCurrency } from './currency';
import { DomainError } from './errors';
import { Conversion, convert } from './fx';

/** Tipo de producto que puede transferir (las tarjetas no participan). */
export const ACCOUNT_PRODUCT_TYPE = 'Account';

/** Máximo por operación en centavos, en la moneda del origen: Q 10,000.00 o US$ 1,250.00. */
export const MAX_PER_OPERATION_MINOR: Readonly<Record<Currency, number>> = {
  quetzal: 1_000_000,
  usd: 125_000,
};

/** Producto leído de Firestore, con el saldo ya en centavos. */
export interface ProductRecord {
  readonly uid: string;
  readonly productId: string;
  readonly productType: string;
  readonly balanceMinor: number;
  /** Valor crudo del campo currency; se resuelve al validar. */
  readonly currency: unknown;
  readonly accountNumber: string;
  readonly holderName: string;
}

export interface ValidatedTransfer {
  readonly sourceCurrency: Currency;
  readonly conversion: Conversion;
}

/**
 * Valida una transferencia en el orden de ADR-005 (primer error gana):
 * tipo de producto, origen distinto de destino, monedas, límite, saldo y conversión.
 * Es pura: no toca Firestore, así que la comparten ejecutar y cotizar.
 */
export function validateTransfer(
  source: ProductRecord,
  destination: ProductRecord,
  amountMinor: number,
): ValidatedTransfer {
  if (source.productType !== ACCOUNT_PRODUCT_TYPE || destination.productType !== ACCOUNT_PRODUCT_TYPE) {
    throw new DomainError('INVALID_PRODUCT_TYPE');
  }
  if (source.uid === destination.uid && source.productId === destination.productId) {
    throw new DomainError('SAME_ACCOUNT');
  }
  const sourceCurrency = resolveCurrency(source.currency);
  const destinationCurrency = resolveCurrency(destination.currency);
  if (amountMinor > MAX_PER_OPERATION_MINOR[sourceCurrency]) throw new DomainError('AMOUNT_OVER_LIMIT');
  if (amountMinor > source.balanceMinor) throw new DomainError('INSUFFICIENT_FUNDS');
  const conversion = convert({ amountMinor, currency: sourceCurrency }, destinationCurrency);
  return { sourceCurrency, conversion };
}