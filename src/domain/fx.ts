import { Currency } from './currency';
import { DomainError } from './errors';
import { Money } from './money';

/** Tasa fija: quetzales por 1 dólar (INV-4). Única fuente de verdad en el backend. */
export const FX_RATE_QUETZAL_PER_USD = 8;

export interface Conversion {
  readonly destination: Money;
  /** 1 si no hay conversión; 8 si hay (ADR-004). */
  readonly rate: number;
}

/**
 * Convierte un monto a la moneda destino con la tasa fija.
 * - Misma moneda: sin cambio, tasa 1.
 * - usd -> quetzal: monto x 8.
 * - quetzal -> usd: monto / 8, mitad hacia arriba, con aritmética entera.
 * Si el resultado es 0 centavos se rechaza con INVALID_AMOUNT.
 */
export function convert(source: Money, destinationCurrency: Currency): Conversion {
  if (source.currency === destinationCurrency) {
    return { destination: { amountMinor: source.amountMinor, currency: destinationCurrency }, rate: 1 };
  }
  const amountMinor =
    source.currency === 'usd'
      ? source.amountMinor * FX_RATE_QUETZAL_PER_USD
      : Math.floor((source.amountMinor * 2 + FX_RATE_QUETZAL_PER_USD) / (2 * FX_RATE_QUETZAL_PER_USD));
  if (amountMinor <= 0) throw new DomainError('INVALID_AMOUNT');
  return { destination: { amountMinor, currency: destinationCurrency }, rate: FX_RATE_QUETZAL_PER_USD };
}