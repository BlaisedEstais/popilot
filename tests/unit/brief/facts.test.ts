import { computeBrief, factChanges, factsForModel } from '@popilot/core/brief/facts.ts';
import { renderFacts } from '@popilot/core/brief/render.ts';
import type { BriefFact } from '@popilot/core/brief/schema.ts';
import { unmaskText } from '@popilot/core/feedback.ts';
import type { LedgerEntry } from '@popilot/core/ledger.ts';
import { describe, expect, it } from 'vitest';
import { FIXTURE_NOW, fixtureState } from '../../fixtures/brief/etats.ts';

const plain = (text: string) => text.replace(/[  ]/g, ' ');
const fact = (facts: BriefFact[], id: string) => {
  const found = facts.find((f) => f.id === id);
  if (!found) throw new Error(`fait absent : ${id} (faits : ${facts.map((f) => f.id).join(', ')})`);
  return found;
};
const text = (f: BriefFact) => plain(f.lines.join('\n'));

describe('les faits du brief, le matin (jeu factice d’Arbitrer)', () => {
  const input = fixtureState({ live: false });
  const brief = computeBrief(input);

  it('fait ressortir le Gantt v2 émergent, avec la règle et ses chiffres, et l’exige dans le brief', () => {
    const gantt = fact(brief.facts, 'emergent:N-001');
    expect(gantt.required).toBe(true);
    expect(text(gantt)).toContain('11 occurrences du 21 nov. au 27 nov., contre 1 par semaine');
    expect(text(gantt)).toContain('dont 2 Enterprise (Groupe Ardanel et Solvane Industries)');
    expect(text(gantt)).toContain('1er au classement pondéré, Must');
    expect(gantt.evidence.needIds).toEqual(['N-001']);
    expect(gantt.links.map((l) => l.href)).toEqual([
      '/besoins?besoin=N-001',
      '/priorisation?item=N-001',
      '/stories?item=N-001',
    ]);
    expect(brief.facts.filter((f) => f.kind === 'emergent')).toHaveLength(1);
  });

  it('classe Altimance premier compte à risque (3 canaux), avant Solvane et le client qui crie', () => {
    const risks = brief.facts.filter((f) => f.kind === 'risque').map((f) => f.id);
    expect(risks[0]).toBe('risque:ACC-007');
    expect(risks).toContain('risque:ACC-022');
    const altimance = fact(brief.facts, 'risque:ACC-007');
    expect(altimance.required).toBe(true);
    expect(text(altimance)).toContain('renouvellement le 15 janvier 2027, dans 49 jours');
    expect(text(altimance)).toContain(
      '3 retours signalent un risque de départ (mail, note commerciale et NPS)',
    );
    expect(text(altimance)).toContain('Note du CSM');
    expect(fact(brief.facts, 'risque:ACC-022').required).toBe(false);
  });

  it('chiffre les ventes bloquées par le SSO : 3 prospects, 332 736 € et l’extension de Keralis', () => {
    const sso = fact(brief.facts, 'ventes:JAL-134');
    expect(sso.required).toBe(true);
    expect(text(sso)).toContain('3 prospects bloqués, 332 736 € d’ARR potentiel');
    expect(text(sso)).toContain('4 organisations bloquées par cet item : 3 prospects et 1 client');
    expect(text(sso)).toContain('Keralis Assurances');
    expect(brief.facts.filter((f) => f.kind === 'ventes')[0]?.id).toBe('ventes:JAL-134');
  });

  it('ne marque rien « nouveau » sur la fenêtre de 7 jours : tout y parle de la semaine', () => {
    expect(brief.facts.filter((f) => f.isNew)).toEqual([]);
  });

  it('prend les 7 derniers jours comme fenêtre quand il n’y a pas de photo', () => {
    expect(brief.reference.window.kind).toBe('days');
    expect(brief.reference.window.from).toBe('2026-11-21');
    expect(brief.reference.baseline).toBeNull();
    expect(brief.facts.some((f) => f.kind === 'mouvements')).toBe(false);
    const retours = fact(brief.facts, 'retours');
    expect(text(retours)).toMatch(/^15 retours du 21 nov\. au 27 nov\. \(7 derniers jours\)/);
    expect(retours.required).toBe(false);
  });

  it('signale l’injection sans jamais en recopier le texte', () => {
    const injections = fact(brief.facts, 'injections');
    expect(injections.evidence.feedbackIds).toEqual(['FB-0052']);
    const rendered = renderFacts(brief.facts, input.workspace.demoToday);
    for (const analysis of input.analyses.filter((a) => a.signals.includes('injection'))) {
      const feedback = input.feedbacks.find((f) => f.id === analysis.feedbackId);
      const sentence = (feedback?.maskedText ?? '').split(/[.!?\n]/).find((s) => /ignore/i.test(s));
      if (sentence) expect(rendered).not.toContain(sentence.trim());
    }
  });

  it('garde le coût du jour hors des faits envoyés au modèle', () => {
    const cost = fact(brief.facts, 'cout');
    expect(cost.forModel).toBe(false);
    expect(factsForModel(brief.facts).some((f) => f.id === 'cout')).toBe(false);
    expect(renderFacts(brief.facts, input.workspace.demoToday)).not.toContain('Appels au modèle');
  });

  it('exige 5 faits au plus, et les classe du plus lourd au plus léger', () => {
    expect(brief.facts.filter((f) => f.required).length).toBeLessThanOrEqual(5);
    const weights = brief.facts.map((f) => f.salience);
    expect([...weights].sort((a, b) => b - a)).toEqual(weights);
  });

  it('donne pour chaque retour cité une citation exacte, dans les mots du client', () => {
    expect(brief.evidence.length).toBeGreaterThan(10);
    for (const card of brief.evidence) {
      if (card.quote === null) continue;
      const feedback = input.feedbacks.find((f) => f.id === card.feedbackId);
      const original = unmaskText(feedback?.maskedText ?? '', feedback?.masking.entities ?? []);
      expect(original).toContain(card.quote);
    }
  });

  it('résume en chiffres de code : retours, tendance, comptes à risque, ventes bloquées, cycle', () => {
    expect(brief.summary.map((c) => plain(c.label))).toEqual([
      '15 retours en 7 jours',
      '1 tendance émergente',
      '4 comptes à risque',
      '361 536 € de ventes bloquées',
      'Cycle demandé à 194 % en Must et Should',
    ]);
  });

  it('rend les mêmes faits, au caractère près, pour le même état (le rejeu en dépend)', () => {
    const again = computeBrief(fixtureState({ live: false }));
    expect(renderFacts(again.facts, input.workspace.demoToday)).toBe(
      renderFacts(brief.facts, input.workspace.demoToday),
    );
  });
});

