import { DomainError } from './errors';

/** Monedas aceptadas (INV-3). Se escriben igual que el campo currency del frontend. */
export type Currency = 'quetzal' | 'usd';

export const SUPPORTED_CURRENCIES: readonly Currency[] = ['quetzal', 'usd'];

/**
 * Resuelve la moneda de un producto.
 * Sin valor se asume quetzal (igual que el frontend); cualquier otro valor
 * distinto de quetzal/usd se rechaza con UNSUPPORTED_CURRENCY.
 */
export function resolveCurrency(raw: unknown): Currency {
  if (raw === undefined || raw === null) return 'quetzal';
  if (raw === 'quetzal' || raw === 'usd') return raw;
  throw new DomainError('UNSUPPORTED_CURRENCY');
}