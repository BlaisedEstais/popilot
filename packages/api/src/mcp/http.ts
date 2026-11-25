/**
 * The MCP of the V1 over HTTP (« Streamable HTTP », stateless), for a fetch-native runtime:
 * POpilot's Worker mounts it at `/popilot/mcp` (docs/v2/architecture.md § 12). The same server
 * and tools as the local MCP (`pnpm mcp`, stdio). On Workers, the SDK picks its schema validator
 * without code generation by itself (its `workerd` build).
 */
import { createMcpHandler, type McpHttpHandler } from '@modelcontextprotocol/server';
import type { ToolIndex } from '@popilot/core/tools/context.ts';
import { createMcpServer } from './server.ts';

/** A web-standard handler (`fetch(request)`) serving the V1's MCP; `loadIndex` reads the state. */
export function createMcpHttpHandler(
  loadIndex: () => Promise<ToolIndex>,
  version: string,
): McpHttpHandler {
  // A new server per request (stateless), on the same tools: 2026 clients, and the 2025 ones
  // through the SDK's stateless fallback.
  return createMcpHandler(() => createMcpServer(loadIndex, version), { legacy: 'stateless' });
}
