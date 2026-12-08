import { resolveCurrency } from '../../src/domain/currency';
import { DomainError, HTTP_STATUS_BY_CODE } from '../../src/domain/errors';
import { createMoney } from '../../src/domain/money';
import { toFirestoreAmount, toMinor } from '../../src/domain/money-mapper';

describe('resolveCurrency (INV-3)', () => {
  it('asume quetzal cuando no hay moneda', () => {
    expect(resolveCurrency(undefined)).toBe('quetzal');
    expect(resolveCurrency(null)).toBe('quetzal');
  });
  it('acepta quetzal y usd', () => {
    expect(resolveCurrency('quetzal')).toBe('quetzal');
    expect(resolveCurrency('usd')).toBe('usd');
  });
  it.each(['eur', 'USD', 'GTQ', '', 5])('rechaza %p con UNSUPPORTED_CURRENCY', (v) => {
    expect(() => resolveCurrency(v)).toThrow(new DomainError('UNSUPPORTED_CURRENCY'));
  });
});

describe('createMoney (ADR-003)', () => {
  it('crea dinero con entero positivo', () => {
    expect(createMoney(1050, 'usd')).toEqual({ amountMinor: 1050, currency: 'usd' });
  });
  it.each([0, -5, 10.5, NaN, Infinity, '100', null, undefined, Number.MAX_SAFE_INTEGER + 1])(
    'rechaza %p con INVALID_AMOUNT',
    (v) => {
      expect(() => createMoney(v, 'quetzal')).toThrow(new DomainError('INVALID_AMOUNT'));
    },
  );
});

describe('money-mapper', () => {
  it.each([
    [10.01, 1001],
    [0.1 + 0.2, 30],
    [1250, 125000],
    [0, 0],
  ])('toMinor(%p) = %p', (value, minor) => {
    expect(toMinor(value)).toBe(minor);
  });
  it('toFirestoreAmount devuelve 2 decimales', () => {
    expect(toFirestoreAmount(1050)).toBe(10.5);
    expect(toFirestoreAmount(1)).toBe(0.01);
  });
});

describe('DomainError', () => {
  it('lleva el código y tiene un estado HTTP por cada código', () => {
    const e = new DomainError('INSUFFICIENT_FUNDS');
    expect(e.code).toBe('INSUFFICIENT_FUNDS');
    expect(HTTP_STATUS_BY_CODE.INSUFFICIENT_FUNDS).toBe(422);
    expect(HTTP_STATUS_BY_CODE.IDEMPOTENCY_CONFLICT).toBe(409);
  });
});