import { checkBriefDraft } from '@popilot/core/brief/check.ts';
import { computeBrief } from '@popilot/core/brief/facts.ts';
import { renderFacts } from '@popilot/core/brief/render.ts';
import { templateDraft } from '@popilot/core/brief/template.ts';
import { frenchDay, frenchDayTime, frenchTime, frenchWeekday } from '@popilot/core/dates.ts';
import { mustArbitrage } from '@popilot/core/scoring/arbitrage.ts';
import { changedCount, decisionHighlights, splitMoves } from '@popilot/core/scoring/highlights.ts';
import { diffRankings } from '@popilot/core/scoring/snapshot.ts';
import { itemVerdict } from '@popilot/core/scoring/verdict.ts';
import { presetById } from '@popilot/core/scoring/weighted.ts';
import { describe, expect, it } from 'vitest';
import { fixtureState } from '../../fixtures/brief/etats.ts';
import { plain } from './helpers.ts';

const live = fixtureState({ live: true });
const brief = computeBrief(live);
const settings = {
  weights: presetById('balanced').weights,
  objectiveFocus: null,
  team: live.workspace.team,
};
const before = brief.reference.baseline?.rows ?? [];

describe('ce qui change une décision, après le courrier (jeu factice d’Arbitrer)', () => {
  it('met en tête le départ annoncé d’Ardanel, la vente bloquée par le SSO et le nouveau besoin', () => {
    const highlights = brief.highlights.map((h) => ({ ...h, title: plain(h.title) }));
    expect(highlights.map((h) => h.kind)).toEqual(['churn', 'sales', 'new']);
    expect(highlights[0]?.title).toBe('Groupe Ardanel menace de partir (137 088 € d’ARR)');
    expect(plain(highlights[0]?.cause)).toBe(
      'Mail du 27 nov. sur « Gantt v2 » (1er) ; renouvellement le 28 févr. 2027.',
    );
    expect(highlights[0]?.feedbackIds).toEqual(['FB-0090']);
    expect(highlights[1]?.title).toBe(
      '« SSO SAML 2.0 » : 577 536 € d’ARR potentiel bloqués (332 736 € avant)',
    );
    expect(plain(highlights[1]?.cause)).toContain(
      'La signature de Navéo Logistique (prospect, 244 800 €) en dépend : note commerciale du 27 nov.',
    );
    expect(plain(highlights[1]?.cause)).toContain('« Journal d’audit des actions sensibles »');
    expect(highlights[1]?.itemIds).toEqual(['JAL-134', 'JAL-135']);
    expect(highlights[2]?.title).toMatch(/^Nouveau besoin : « Planifier le matériel/);
    expect(plain(highlights[2]?.cause)).toMatch(/^Ticket de Bati-Sud Rénovation du 27 nov\. ; /);
  });

  it('dit le franchissement du plafond des Must, avec l’item qui y entre et sa preuve', () => {
    // The photo as if the audit log had still been a Should before the courrier.
    const audit = before.map((r) =>
      r.itemId === 'JAL-135' ? { ...r, moscow: 'should' as const } : r,
    );
    const highlights = decisionHighlights({
      before: audit,
      items: brief.ranking.items,
      settings,
      demoToday: live.workspace.demoToday,
    });
    const capacity = highlights[0];
    expect(capacity?.kind).toBe('capacity');
    expect(plain(capacity?.title)).toBe('Le cycle dépasse le plafond des Must : 39 / 38,4 points');
    expect(plain(capacity?.cause)).toBe(
      '« Journal d’audit des actions sensibles » passe de Should à Must, proposé par l’IA après la note commerciale de Navéo Logistique (prospect) du 27 nov.',
    );
    expect(capacity?.feedbackIds).toEqual(['FB-0091']);
    // Said once: no second line « passe en Must » for the same item.
    expect(highlights.filter((h) => h.kind === 'moscow')).toEqual([]);
  });

  it('ne dit rien quand rien n’a changé depuis la photo', () => {
    const rows = brief.ranking.items.map((i) => i.row);
    expect(
      decisionHighlights({
        before: rows,
        items: brief.ranking.items,
        settings,
        demoToday: live.workspace.demoToday,
      }),
    ).toEqual([]);
  });

  it('range le diff en trois groupes : ce qui a bougé, même rang, reclassé sans changement', () => {
    const diff = diffRankings(
      before,
      brief.ranking.items.map((i) => i.row),
      {
        ...settings,
        framework: 'weighted',
        fromSnapshotId: 'P-001',
        toSnapshotId: 'current',
        label: () => 'retour',
      },
    );
    const split = splitMoves(diff.changes);
    expect(split.moved.length + split.same.length + split.reranked.length).toBe(
      diff.changes.length,
    );
    expect(split.same.every((c) => c.change === 'same')).toBe(true);
    expect(
      split.reranked.every((c) => c.causes.every((x) => x.kind === 'scale' || x.kind === 'passed')),
    ).toBe(true);
    expect(split.moved.some((c) => c.change === 'new')).toBe(true);
    expect(changedCount(diff.changes)).toBe(split.moved.length + split.same.length);
  });
});

