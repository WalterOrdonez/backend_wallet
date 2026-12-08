import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ToolDefinition } from './tools';

/** Crea el servidor MCP con las seis tools de SPEC-MCP, sin abrir ningún transporte. */
export function createMcpServer(tools: ToolDefinition[]): McpServer {
  const server = new McpServer({ name: 'wallet-transfers', version: '3.0.0' });
  for (const tool of tools) {
    server.registerTool(tool.name, { description: tool.description, inputSchema: tool.inputSchema }, (args: Record<string, unknown>) =>
      tool.handler(args),
    );
  }
  return server;
}