describe('les faits du brief après le courrier du jour', () => {
  const input = fixtureState({ live: true });
  const brief = computeBrief(input);

  it('prend la photo « Avant le courrier du jour » comme référence et compte les 5 arrivées', () => {
    expect(brief.reference.baseline?.label).toBe('Avant le courrier du jour');
    expect(brief.reference.window.kind).toBe('photo');
    expect(brief.reference.window.feedbackIds).toEqual([
      'FB-0094',
      'FB-0093',
      'FB-0092',
      'FB-0091',
      'FB-0090',
    ]);
    const retours = fact(brief.facts, 'retours');
    expect(retours.required).toBe(true);
    expect(text(retours)).toContain(
      '5 retours depuis la photo « Avant le courrier du jour » : 1 mail, 2 tickets, 1 commentaire in-app et 1 note commerciale',
    );
    expect(text(retours)).toContain('Nouveau besoin depuis la photo : « Planifier le matériel');
  });

  it('met en tête le risque nouveau chez Ardanel', () => {
    const risks = brief.facts.filter((f) => f.kind === 'risque');
    expect(risks[0]?.id).toBe('risque:ACC-001');
    expect(risks[0]?.isNew).toBe(true);
    expect(risks[0]?.required).toBe(true);
    expect(text(risks[0] as BriefFact)).toContain('(nouveau depuis la photo)');
    expect(text(risks[0] as BriefFact)).toContain('Extension de 120 sièges prévue en janvier 2027');
  });

  it('fait monter les ventes bloquées par le SSO à 577 536 € avec Navéo', () => {
    const sso = fact(brief.facts, 'ventes:JAL-134');
    expect(text(sso)).toContain('4 prospects bloqués, 577 536 € d’ARR potentiel');
    expect(text(sso)).toContain('Nouveau depuis la photo : Navéo Logistique (prospect)');
    expect(sso.isNew).toBe(true);
  });

  it('explique les mouvements par le diff d’Arbitrer', () => {
    const moves = fact(brief.facts, 'mouvements');
    const t = text(moves);
    expect(t).toContain('comparé à la photo « Avant le courrier du jour »');
    expect(t).toContain(
      '« Planifier le matériel (nacelles, échafaudages) comme une ressource » (N-020) : nouveau',
    );
    expect(t).toContain('ARR potentiel 332 736 € → 577 536 €');
    expect(t).toContain('+1 retour : FB-0090 (mail, Groupe Ardanel)');
    expect(brief.reference.moves.length).toBeGreaterThan(3);
  });

  it('cite le résumé de l’analyse du dernier signal, jamais celui d’une injection', () => {
    const ardanel = fact(brief.facts, 'risque:ACC-001');
    expect(text(ardanel)).toContain('Résumé de ce dernier signal par l’analyse (IA, FB-0090)');
    const injected = input.analyses.find((a) => a.feedbackId === 'FB-0094');
    expect(injected?.summary).toBeTruthy();
    const rendered = renderFacts(brief.facts, input.workspace.demoToday);
    expect(rendered).not.toContain(`(IA, FB-0094)`);
    expect(rendered).not.toContain(injected?.summary ?? '???');
  });

  it('marque la nouvelle injection comme nouvelle, sans effet', () => {
    const injections = fact(brief.facts, 'injections');
    expect(injections.evidence.feedbackIds).toEqual(['FB-0052', 'FB-0094']);
    expect(injections.isNew).toBe(true);
    expect(text(injections)).toContain('FB-0094 (ticket, Horizon Syndic');
    expect(text(injections)).toContain('jamais dans l’urgence');
  });

  it('dit ce qui a changé par rapport aux faits du matin', () => {
    const morning = computeBrief(fixtureState({ live: false }));
    const changes = factChanges(morning.facts, brief.facts);
    expect(changes).toContain('nouveau : Compte à risque : Groupe Ardanel');
    expect(changes.some((c) => c.startsWith('nouveau : Ce qui a bougé'))).toBe(true);
    expect(changes.some((c) => c.startsWith('modifié : Ventes bloquées : SSO'))).toBe(true);
  });
});

