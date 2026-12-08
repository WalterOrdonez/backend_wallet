import { z } from 'zod';

/** Resultado de una tool MCP: texto JSON y bandera de error. */
export interface ToolResult {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
  [key: string]: unknown;
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: z.ZodRawShape;
  handler: (args: Record<string, unknown>) => Promise<ToolResult>;
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{
  status: number;
  text: () => Promise<string>;
}>;

/**
 * Cliente de la API HTTP del backend. El MCP nunca toca Firestore (ADR-006).
 * Envía el ID token del titular en Authorization: Bearer (ADR-007).
 */
export class WalletApiClient {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
    private readonly fetchImpl: FetchLike,
  ) {}

  /** Llama a la API y devuelve el texto JSON o el código de error (SPEC-MCP R8). */
  async call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<ToolResult> {
    try {
      const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      if (res.status >= 200 && res.status < 300) return { content: [{ type: 'text', text }] };
      return { content: [{ type: 'text', text: errorText(text) }], isError: true };
    } catch {
      return { content: [{ type: 'text', text: JSON.stringify({ code: 'INTERNAL' }) }], isError: true };
    }
  }
}

/** Deja solo el código del ErrorResult; nunca mensajes ni trazas. */
function errorText(raw: string): string {
  try {
    const code = (JSON.parse(raw) as { code?: unknown }).code;
    if (typeof code === 'string') return JSON.stringify({ code });
  } catch {
    // Cuerpo que no es JSON: se trata como error interno.
  }
  return JSON.stringify({ code: 'INTERNAL' });
}

const enc = encodeURIComponent;

/** Campos de origen y destino compartidos por cotizar y crear. No hay campo de tasa (SPEC-MCP R5). */
const transferFields = {
  sourceProductId: z.string().describe('Id de la cuenta origen del titular'),
  destinationProductId: z.string().optional().describe('Id de otra cuenta propia. Excluyente con destinationAccountNumber'),
  destinationAccountNumber: z.string().optional().describe('Número de cuenta de un tercero. Excluyente con destinationProductId'),
  amountMinor: z.number().int().positive().describe('Monto en centavos, en la moneda de la cuenta origen'),
};

/** Las seis tools de SPEC-MCP. */
export function buildTools(client: WalletApiClient): ToolDefinition[] {
  const pick = (args: Record<string, unknown>) => ({
    sourceProductId: args.sourceProductId,
    destinationProductId: args.destinationProductId,
    destinationAccountNumber: args.destinationAccountNumber,
    amountMinor: args.amountMinor,
  });
  return [
    {
      name: 'listar_cuentas',
      description: 'Lista las cuentas del titular con moneda (quetzal o usd) y saldo en centavos.',
      inputSchema: {},
      handler: () => client.call('GET', '/accounts'),
    },
    {
      name: 'buscar_cuenta_tercero',
      description: 'Busca la cuenta de un tercero por número. Devuelve solo el titular enmascarado y la moneda.',
      inputSchema: { accountNumber: z.string() },
      handler: (a) => client.call('GET', `/directory/${enc(String(a.accountNumber))}`),
    },
    {
      name: 'cotizar_transferencia',
      description: 'Previsualiza una transferencia sin ejecutarla. La conversión usa la tasa fija de Q 8 por US$ 1.',
      inputSchema: transferFields,
      handler: (a) => client.call('POST', '/transfers/quote', pick(a)),
    },
    {
      name: 'crear_transferencia',
      description:
        'Crea una transferencia. Es idempotente: genera un transferId único y reutilízalo en cada reintento. ' +
        'Si el resultado es incierto, usa consultar_transferencia con el mismo transferId antes de reintentar.',
      inputSchema: { transferId: z.string().describe('Llave de idempotencia, única por transferencia'), ...transferFields },
      handler: (a) => client.call('POST', '/transfers', { transferId: a.transferId, ...pick(a) }),
    },
    {
      name: 'consultar_transferencia',
      description: 'Consulta una transferencia del titular por su transferId.',
      inputSchema: { transferId: z.string() },
      handler: (a) => client.call('GET', `/transfers/${enc(String(a.transferId))}`),
    },
    {
      name: 'consultar_movimientos',
      description: 'Movimientos de una cuenta propia, del más reciente al más antiguo (máximo 100).',
      inputSchema: { productId: z.string(), limit: z.number().int().positive().optional() },
      handler: (a) =>
        client.call('GET', `/accounts/${enc(String(a.productId))}/transactions${a.limit ? `?limit=${Number(a.limit)}` : ''}`),
    },
  ];
}
