import { PROPOSAL_TTL_MS, ProposalStore } from '../../../src/application/agent/proposal-store';
import { DomainError } from '../../../src/domain/errors';

const quote = {
  amountMinor: 10_000, destinationAmountMinor: 1_250, rate: 8, sourceCurrency: 'quetzal', destinationCurrency: 'usd',
} as const;
const draft = { sourceProductId: 'A', destinationProductId: 'D', amountMinor: 10_000, quote };

function setup() {
  let now = new Date('2026-12-05T10:00:00Z').getTime();
  let n = 0;
  const store = new ProposalStore(() => new Date(now), () => `id-${++n}`);
  return { store, advance: (ms: number) => { now += ms; } };
}

describe('ProposalStore (ADR-009)', () => {
  it('crea una propuesta con ids propios y vigencia de 5 minutos', () => {
    const { store } = setup();
    const p = store.create('u1', draft);
    expect(PROPOSAL_TTL_MS).toBe(300_000);
    expect(p).toMatchObject({ proposalId: 'id-1', transferId: 'id-2', uid: 'u1', sourceProductId: 'A', amountMinor: 10_000 });
    expect(p.expiresAt.toISOString()).toBe('2026-12-05T10:05:00.000Z');
  });

  it('el titular la recupera mientras esté vigente', () => {
    const { store, advance } = setup();
    const p = store.create('u1', draft);
    advance(PROPOSAL_TTL_MS - 1);
    expect(store.get('u1', p.proposalId)).toEqual(p);
  });

  it('vence exactamente a los 5 minutos: PROPOSAL_EXPIRED', () => {
    const { store, advance } = setup();
    const p = store.create('u1', draft);
    advance(PROPOSAL_TTL_MS);
    expect(() => store.get('u1', p.proposalId)).toThrow(new DomainError('PROPOSAL_EXPIRED'));
  });

  it('una propuesta inexistente o de otro usuario es PROPOSAL_NOT_FOUND', () => {
    const { store } = setup();
    const p = store.create('u1', draft);
    expect(() => store.get('u1', 'nope')).toThrow(new DomainError('PROPOSAL_NOT_FOUND'));
    expect(() => store.get('u2', p.proposalId)).toThrow(new DomainError('PROPOSAL_NOT_FOUND'));
  });

  it('al crear otra se limpian las vencidas', () => {
    const { store, advance } = setup();
    const old = store.create('u1', draft);
    advance(PROPOSAL_TTL_MS + 1);
    store.create('u1', draft);
    expect(() => store.get('u1', old.proposalId)).toThrow(new DomainError('PROPOSAL_NOT_FOUND'));
  });

  it('usa el reloj y los ids por defecto', () => {
    const store = new ProposalStore();
    const p = store.create('u1', draft);
    expect(p.proposalId).toMatch(/^[0-9a-f-]{36}$/);
    expect(p.transferId).not.toBe(p.proposalId);
    expect(store.get('u1', p.proposalId)).toBe(p);
  });
});
