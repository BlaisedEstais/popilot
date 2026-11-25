/**
 * The last pass before the restitution (chantier « polissage », 25/11/2026): the world's clock
 * never goes back when a test starts, however long ago the world was reset; the MCP reads the V2.
 */
import { COPILOT_TOOL_NAMES } from '@popilot/popilot-api';
import { describe, expect, it } from 'vitest';
import { CopilotSnapshot } from '../src/copilot/snapshot.ts';
import { runCopilotTool } from '../src/copilot/tools.ts';
import { MCP_TOOLS } from '../src/orchestration/mcp.ts';
import { startLiveTest } from '../src/orchestration/requester.ts';
import { BEFORE_FIRST_TEST } from '../src/orchestration/store.ts';
import { oracleAi } from './oracle-ai.ts';
import { testWorld } from './orchestration-harness.ts';

describe('l’horloge du monde', () => {
  it('attend à 10:59 son premier test, puis « Petit » la fait avancer à 11:00', async () => {
    const w = testWorld(oracleAi());
    expect(w.o.worldNow()).toBe('2026-11-27T10:58:30+01:00');
    w.advance(60_000);
    expect(w.o.worldNow()).toBe('2026-11-27T10:59:30+01:00');
    // Reset ten minutes before the test (25/11: 11:03, then 11:00 at the launch).
    w.advance(9 * 60_000);
    expect(w.o.worldNow()).toBe(BEFORE_FIRST_TEST);
    const before = w.o.worldMs();
    await startLiveTest(w.o, 'S1', { access: false, speed: 1_000 });
    expect(w.o.worldNow()).toBe('2026-11-27T11:00:00+01:00');
    expect(w.o.worldMs()).toBeGreaterThan(before);
    // Then it runs on, in real time.
    w.advance(3 * 60_000);
    expect(w.o.worldNow()).toBe('2026-11-27T11:03:00+01:00');
    await w.settle();
    expect(w.o.worldMs()).toBeGreaterThan(Date.parse('2026-11-27T11:03:00+01:00'));
  });

  it('« Moyen » part de 14:00, en avant aussi', async () => {
    const w = testWorld(oracleAi());
    w.advance(30 * 60_000);
    await startLiveTest(w.o, 'S2', { access: false, speed: 1_000 });
    expect(w.o.worldNow()).toBe('2026-11-27T14:00:00+01:00');
  });
});

describe('le MCP du monde', () => {
  it('liste les outils de lecture du copilote de la V2, puis ceux de l’orchestration', () => {
    const names = MCP_TOOLS.map((t) => t.name);
    expect(names.slice(0, COPILOT_TOOL_NAMES.length)).toEqual(COPILOT_TOOL_NAMES);
    expect(names).toContain('list_pending');
    expect(names).toContain('propose_ticket');
    expect(names).not.toContain('search_feedbacks');
    expect(names.filter((n) => n === 'list_groups')).toHaveLength(1);
    expect(MCP_TOOLS.filter((t) => t.writes).map((t) => t.name)).toEqual([
      'propose_group',
      'propose_ticket',
      'propose_priority',
      'run_consolidation',
    ]);
  });

  it('un outil de lecture répond sur le monde tel que l’écran le montre', async () => {
    const w = testWorld(oracleAi());
    const out = runCopilotTool(new CopilotSnapshot(w.o), 'read_priorities', {}) as {
      cycle?: unknown;
    };
    expect(JSON.stringify(out)).toMatch(/JAL-\d+/);
  });
});