describe('la photo de référence et le coût du jour', () => {
  it('ignore une photo identique à l’état courant : rien n’a bougé, fenêtre de 7 jours', () => {
    const brief = computeBrief(fixtureState({ live: false, photo: 'matin' }));
    expect(brief.reference.baseline?.label).toBe('Matin');
    expect(brief.reference.moves).toEqual([]);
    expect(brief.reference.window.kind).toBe('days');
    const moves = fact(brief.facts, 'mouvements');
    expect(plain(moves.lines[0] ?? '')).toContain('aucun mouvement');
    expect(moves.salience).toBeLessThan(13);
  });

  it('remonte à la photo d’avant quand la dernière photo a été prise après l’import', () => {
    const input = fixtureState({ live: true });
    const live = computeBrief(input);
    const after = {
      ...(input.prioritization.snapshots[0] as (typeof input.prioritization.snapshots)[number]),
      id: 'P-002',
      label: 'Après le courrier du jour',
      takenAt: '2026-11-27T11:30:00+01:00',
      rows: live.ranking.items.map((i) => i.row),
    };
    const brief = computeBrief({
      ...input,
      prioritization: {
        ...input.prioritization,
        snapshots: [...input.prioritization.snapshots, after],
      },
    });
    expect(brief.reference.baseline?.label).toBe('Avant le courrier du jour');
    expect(brief.reference.window.kind).toBe('photo');
    expect(brief.reference.moves.length).toBe(live.reference.moves.length);
  });

  it('compte le coût des appels du jour de Paris, rejoués à part', () => {
    const entry = (at: string, costUsd: number, replayed: boolean): LedgerEntry => ({
      id: at,
      at,
      callId: at,
      task: 'daily_brief',
      provider: 'anthropic',
      model: 'claude-opus-5-5',
      requestedModel: 'claude-opus-5-5',
      attempt: 1,
      fallback: false,
      replayed,
      tokens: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
      costUsd,
      durationMs: 10,
      outcome: 'ok',
      error: null,
      fingerprint: null,
    });
    const brief = computeBrief({
      ...fixtureState({ live: false }),
      now: FIXTURE_NOW,
      ledger: [
        entry('2026-11-26T22:59:00Z', 1, false),
        entry('2026-11-26T23:30:00Z', 0.25, false),
        entry('2026-11-27T09:00:00Z', 0, true),
      ],
    });
    expect(brief.costToday).toEqual({ usd: 0.25, calls: 2, replayed: 1 });
    expect(plain(fact(brief.facts, 'cout').lines[0] ?? '')).toBe(
      'Appels au modèle aujourd’hui : 0,2500 $ (2 appels, dont 1 rejoué).',
    );
  });

  it('ne trouve rien à dire tant qu’aucun retour n’est analysé', () => {
    const input = fixtureState({ live: false });
    const brief = computeBrief({ ...input, analyses: [] });
    expect(brief.empty).toBe(true);
    expect(fact(brief.facts, 'analyse').lines[0]).toMatch(
      /^89 retours ne sont pas encore analysés/,
    );
  });
});
