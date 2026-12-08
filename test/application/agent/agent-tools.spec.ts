import { buildAgentTools } from '../../../src/application/agent/agent-tools';
import { ProposalStore } from '../../../src/application/agent/proposal-store';
import { DomainError } from '../../../src/domain/errors';
import { InMemoryStore } from '../../support/in-memory-store';

function setup() {
  const store = new InMemoryStore();
  store.addProduct({ uid: 'u1', productId: 'A', balanceMinor: 100_000, accountNumber: '1111' });
  store.addProduct({ uid: 'u1', productId: 'D', balanceMinor: 5_000, currency: 'usd', accountNumber: '3333' });
  store.addProduct({ uid: 'u1', productId: 'T', productType: 'Card', accountNumber: '4444' });
  store.addProduct({ uid: 'u2', productId: 'X', balanceMinor: 7_000, accountNumber: '9999', holderName: 'Ana López' });
  store.addProduct({ uid: 'u2', productId: 'SECRET', balanceMinor: 1, accountNumber: '5555' });
  store.directory.set('9999', { uid: 'u2', productId: 'X', holderName: 'Ana López' });
  const proposals = new ProposalStore();
  return { store, proposals, tools: buildAgentTools(store, proposals) };
}

describe('buildAgentTools (SPEC-004 R4, R5, R13)', () => {
  it('expone exactamente cinco tools y ninguna crea transferencias', () => {
    const { tools } = setup();
    expect(tools.definitions.map((d) => d.name)).toEqual([
      'listar_cuentas', 'buscar_cuenta_tercero', 'consultar_movimientos', 'consultar_transferencia', 'proponer_transferencia',
    ]);
    expect(tools.definitions.map((d) => d.name)).not.toContain('crear_transferencia');
  });

  it('una tool inexistente (crear_transferencia) se rechaza y no escribe nada', async () => {
    const { tools, store } = setup();
    await expect(tools.execute('u1', 'crear_transferencia', { sourceProductId: 'A', amountMinor: 1 })).rejects.toThrow(
      new DomainError('INVALID_REQUEST'),
    );
    expect(store.transfers.size).toBe(0);
  });

  it('listar_cuentas usa el uid del token e ignora el uid que mande el LLM', async () => {
    const { tools } = setup();
    const { result } = await tools.execute('u1', 'listar_cuentas', { uid: 'u2' });
    expect((result as Array<{ productId: string }>).map((a) => a.productId).sort()).toEqual(['A', 'D']);
    expect(JSON.stringify(result)).not.toContain('u2');
  });

  it('buscar_cuenta_tercero devuelve solo titular enmascarado y moneda', async () => {
    const { tools } = setup();
    const { result } = await tools.execute('u1', 'buscar_cuenta_tercero', { accountNumber: '9999' });
    expect(result).toEqual({ holderName: 'Ana L.', currency: 'quetzal' });
    await expect(tools.execute('u1', 'buscar_cuenta_tercero', { accountNumber: '0000' })).rejects.toThrow(
      new DomainError('ACCOUNT_NOT_FOUND'),
    );
  });

  it('consultar_movimientos y consultar_transferencia son del titular', async () => {
    const { tools } = setup();
    const proposed = await tools.execute('u1', 'proponer_transferencia', { sourceProductId: 'A', destinationProductId: 'D', amountMinor: 100 });
    expect(proposed.proposal).toBeDefined();
    await expect(tools.execute('u1', 'consultar_transferencia', { transferId: 'nope' })).rejects.toThrow(
      new DomainError('TRANSFER_NOT_FOUND'),
    );
    expect((await tools.execute('u1', 'consultar_movimientos', { productId: 'A', limit: 5 })).result).toEqual([]);
    expect((await tools.execute('u1', 'consultar_movimientos', { productId: 'A' })).result).toEqual([]);
    await expect(tools.execute('u1', 'consultar_movimientos', { productId: 'X' })).rejects.toThrow(
      new DomainError('PRODUCT_NOT_FOUND'),
    );
  });

  it('el resultado de una transferencia existente no expone uid ni productId del tercero', async () => {
    const { tools, store } = setup();
    store.transfers.set('u1/T1', {
      transferId: 'T1', type: 'third_party', status: 'approved', reference: 'T1', date: new Date(), rate: 1,
      sourceProductId: 'A', sourceAccountNumber: '1111', sourceCurrency: 'quetzal', amountMinor: 100,
      destinationUid: 'u2', destinationProductId: 'SECRET', destinationAccountNumber: '5555',
      destinationCurrency: 'quetzal', destinationAmountMinor: 100,
    });
    const { result } = await tools.execute('u1', 'consultar_transferencia', { transferId: 'T1' });
    expect(JSON.stringify(result)).not.toMatch(/u2|SECRET|destinationUid|destinationProductId/);
  });

  describe('proponer_transferencia', () => {
    it('cotiza, crea la propuesta y no escribe en Firestore', async () => {
      const { tools, store, proposals } = setup();
      const { result, proposal } = await tools.execute('u1', 'proponer_transferencia', {
        sourceProductId: 'A', destinationProductId: 'D', amountMinor: 10_000,
      });
      expect(result).toMatchObject({
        proposalId: proposal?.proposalId, amountMinor: 10_000, destinationAmountMinor: 1_250, rate: 8,
        sourceCurrency: 'quetzal', destinationCurrency: 'usd',
      });
      expect(proposals.get('u1', proposal!.proposalId).transferId).toBeDefined();
      expect(store.transfers.size).toBe(0);
      expect(store.balance('u1', 'A')).toBe(100_000);
    });

    it('a un tercero guarda el número de cuenta y muestra el titular enmascarado', async () => {
      const { tools } = setup();
      const { result, proposal } = await tools.execute('u1', 'proponer_transferencia', {
        sourceProductId: 'A', destinationAccountNumber: '9999', amountMinor: 5_000,
      });
      expect(proposal).toMatchObject({ destinationAccountNumber: '9999', destinationProductId: undefined });
      expect(result).toMatchObject({ destinationHolderName: 'Ana L.' });
      expect(JSON.stringify(result)).not.toMatch(/u2|SECRET|"X"/);
    });

    it.each([
      [{ sourceProductId: 'A', destinationProductId: 'D', amountMinor: 999_999 }, 'INSUFFICIENT_FUNDS'],
      [{ sourceProductId: 'A', destinationProductId: 'D', amountMinor: 1_000_001 }, 'AMOUNT_OVER_LIMIT'],
      [{ sourceProductId: 'A', destinationProductId: 'A', amountMinor: 1 }, 'SAME_ACCOUNT'],
      [{ sourceProductId: 'T', destinationProductId: 'A', amountMinor: 1 }, 'INVALID_PRODUCT_TYPE'],
      [{ sourceProductId: 'A', destinationProductId: 'D', amountMinor: 1.5 }, 'INVALID_AMOUNT'],
      [{ sourceProductId: 'A', destinationProductId: 'D', amountMinor: '100' }, 'INVALID_AMOUNT'],
      [{ sourceProductId: 'A', amountMinor: 100 }, 'INVALID_REQUEST'],
    ])('rechaza %j con %s y no crea propuesta', async (args, code) => {
      const { tools } = setup();
      await expect(tools.execute('u1', 'proponer_transferencia', args)).rejects.toThrow(new DomainError(code as never));
    });

    it('ignora el uid y la tasa que mande el LLM', async () => {
      const { tools } = setup();
      const { proposal } = await tools.execute('u1', 'proponer_transferencia', {
        uid: 'u2', rate: 99, sourceProductId: 'D', destinationProductId: 'A', amountMinor: 1_000,
      });
      expect(proposal?.uid).toBe('u1');
      expect(proposal?.quote.rate).toBe(8);
    });
  });
});
