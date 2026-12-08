import { DomainError } from '../../src/domain/errors';
import { MAX_PER_OPERATION_MINOR, ProductRecord, validateTransfer } from '../../src/domain/transfer-validation';

const product = (over: Partial<ProductRecord> = {}): ProductRecord => ({
  uid: 'u1',
  productId: 'A',
  productType: 'Account',
  balanceMinor: 100_000,
  currency: 'quetzal',
  accountNumber: '1',
  holderName: 'Walter Ordóñez',
  ...over,
});
const dest = (over: Partial<ProductRecord> = {}) => product({ productId: 'B', accountNumber: '2', ...over });

describe('validateTransfer (ADR-005)', () => {
  it('acepta misma moneda sin conversión', () => {
    const r = validateTransfer(product(), dest(), 10_000);
    expect(r.conversion.rate).toBe(1);
    expect(r.conversion.destination.amountMinor).toBe(10_000);
  });
  it('rechaza una tarjeta como origen o destino', () => {
    expect(() => validateTransfer(product({ productType: 'Card' }), dest(), 1)).toThrow(new DomainError('INVALID_PRODUCT_TYPE'));
    expect(() => validateTransfer(product(), dest({ productType: 'Card' }), 1)).toThrow(new DomainError('INVALID_PRODUCT_TYPE'));
  });
  it('rechaza origen igual a destino', () => {
    expect(() => validateTransfer(product(), product(), 1)).toThrow(new DomainError('SAME_ACCOUNT'));
  });
  it('mismo productId de otro usuario no es la misma cuenta', () => {
    expect(() => validateTransfer(product(), product({ uid: 'u2' }), 1)).not.toThrow();
  });
  it('rechaza moneda no soportada en origen o destino', () => {
    expect(() => validateTransfer(product({ currency: 'eur' }), dest(), 1)).toThrow(new DomainError('UNSUPPORTED_CURRENCY'));
    expect(() => validateTransfer(product(), dest({ currency: 'eur' }), 1)).toThrow(new DomainError('UNSUPPORTED_CURRENCY'));
  });
  it('trata un producto sin moneda como quetzal', () => {
    const r = validateTransfer(product({ currency: undefined }), dest({ currency: undefined }), 100);
    expect(r.sourceCurrency).toBe('quetzal');
  });

  describe('límite por operación', () => {
    it('acepta exactamente el máximo en quetzal y rechaza +1', () => {
      const rich = product({ balanceMinor: 5_000_000 });
      expect(() => validateTransfer(rich, dest(), MAX_PER_OPERATION_MINOR.quetzal)).not.toThrow();
      expect(() => validateTransfer(rich, dest(), MAX_PER_OPERATION_MINOR.quetzal + 1)).toThrow(new DomainError('AMOUNT_OVER_LIMIT'));
    });
    it('el máximo en dólares es 125000 centavos', () => {
      const rich = product({ currency: 'usd', balanceMinor: 5_000_000 });
      expect(() => validateTransfer(rich, dest({ currency: 'usd' }), 125_000)).not.toThrow();
      expect(() => validateTransfer(rich, dest({ currency: 'usd' }), 125_001)).toThrow(new DomainError('AMOUNT_OVER_LIMIT'));
    });
  });

  describe('saldo (INV-1)', () => {
    it('permite transferir todo el saldo', () => {
      const r = validateTransfer(product({ balanceMinor: 500 }), dest(), 500);
      expect(r.conversion.destination.amountMinor).toBe(500);
    });
    it('rechaza un centavo más que el saldo', () => {
      expect(() => validateTransfer(product({ balanceMinor: 500 }), dest(), 501)).toThrow(new DomainError('INSUFFICIENT_FUNDS'));
    });
    it('valida el saldo en la moneda del origen', () => {
      const usd = product({ currency: 'usd', balanceMinor: 5000 });
      expect(() => validateTransfer(usd, dest(), 6000)).toThrow(new DomainError('INSUFFICIENT_FUNDS'));
    });
  });

  it('convierte usd a quetzal con tasa 8', () => {
    const r = validateTransfer(product({ currency: 'usd', balanceMinor: 5000 }), dest(), 1000);
    expect(r.conversion).toEqual({ destination: { amountMinor: 8000, currency: 'quetzal' }, rate: 8 });
  });
  it('rechaza un monto que se convierte a 0', () => {
    expect(() => validateTransfer(product(), dest({ currency: 'usd' }), 3)).toThrow(new DomainError('INVALID_AMOUNT'));
  });
  it('respeta el orden: tipo antes que saldo', () => {
    expect(() => validateTransfer(product({ productType: 'Card', balanceMinor: 0 }), dest(), 10)).toThrow(
      new DomainError('INVALID_PRODUCT_TYPE'),
    );
  });
});