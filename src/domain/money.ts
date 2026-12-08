import { Currency } from './currency';
import { DomainError } from './errors';

/** Dinero como entero en la menor unidad (centavos) con su moneda (ADR-003). */
export interface Money {
  readonly amountMinor: number;
  readonly currency: Currency;
}

/** Valida que el monto sea un entero seguro y mayor que cero; si no, INVALID_AMOUNT. */
export function assertValidAmount(amountMinor: unknown): asserts amountMinor is number {
  if (typeof amountMinor !== 'number' || !Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new DomainError('INVALID_AMOUNT');
  }
}

/** Crea un Money validando el monto. */
export function createMoney(amountMinor: unknown, currency: Currency): Money {
  assertValidAmount(amountMinor);
  return { amountMinor, currency };
}