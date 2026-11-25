/**
 * A tool's MCP server (docs/v2/architecture.md § 12): remote (HTTP), stateless, one fresh server per
 * request, built with `createMcpHandler` of the MCP SDK v2 (the V1's dependency). It speaks the
 * 2026-07-28 revision (per-request envelope, `server/discover`) and, through the SDK's stateless
 * fallback, the 2025 revisions (`initialize`, then `tools/call`): any Claude Code of 2025 or 2026
 * plugs in. A 2026 answer is one JSON body; the 2025 fallback answers each request with a one-event
 * SSE stream (the SDK's stateless idiom, which every client must read: `readMcpAnswer` reads both).
 *
 * The world is the gateway's business: it checked the cookie or the token and passed the world in
 * its headers; the tool's handlers close over it. Inputs are zod schemas (Standard Schema: no Ajv,
 * which generates code and cannot run on Workers). Outputs are JSON text, the same objects as the
 * HTTP API returns.
 */
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import type { z } from 'zod';

/** One tool of a tool's MCP. */
export interface McpTool<S extends z.ZodObject = z.ZodObject> {
  readonly name: string;
  /** A short French label. */
  readonly title: string;
  /** What it does and when to use it, for the model. */
  readonly description: string;
  readonly input: S;
  /** Whether it only reads (most do). A tool that writes says so: `readOnly: false`. */
  readonly readOnly: boolean;
  /** Runs the tool; the result is sent as JSON text. Throw `McpToolError` for a French refusal. */
  readonly run: (input: z.infer<S>) => unknown | Promise<unknown>;
}

/** A refusal the model can read (an unknown id, a missing field): sent as an error result. */
export class McpToolError extends Error {}

/** Declares a tool with its input's type inferred from its schema. */
export function mcpTool<S extends z.ZodObject>(tool: McpTool<S>): McpTool {
  return tool as unknown as McpTool;
}

/** What a tool's MCP says about itself. */
export interface McpServerInfo {
  /** `jalon`, `backoffice`… */
  readonly name: string;
  readonly version: string;
  /** What the server is and how to use it, for the model (MCP `instructions`). */
  readonly instructions: string;
  readonly tools: readonly McpTool[];
}

/** The text of a result: the object as indented JSON (small enough for a model to read). */
export function resultText(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function buildServer(info: McpServerInfo): McpServer {
  const server = new McpServer(
    { name: info.name, version: info.version },
    { instructions: info.instructions },
  );
  for (const tool of info.tools) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        annotations: {
          readOnlyHint: tool.readOnly,
          idempotentHint: tool.readOnly,
          destructiveHint: false,
          openWorldHint: false,
        },
      },
      async (input: unknown) => {
        try {
          const output = await tool.run(tool.input.parse(input));
          return { content: [{ type: 'text' as const, text: resultText(output) }] };
        } catch (error) {
          const message =
            error instanceof McpToolError
              ? error.message
              : `Erreur de l’outil ${info.name} : ${error instanceof Error ? error.message : String(error)}`;
          return { content: [{ type: 'text' as const, text: message }], isError: true };
        }
      },
    );
  }
  return server;
}

/**
 * Tells the gateway whether a call may have changed something: `x-popilot-changed: 0` for a read
 * (the gateway then does not wake POpilot up, docs/v2/architecture.md § 6), `1` when the request
 * calls a tool that writes. Judged from the request itself, not after the answer: a 2025 answer is a
 * stream that may still be running when it is returned.
 */
export const CHANGED_HEADER = 'x-popilot-changed';

async function callsAWrite(request: Request, info: McpServerInfo): Promise<boolean> {
  if (request.method !== 'POST') return false;
  const writers = new Set(info.tools.filter((t) => !t.readOnly).map((t) => t.name));
  if (writers.size === 0) return false;
  try {
    const body = (await request.clone().json()) as unknown;
    const messages = Array.isArray(body) ? body : [body];
    return messages.some((m) => {
      const msg = m as { method?: unknown; params?: { name?: unknown } };
      return (
        msg.method === 'tools/call' &&
        typeof msg.params?.name === 'string' &&
        writers.has(msg.params.name)
      );
    });
  } catch {
    return false;
  }
}

/** Serves one MCP request (POST of JSON-RPC; GET and DELETE answer 405: no session, no stream). */
export async function serveMcp(request: Request, info: McpServerInfo): Promise<Response> {
  const writes = await callsAWrite(request, info);
  const handler = createMcpHandler(() => buildServer(info), { legacy: 'stateless' });
  const response = await handler.fetch(request);
  const out = new Response(response.body, response);
  out.headers.set(CHANGED_HEADER, writes ? '1' : '0');
  return out;
}

/** The JSON-RPC message of an MCP answer, whether JSON or a one-event SSE stream (tests, smoke). */
export async function readMcpAnswer(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if ((response.headers.get('content-type') ?? '').includes('text/event-stream')) {
    const data = text
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .join('');
    return JSON.parse(data) as Record<string, unknown>;
  }
  return JSON.parse(text) as Record<string, unknown>;
}
