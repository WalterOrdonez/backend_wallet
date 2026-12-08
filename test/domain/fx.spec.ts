import { DomainError } from '../../src/domain/errors';
import { convert, FX_RATE_QUETZAL_PER_USD } from '../../src/domain/fx';

describe('convert (INV-4, ADR-004)', () => {
  it('la tasa fija es 8', () => {
    expect(FX_RATE_QUETZAL_PER_USD).toBe(8);
  });
  it('misma moneda: sin cambio y tasa 1', () => {
    expect(convert({ amountMinor: 1234, currency: 'quetzal' }, 'quetzal')).toEqual({
      destination: { amountMinor: 1234, currency: 'quetzal' },
      rate: 1,
    });
  });
  it('usd a quetzal multiplica por 8', () => {
    expect(convert({ amountMinor: 1000, currency: 'usd' }, 'quetzal')).toEqual({
      destination: { amountMinor: 8000, currency: 'quetzal' },
      rate: 8,
    });
  });
  it.each([
    [10000, 1250],
    [1001, 125],
    [4, 1],
    [5, 1],
    [11, 1],
    [12, 2],
    [8, 1],
  ])('quetzal a usd: %p centavos -> %p centavos (half-up)', (src, dst) => {
    expect(convert({ amountMinor: src, currency: 'quetzal' }, 'usd').destination.amountMinor).toBe(dst);
  });
  it.each([1, 3])('quetzal a usd: %p centavos se redondea a 0 y se rechaza', (src) => {
    expect(() => convert({ amountMinor: src, currency: 'quetzal' }, 'usd')).toThrow(
      new DomainError('INVALID_AMOUNT'),
    );
  });
});