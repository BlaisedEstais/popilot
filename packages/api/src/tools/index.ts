/**
 * Adapter of the copilot's tools (`src/core/tools/`) for the server: reads a snapshot of the
 * Store, turns the tools into AI SDK tools for the copilot, and writes what a model reads of a
 * tool's result. Every client of a model (the copilot here, the MCP server in `src/mcp/`) goes
 * through `modelText`: the texts of the customers are wrapped as untrusted data (`untrusted(…)`,
 * with `UNTRUSTED_DATA_RULE` in the instructions), empty fields are left out.
 */

import { untrusted } from '@popilot/ai/prompt.ts';
import type { Store } from '@popilot/core/store.ts';
import {
  buildToolIndex,
  TOOL_NAMES,
  TOOLS,
  type ToolData,
  type ToolIndex,
} from '@popilot/core/tools/index.ts';
import { tool as aiTool, type ToolSet } from 'ai';

/** A snapshot of what the tools read, from the Store. */
export async function loadToolData(store: Store): Promise<ToolData> {
  const [workspace, feedbacks, analyses, needs, prioritization, stories] = await Promise.all([
    store.get('workspace'),
    store.get('feedbacks'),
    store.get('analyses'),
    store.get('needs'),
    store.get('prioritization'),
    store.get('stories'),
  ]);
  return { workspace, feedbacks, analyses, needs, prioritization, stories };
}

/** The index of a snapshot of the Store. */
export async function loadToolIndex(store: Store): Promise<ToolIndex> {
  return buildToolIndex(await loadToolData(store));
}

/**
 * What a model reads of a value: the texts of the customers wrapped as untrusted data
 * (`<feedback id="FB-0042">…</feedback>`), null and undefined fields left out.
 */
export function toModelValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toModelValue);
  if (value !== null && typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if (v.untrusted === true && typeof v.text === 'string' && typeof v.feedbackId === 'string') {
      return untrusted({ id: v.feedbackId }, v.text);
    }
    const out: Record<string, unknown> = {};
    for (const [key, field] of Object.entries(v)) {
      if (field === null || field === undefined) continue;
      out[key] = toModelValue(field);
    }
    return out;
  }
  return value;
}

/** The result of a tool as a model reads it (compact JSON). */
export function modelText(output: unknown): string {
  return JSON.stringify(toModelValue(output));
}

/** The tools of the copilot on one snapshot of the data (the same for every step of an answer). */
export function copilotTools(index: ToolIndex): ToolSet {
  const tools: ToolSet = {};
  for (const name of TOOL_NAMES) {
    const def = TOOLS[name];
    tools[name] = aiTool({
      description: def.description,
      inputSchema: def.input,
      // The result is validated before it leaves the tool: the interface and the checks read it.
      execute: async (input: unknown) =>
        def.output.parse((def.run as (i: ToolIndex, x: unknown) => unknown)(index, input)),
      toModelOutput: ({ output }) => ({ type: 'text', value: modelText(output) }),
    });
  }
  return tools;
}
