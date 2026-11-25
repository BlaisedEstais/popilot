/**
 * The cross-checks pass on the world, and catch a broken copy of it (each mutation below must raise
 * at least the expected problem).
 */
import { describe, expect, it } from 'vitest';
import { checkWorld, type WorldData } from '../src/coherence.ts';
import { world } from '../src/index.ts';

function copy(): WorldData {
  return structuredClone(world);
}

function requireValue<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`absent : ${what}`);
  return value;
}

describe('cohérence du monde', () => {
  it('aucun problème sur le monde livré', () => {
    expect(checkWorld(world)).toEqual([]);
  });

  it('repère une citation qui n’est plus dans sa source', () => {
    const w = copy();
    const r = requireValue(w.popilot.requests[0], 'demande');
    r.quote = `${r.quote} (inventé)`;
    expect(checkWorld(w)).toContain(`${r.id} : la citation n’est pas dans sa source`);
  });

  it('repère un compte suivi par un AM sans AM', () => {
    const w = copy();
    const a = requireValue(
      w.backoffice.accounts.find((x) => x.id === 'ACC-001'),
      'ACC-001',
    );
    a.accountManagerId = null;
    expect(checkWorld(w)).toContain('ACC-001 : suivi « am » incohérent avec son AM');
  });

  it('repère un ticket du support dont le demandeur n’est pas du domaine du compte', () => {
    const w = copy();
    const t = requireValue(
      w.support.tickets.find((x) => x.id === '48253'),
      '48253',
    );
    t.requester.email = 'jerome.paris@autre.example';
    expect(checkWorld(w)).toContain('ticket 48253 : demandeur hors du domaine du compte');
  });

  it('repère une roadmap au-delà du plafond Must + Should', () => {
    const w = copy();
    const t = requireValue(
      w.popilot.tickets.find((x) => x.id === 'JAL-135'),
      'JAL-135',
    );
    const v = requireValue(t.versions[0], 'JAL-135 V1');
    v.horizon = 'short';
    t.horizon = 'short';
    const e = requireValue(
      w.popilot.roadmap.entries.find((x) => x.ticketId === 'JAL-135' && x.version === 'V1'),
      'entrée',
    );
    e.horizon = 'short';
    const problems = checkWorld(w);
    expect(problems.some((p) => p.startsWith('roadmap : Must + Should'))).toBe(true);
  });

  it('repère un RICE qui ne suit plus les demandes', () => {
    const w = copy();
    const t = requireValue(
      w.popilot.tickets.find((x) => x.id === 'JAL-157'),
      'JAL-157',
    );
    if (t.rice) t.rice.reach = 2;
    expect(checkWorld(w)).toContain('JAL-157 : reach 2 au lieu de 9');
  });

  it('repère une arrivée qui reprend un identifiant de l’état « avant »', () => {
    const w = copy();
    const s = requireValue(w.scenarios[0], 'S1');
    const a = requireValue(
      s.arrivals.find((x) => x.kind === 'ticket'),
      'ticket',
    );
    if (a.kind === 'ticket') a.payload.id = '48253';
    expect(checkWorld(w).some((p) => p.includes('48253 existe déjà'))).toBe(true);
  });

  it('repère une dépendance fin-début qui ne tient pas', () => {
    const w = copy();
    const t = requireValue(
      w.jalon.tasks.find((x) => x.id === '9101-003'),
      'tâche',
    );
    t.startDate = '2026-04-01';
    expect(checkWorld(w)).toContain(
      'tâche 9101-003 : commence avant la fin de 9101-002 (lien fin-début)',
    );
  });
});
