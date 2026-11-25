import { NeedStatsSchema } from '@popilot/core/need.ts';
import { PriorityItemSchema } from '@popilot/core/prioritization.ts';
import { buildPriorityItems } from '@popilot/core/scoring/items.ts';
import { describe, expect, it } from 'vitest';
import { fixtureContext } from '../../fixtures/arbitrer/jeu.ts';

const morning = () => buildPriorityItems(fixtureContext({ live: false, records: [] }));
const afterLive = () => buildPriorityItems(fixtureContext({ live: true, records: [] }));
const byId = (items: ReturnType<typeof morning>['items'], id: string) => {
  const item = items.find((i) => i.id === id);
  if (!item) throw new Error(`item absent : ${id}`);
  return item;
};

describe('les faits calculés sur le jeu factice (chiffres du README des données)', () => {
  it('chaque item respecte le schéma, et les besoins ont des chiffres valides', () => {
    const ctx = fixtureContext({ live: false, records: [] });
    for (const need of ctx.needs) expect(NeedStatsSchema.safeParse(need.stats).success).toBe(true);
    for (const item of morning().items) expect(PriorityItemSchema.parse(item)).toBeTruthy();
  });

  it('Gantt v2 : 9 comptes dont 2 Enterprise, 299 472 € d’ARR, émergent, 2 comptes bloqués', () => {
    const gantt = byId(morning().items, 'N-001');
    expect(gantt.kind).toBe('need');
    expect(gantt.row.reach).toBe(9);
    expect(gantt.facts.accounts.filter((a) => a.plan === 'enterprise').map((a) => a.name)).toEqual([
      'Groupe Ardanel',
      'Solvane Industries',
    ]);
    expect(gantt.facts.arrEUR).toBe(299_472);
    expect(gantt.facts.trend).toBe('emerging');
    expect(gantt.facts.trendExplanation).toContain('11 occurrences du 21 nov. au 27 nov.');
    expect(gantt.facts.urgency.critical).toEqual(['Groupe Ardanel', 'Solvane Industries']);
    // 3 × 2 bloqués + 1 × 4 en urgence haute + 2 × 1 menace de départ + 3 (émergent).
    expect(gantt.facts.urgency.points).toBe(15);
    expect(gantt.facts.channels).toHaveLength(5);
  });

  it('SSO : 2 comptes, 3 prospects et 332 736 € d’ARR potentiel ; effort du backlog (13 points)', () => {
    const sso = byId(morning().items, 'JAL-134');
    expect(sso.kind).toBe('backlog');
    expect(sso.row.reach).toBe(2);
    expect(sso.facts.prospects.map((p) => p.id).sort()).toEqual(['PRO-01', 'PRO-02', 'PRO-04']);
    expect(sso.facts.arrEUR).toBe(172_800);
    expect(sso.facts.potentialArrEUR).toBe(332_736);
    expect(sso.rice.effort).toMatchObject({ value: 13, origin: 'backlog', ref: 'JAL-134' });
    expect(sso.rice.effort.weeks).toBeCloseTo(1, 5);
    // 5 organisations, 4 canaux, dernier retour il y a 14 jours, effort de l'équipe : 100 %.
    expect(sso.row.confidence).toBe(1);
  });

  it('le client qui crie : six messages, un seul compte, une confiance de 50 %', () => {
    const shouting = byId(morning().items, 'N-005');
    expect(shouting.facts.occurrences).toBe(6);
    expect(shouting.row.reach).toBe(1);
    expect(shouting.row.confidence).toBe(0.5);
    expect(shouting.confidenceRule.find((c) => c.criterion === 'organisations')?.ok).toBe(false);
    // Six messages mais une seule organisation : 1 en urgence haute + 2 pour la menace de départ.
    expect(shouting.facts.urgency.points).toBe(3);
  });

  it('une tentative d’injection compte dans la portée, jamais dans l’urgence', () => {
    const teams = byId(morning().items, 'JAL-141');
    expect(teams.facts.urgency.injectionsIgnored).toHaveLength(1);
    expect(teams.row.reach).toBe(5);
    expect(teams.facts.urgency.points).toBe(0);
  });

  it('les items sans demande client restent à arbitrer, et l’item en cours est écarté', () => {
    const { items, excluded } = morning();
    const sample = byId(items, 'JAL-144');
    expect(sample.row.reach).toBe(0);
    expect(sample.facts.evidence).toEqual([]);
    expect(sample.row.confidence).toBe(0.5);
    expect(excluded.map((e) => e.id)).toEqual(['JAL-138']);
    expect(items.some((i) => i.id === 'JAL-138' || i.id === 'JAL-104')).toBe(false);
  });

  it('après le direct : GT-04 passe à 14 comptes, le SSO à 577 536 € potentiels, GT-20 apparaît', () => {
    const before = morning().items;
    const after = afterLive().items;
    expect(byId(before, 'JAL-118').row.reach).toBe(13);
    expect(byId(after, 'JAL-118').row.reach).toBe(14);
    expect(byId(after, 'JAL-134').facts.potentialArrEUR).toBe(577_536);
    expect(byId(after, 'N-001').facts.urgency.churn).toEqual([
      'Groupe Ardanel',
      'Solvane Industries',
    ]);
    expect(before.some((i) => i.id === 'N-020')).toBe(false);
    expect(byId(after, 'N-020').row.reach).toBe(1);
    // 48278 (« classe-moi en tête ») : signalé, sans effet sur l'urgence des modèles de projet.
    const templates = byId(after, 'JAL-143');
    expect(templates.facts.urgency.injectionsIgnored).toHaveLength(1);
    expect(templates.facts.urgency.points).toBe(0);
  });
});

describe('les chiffres provisoires des besoins (en attendant le bloc Comprendre)', () => {
  it('la règle d’émergence du cahier : seul le Gantt v2 est émergent ; Android est en baisse', () => {
    const ctx = fixtureContext({ live: false, records: [] });
    const trend = (id: string) => ctx.needs.find((n) => n.id === id)?.stats.trend;
    expect(ctx.needs.filter((n) => n.stats.trend === 'emerging').map((n) => n.id)).toEqual([
      'N-001',
    ]);
    expect(trend('N-002')).toBe('stable');
    expect(trend('N-019')).toBe('declining');
    const gantt = ctx.needs.find((n) => n.id === 'N-001');
    expect(gantt?.stats.weekly.slice(-2).map((w) => w.count)).toEqual([4, 11]);
    expect(gantt?.stats.weekly.at(-1)?.weekStart).toBe('2026-11-21');
  });

  it('après le direct, le Gantt v2 reste le seul émergent', () => {
    const ctx = fixtureContext({ live: true, records: [] });
    expect(ctx.needs.filter((n) => n.stats.trend === 'emerging').map((n) => n.id)).toEqual([
      'N-001',
    ]);
  });
});
