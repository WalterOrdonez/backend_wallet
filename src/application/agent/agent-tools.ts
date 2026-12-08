import { DomainError } from '../../domain/errors';
import { toTransactionResult, toTransferResult } from '../../http/serializers';
import { WalletReader } from '../ports';
import { getTransfer, listAccounts, listTransactions, lookupAccount, parseLimit, quoteTransfer } from '../queries';
import { LlmToolDefinition } from './llm-client';
import { Proposal, ProposalStore } from './proposal-store';

/** Resultado de ejecutar una tool: lo que ve el LLM y, si aplica, la propuesta creada. */
export interface ToolOutcome {
  readonly result: unknown;
  readonly proposal?: Proposal;
}

export interface AgentTools {
  readonly definitions: readonly LlmToolDefinition[];
  /** Ejecuta una tool siempre con el uid del token; cualquier uid que mande el LLM se ignora (R4). */
  execute(uid: string, name: string, args: Record<string, unknown>): Promise<ToolOutcome>;
}

const str = (description: string) => ({ type: 'string', description });

/** Definiciones de las cinco tools. No existe ninguna que escriba en Firestore (ADR-009). */
const DEFINITIONS: readonly LlmToolDefinition[] = [
  {
    name: 'listar_cuentas',
    description: 'Lista las cuentas del titular con moneda (quetzal o usd) y saldo en centavos.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'buscar_cuenta_tercero',
    description: 'Busca la cuenta de un tercero por número. Devuelve solo el titular enmascarado y la moneda.',
    inputSchema: { type: 'object', properties: { accountNumber: str('Número de cuenta') }, required: ['accountNumber'] },
  },
  {
    name: 'consultar_movimientos',
    description: 'Movimientos de una cuenta propia, del más reciente al más antiguo (máximo 100).',
    inputSchema: {
      type: 'object',
      properties: { productId: str('Id de la cuenta'), limit: { type: 'integer', minimum: 1, maximum: 100 } },
      required: ['productId'],
    },
  },
  {
    name: 'consultar_transferencia',
    description: 'Consulta una transferencia del titular por su transferId.',
    inputSchema: { type: 'object', properties: { transferId: str('Id de la transferencia') }, required: ['transferId'] },
  },
  {
    name: 'proponer_transferencia',
    description:
      'Prepara una transferencia para que el usuario la confirme con un botón. No la ejecuta. ' +
      'La conversión usa la tasa fija de Q 8 por US$ 1. El monto va en centavos, en la moneda de la cuenta origen.',
    inputSchema: {
      type: 'object',
      properties: {
        sourceProductId: str('Id de la cuenta origen del titular'),
        destinationProductId: str('Id de otra cuenta propia. Excluyente con destinationAccountNumber'),
        destinationAccountNumber: str('Número de cuenta de un tercero. Excluyente con destinationProductId'),
        amountMinor: { type: 'integer', minimum: 1, description: 'Monto en centavos' },
      },
      required: ['sourceProductId', 'amountMinor'],
    },
  },
];

/** Construye las tools del agente sobre los casos de uso (ADR-008). */
export function buildAgentTools(reader: WalletReader, proposals: ProposalStore): AgentTools {
  const quote = quoteTransfer(reader);
  return {
    definitions: DEFINITIONS,
    async execute(uid, name, args): Promise<ToolOutcome> {
      switch (name) {
        case 'listar_cuentas':
          return { result: await listAccounts(reader)(uid) };
        case 'buscar_cuenta_tercero':
          return { result: await lookupAccount(reader)(String(args.accountNumber)) };
        case 'consultar_movimientos': {
          const limit = parseLimit(args.limit === undefined ? undefined : String(args.limit));
          const items = await listTransactions(reader)(uid, String(args.productId), limit);
          return { result: items.map(toTransactionResult) };
        }
        case 'consultar_transferencia':
          return { result: toTransferResult(await getTransfer(reader)(uid, String(args.transferId))) };
        case 'proponer_transferencia': {
          const draft = {
            sourceProductId: args.sourceProductId,
            destinationProductId: args.destinationProductId,
            destinationAccountNumber: args.destinationAccountNumber,
            amountMinor: args.amountMinor,
          };
          const q = await quote({ uid, ...draft });
          const proposal = proposals.create(uid, {
            sourceProductId: draft.sourceProductId as string,
            destinationProductId: draft.destinationProductId as string | undefined,
            destinationAccountNumber: draft.destinationAccountNumber as string | undefined,
            amountMinor: q.amountMinor,
            quote: q,
          });
          return {
            result: { proposalId: proposal.proposalId, expiresAt: proposal.expiresAt.toISOString(), ...q },
            proposal,
          };
        }
        default:
          // Cualquier otra tool (por ejemplo crear_transferencia) no existe para el agente.
          throw new DomainError('INVALID_REQUEST');
      }
    },
  };
}
