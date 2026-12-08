import { Request, Router } from 'express';
import { createAgentService } from '../application/agent/agent-service';
import { buildAgentTools } from '../application/agent/agent-tools';
import { LlmClient } from '../application/agent/llm-client';
import { Proposal, ProposalStore } from '../application/agent/proposal-store';
import { createTransfer } from '../application/create-transfer';
import { TransactionRunner, WalletReader } from '../application/ports';
import { DomainError } from '../domain/errors';
import { toTransferResult } from './serializers';

export interface AgentControllerDeps {
  runner: TransactionRunner;
  reader: WalletReader;
  proposals: ProposalStore;
  clock?: () => Date;
  /** Sin LLM configurado el agente responde AGENT_UNAVAILABLE. */
  llm?: LlmClient;
}

/** Propuesta tal como la ve la app (AgentProposal del contrato); sin uid ni transferId. */
export function toProposalView(p: Proposal) {
  return {
    proposalId: p.proposalId,
    expiresAt: p.expiresAt.toISOString(),
    sourceProductId: p.sourceProductId,
    ...(p.destinationProductId !== undefined && { destinationProductId: p.destinationProductId }),
    ...(p.destinationAccountNumber !== undefined && { destinationAccountNumber: p.destinationAccountNumber }),
    ...(p.quote.destinationHolderName !== undefined && { destinationHolderName: p.quote.destinationHolderName }),
    amountMinor: p.quote.amountMinor,
    destinationAmountMinor: p.quote.destinationAmountMinor,
    rate: p.quote.rate,
    sourceCurrency: p.quote.sourceCurrency,
    destinationCurrency: p.quote.destinationCurrency,
  };
}

function bodyOf(req: Request): Record<string, unknown> {
  const body: unknown = req.body ?? {};
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new DomainError('INVALID_REQUEST');
  return body as Record<string, unknown>;
}

/** Rutas del agente: chat y confirmación de propuestas (SPEC-004). */
export function createAgentRouter(deps: AgentControllerDeps): Router {
  const router = Router();
  const chat = deps.llm ? createAgentService(deps.llm, buildAgentTools(deps.reader, deps.proposals)) : undefined;
  const create = createTransfer(deps.runner, deps.clock);

  router.post('/chat', async (req, res) => {
    const uid = res.locals.uid as string;
    const body = bodyOf(req);
    if (!chat) throw new DomainError('AGENT_UNAVAILABLE');
    const { reply, proposal } = await chat(uid, body.messages);
    res.json({ reply, ...(proposal && { proposal: toProposalView(proposal) }) });
  });

  // Confirmar ejecuta con los datos guardados en la propuesta, nunca con texto del LLM (ADR-009).
  router.post('/confirm', async (req, res) => {
    const uid = res.locals.uid as string;
    const { proposalId } = bodyOf(req);
    if (typeof proposalId !== 'string' || proposalId === '') throw new DomainError('INVALID_REQUEST');
    const p = deps.proposals.get(uid, proposalId);
    const { transfer, created } = await create({
      uid,
      transferId: p.transferId,
      sourceProductId: p.sourceProductId,
      destinationProductId: p.destinationProductId,
      destinationAccountNumber: p.destinationAccountNumber,
      amountMinor: p.amountMinor,
    });
    res.status(created ? 201 : 200).json(toTransferResult(transfer));
  });

  return router;
}