describe('l’arbitrage des Must, au lieu d’un candidat', () => {
  it('pose chaque Must avec ce qu’il coûte et les poids sous lesquels il est le dernier', () => {
    const a = brief.arbitrage;
    expect(a).not.toBeNull();
    expect(a?.options.map((o) => o.itemId)).toEqual(['N-001', 'JAL-135', 'JAL-134']);
    expect(a?.options.every((o) => o.points === 13 && o.enough)).toBe(true);
    const sso = a?.options.find((o) => o.itemId === 'JAL-134');
    expect(sso?.potentialArrEUR).toBe(577_536);
    expect(sso?.lastUnder).toEqual(['Équilibré', 'Quick wins']);
    expect(a?.options.find((o) => o.itemId === 'N-001')?.lastUnder).toEqual([
      'Croissance Enterprise',
    ]);
    expect(a?.options.find((o) => o.itemId === 'N-001')?.churn).toEqual([
      'Groupe Ardanel',
      'Solvane Industries',
    ]);
    expect(a?.weightsLabel).toBe('Équilibré');
  });

  it('n’arbitre rien quand les Must tiennent sous leur plafond', () => {
    const items = brief.ranking.items.map((i) =>
      i.id === 'JAL-135' ? { ...i, row: { ...i.row, moscow: 'should' as const } } : i,
    );
    expect(mustArbitrage(items, settings, ['O1', 'O2', 'O3'])).toBeNull();
  });

  it('écrit l’arbitrage dans les faits du brief, sans le candidat unique, et le gabarit le pose', () => {
    const capacite = brief.facts.find((f) => f.id === 'capacite');
    const lines = plain(capacite?.lines.join('\n'));
    expect(lines).toContain('Sortir un seul des 3 Must suffit');
    expect(lines).toContain(
      'Sortir « SSO SAML 2.0 (Entra ID, Okta, Google Workspace) » (JAL-134) : 13 points libérés',
    );
    expect(lines).toContain('dernier Must avec les poids « Équilibré » et « Quick wins »');
    expect(lines).not.toContain('le Must le moins bien classé selon les poids actuels');
    expect(plain(capacite?.template.decision?.question)).toBe(
      'Quel Must sortir du cycle pour tenir le plafond de 38,4 points ?',
    );
    const draft = templateDraft(brief.facts);
    const source = renderFacts(brief.facts, live.workspace.demoToday);
    expect(checkBriefDraft(draft, brief.facts, source).problems).toEqual([]);
  });
});

describe('le verdict d’un item en trois lignes', () => {
  const ctx = {
    items: brief.ranking.items,
    rankings: brief.ranking.rankings,
    settings,
    objectives: live.workspace.objectives,
  };
  const gantt = brief.ranking.byId.get('N-001');
  if (!gantt) throw new Error('N-001 absent du jeu factice');

  it('dit le rang, ce qui le porte et ce qui le ferait bouger, au score pondéré', () => {
    const v = itemVerdict(gantt, 'weighted', ctx, 'Équilibré');
    expect(plain(v.rank)).toBe('1er sur 16 au score pondéré (66/100, poids « Équilibré »).');
    expect(plain(v.carriedBy)).toContain('l’urgence (2 comptes bloqués, 2 menaces de départ');
    expect(plain(v.wouldMove)).toBe(
      'Selon les poids, de 1er (« Équilibré », « Rétention ») à 3e (« Croissance Enterprise »).',
    );
  });

  it('en RICE, donne le seuil calculé qui le ferait monter', () => {
    const v = itemVerdict(gantt, 'rice', ctx, 'Équilibré');
    expect(plain(v.rank)).toBe('3e sur 16 en RICE (score 21,6).');
    expect(plain(v.wouldMove)).toContain('un effort de 8,1 points au plus (contre 13)');
  });
});

describe('le format des dates de l’appli', () => {
  it('écrit le jour court, « 1er » le premier du mois, l’année seulement si elle diffère', () => {
    expect(frenchDay('2026-11-27', 2026)).toBe('27 nov.');
    expect(frenchDay('2026-12-01', 2026)).toBe('1er déc.');
    expect(frenchDay('2027-01-15', 2026)).toBe('15 janv. 2027');
    expect(frenchDay('2026-11-27T07:48:00Z', 2026)).toBe('27 nov.');
  });

  it('écrit l’heure de Paris, et le jour de la semaine en tête du brief', () => {
    expect(frenchTime('2026-11-27T07:48:00Z')).toBe('08:48');
    expect(frenchDayTime('2026-11-27T07:48:00Z', 2026)).toBe('27 nov., 08:48');
    expect(frenchWeekday('2026-11-27', 2026)).toBe('vendredi 27 nov.');
  });
});
