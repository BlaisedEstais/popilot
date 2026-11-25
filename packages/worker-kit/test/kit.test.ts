import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { demoTime } from '../src/clock.ts';
import { CHANGED_HEADER, McpToolError, mcpTool, readMcpAnswer, serveMcp } from '../src/mcp.ts';

describe('the demo clock', () => {
  it('starts on Friday 27/11/2026 at 10:58:30 in Paris (POpilot’s new world), one minute per change', () => {
    expect(demoTime(0)).toBe('2026-11-27T10:58:30+01:00');
    expect(demoTime(1)).toBe('2026-11-27T10:59:30+01:00');
    expect(demoTime(75)).toBe('2026-11-27T12:13:30+01:00');
  });
});

const info = {
  name: 'essai',
  version: '0.0.1',
  instructions: 'Un serveur d’essai.',
  tools: [
    mcpTool({
      name: 'add_note',
      title: 'Ajouter une note',
      description: 'Écrit.',
      input: z.object({ text: z.string() }),
      readOnly: false,
      run: ({ text }) => ({ added: text }),
    }),
    mcpTool({
      name: 'find_account',
      title: 'Retrouver un compte',
      description: 'Un compte par son domaine.',
      input: z.object({ domain: z.string() }),
      readOnly: true,
      run: ({ domain }) => {
        if (domain !== 'ardanel.example')
          throw new McpToolError(`Aucun compte pour « ${domain} ».`);
        return { id: 'ACC-001', name: 'Groupe Ardanel' };
      },
    }),
  ],
};

function rpc(body: unknown, extra: Record<string, string> = {}): Request {
  return new Request('https://tool.internal/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...extra,
    },
    body: JSON.stringify(body),
  });
}

describe('the MCP server (2025 revision, stateless fallback)', () => {
  it('answers initialize, tools/list and tools/call in JSON', async () => {
    const init = await serveMcp(
      rpc({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'test', version: '1' },
        },
      }),
      info,
    );
    expect(init.status).toBe(200);
    const initBody = (await readMcpAnswer(init)) as unknown as {
      result: { serverInfo: { name: string } };
    };
    expect(initBody.result.serverInfo.name).toBe('essai');

    const headers = { 'mcp-protocol-version': '2025-06-18' };
    const list = await serveMcp(
      rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, headers),
      info,
    );
    const listBody = (await readMcpAnswer(list)) as unknown as {
      result: { tools: { name: string; annotations: { readOnlyHint: boolean } }[] };
    };
    expect(listBody.result.tools.map((t) => t.name)).toEqual(['add_note', 'find_account']);
    expect(listBody.result.tools[1]?.annotations.readOnlyHint).toBe(true);
    expect(list.headers.get(CHANGED_HEADER)).toBe('0');

    const call = await serveMcp(
      rpc(
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'find_account', arguments: { domain: 'ardanel.example' } },
        },
        headers,
      ),
      info,
    );
    expect(call.headers.get(CHANGED_HEADER)).toBe('0');
    const callBody = (await readMcpAnswer(call)) as unknown as {
      result: { content: { text: string }[] };
    };
    const write = await serveMcp(
      rpc(
        {
          jsonrpc: '2.0',
          id: 9,
          method: 'tools/call',
          params: { name: 'add_note', arguments: { text: 'x' } },
        },
        headers,
      ),
      info,
    );
    expect(write.headers.get(CHANGED_HEADER)).toBe('1');
    expect(JSON.parse(callBody.result.content[0]?.text ?? '{}')).toEqual({
      id: 'ACC-001',
      name: 'Groupe Ardanel',
    });

    const refused = await serveMcp(
      rpc(
        {
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: { name: 'find_account', arguments: { domain: 'inconnu.example' } },
        },
        headers,
      ),
      info,
    );
    const refusedBody = (await readMcpAnswer(refused)) as unknown as {
      result: { isError: boolean; content: { text: string }[] };
    };
    expect(refusedBody.result.isError).toBe(true);
    expect(refusedBody.result.content[0]?.text).toContain('Aucun compte');
  });

  it('acknowledges a notification and refuses GET (no session, no stream)', async () => {
    const note = await serveMcp(
      rpc(
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { 'mcp-protocol-version': '2025-06-18' },
      ),
      info,
    );
    expect(note.status).toBe(202);
    const get = await serveMcp(
      new Request('https://tool.internal/mcp', { headers: { accept: 'text/event-stream' } }),
      info,
    );
    expect(get.status).toBe(405);
  });
});
