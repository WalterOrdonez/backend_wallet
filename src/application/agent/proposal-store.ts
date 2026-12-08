import { randomUUID } from 'node:crypto';
import { DomainError } from '../../domain/errors';
import { TransferQuote } from '../queries';

/** Vigencia de una propuesta: 5 minutos (ADR-009). */
export const PROPOSAL_TTL_MS = 5 * 60 * 1000;

/** Propuesta de transferencia pendiente de confirmar. Los datos salen de la cotización, no del LLM. */
export interface Proposal {
  readonly proposalId: string;
  readonly uid: string;
  /** Llave de idempotencia generada por el servidor (ADR-002). */
  readonly transferId: string;
  readonly sourceProductId: string;
  readonly destinationProductId?: string;
  readonly destinationAccountNumber?: string;
  readonly amountMinor: number;
  readonly quote: TransferQuote;
  readonly expiresAt: Date;
}

export type ProposalDraft = Omit<Proposal, 'proposalId' | 'uid' | 'transferId' | 'expiresAt'>;

/**
 * Propuestas en memoria del proceso, ligadas al uid (ADR-009).
 * Con varias instancias del servidor no se comparten; aceptable para el prototipo.
 */
export class ProposalStore {
  private readonly proposals = new Map<string, Proposal>();

  constructor(
    private readonly clock: () => Date = () => new Date(),
    private readonly newId: () => string = randomUUID,
  ) {}

  /** Crea una propuesta vigente por 5 minutos y limpia las vencidas. */
  create(uid: string, draft: ProposalDraft): Proposal {
    const now = this.clock().getTime();
    for (const [id, p] of this.proposals) if (p.expiresAt.getTime() <= now) this.proposals.delete(id);
    const proposal: Proposal = {
      ...draft,
      proposalId: this.newId(),
      uid,
      transferId: this.newId(),
      expiresAt: new Date(now + PROPOSAL_TTL_MS),
    };
    this.proposals.set(proposal.proposalId, proposal);
    return proposal;
  }

  /** Devuelve la propuesta del titular. Inexistente o de otro uid: PROPOSAL_NOT_FOUND; vencida: PROPOSAL_EXPIRED. */
  get(uid: string, proposalId: string): Proposal {
    const proposal = this.proposals.get(proposalId);
    if (!proposal || proposal.uid !== uid) throw new DomainError('PROPOSAL_NOT_FOUND');
    if (proposal.expiresAt.getTime() <= this.clock().getTime()) throw new DomainError('PROPOSAL_EXPIRED');
    return proposal;
  }
}
