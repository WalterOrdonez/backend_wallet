import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createMcpServer } from './server';
import { buildTools, WalletApiClient } from './tools';

/**
 * Arranque del MCP por stdio. Variables de entorno:
 * WALLET_API_URL (por defecto http://localhost:3000) y WALLET_ID_TOKEN (ID token de Firebase del titular).
 */
async function main(): Promise<void> {
  const token = process.env.WALLET_ID_TOKEN;
  if (!token) throw new Error('Falta WALLET_ID_TOKEN');
  const client = new WalletApiClient(process.env.WALLET_API_URL ?? 'http://localhost:3000', token, fetch);
  await createMcpServer(buildTools(client)).connect(new StdioServerTransport());
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : 'Error al iniciar el MCP');
  process.exit(1);
});