/**
 * A source tool's MCP (docs/v2/architecture.md § 12): the same reads and useful writes as its API,
 * for the PO's Claude Code, served at `/<tool>/mcp` through the gateway. Stateless (one server
 * built per request by `createMcpHandler`, `legacy: 'stateless'` for the 2025 clients), JSON
 * answers. On Workers the SDK picks its `workerd` shims (a JSON-schema validator without code
 * generation).
 */
import { McpServer } from '@modelcontextprotocol/server';
import type { z } from 'zod';

/** One tool of the MCP: its input schema (zod) and what it does, on the tool's store. */
export interface McpToolDef<S extends z.ZodObject = z.ZodObject> {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly input: S;
  /** Whether it changes something (a reply, a note, a status): the MCP's `readOnlyHint`. */
  readonly writes?: boolean;
  /** Its result, given to the model as JSON text. Throw `McpInputError` for a wrong input. */
  readonly run: (input: z.infer<S>) => unknown;
}

/** An error the caller can fix (unknown id, wrong status): its message goes back as is. */
export class McpInputError extends Error {}

/** A tool definition, typed by its schema. */
export function mcpTool<S extends z.ZodObject>(def: McpToolDef<S>): McpToolDef {
  return def as unknown as McpToolDef;
}

export interface McpDefinition {
  readonly name: string;
  readonly version: string;
  /** What the client's model is told about the server. */
  readonly instructions: string;
  readonly tools: readonly McpToolDef[];
}

/** The MCP server of a tool (built per request). */
export function buildMcpServer(def: McpDefinition): McpServer {
  const server = new McpServer(
    { name: def.name, version: def.version },
    { instructions: def.instructions },
  );
  for (const tool of def.tools) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        annotations: {
          readOnlyHint: tool.writes !== true,
          idempotentHint: tool.writes !== true,
          openWorldHint: false,
        },
      },
      async (input: unknown) => {
        try {
          const output = tool.run(tool.input.parse(input));
          return {
            content: [{ type: 'text' as const, text: JSON.stringify(output, null, 1) }],
          };
        } catch (error) {
          const message =
            error instanceof McpInputError
              ? error.message
              : `Erreur de l’outil : ${error instanceof Error ? error.message : String(error)}`;
          return { content: [{ type: 'text' as const, text: message }], isError: true };
        }
      },
    );
  }
  return server;
}
