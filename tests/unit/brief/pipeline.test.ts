import { AiError } from '@popilot/ai/errors.ts';
import { briefMaterial, failureText, writeBrief } from '@popilot/ai/pipelines/brief/generate.ts';
import { briefDraftSchema, briefVocabulary } from '@popilot/ai/pipelines/brief/schema.ts';
import { structuredOutputProblems } from '@popilot/ai/schema-check.ts';
import type { BriefDraft } from '@popilot/core/brief/check.ts';
import { computeBrief } from '@popilot/core/brief/facts.ts';
import { templateDraft } from '@popilot/core/brief/template.ts';
import { describe, expect, it } from 'vitest';
import { fixtureState } from '../../fixtures/brief/etats.ts';
import { answers, billingError, createTestAi, jsonResult } from '../../helpers/ai.ts';

const input = fixtureState({ live: true });
const { facts } = computeBrief(input);
const request = { workspace: input.workspace, facts };
const options = {
  id: 'B-001',
  trigger: 'manual' as const,
  now: () => new Date('2026-11-27T10:00:00Z'),
};

/** A draft the model could write: the template, reworded. */
function modelDraft(): BriefDraft {
  const d = structuredClone(templateDraft(facts));
  (d.points[0] as BriefDraft['points'][number]).title = 'Le Gantt v2 reste en tête';
  return d;
}

describe('la rédaction du brief (daily_brief)', () => {
  it('donne au modèle un schéma conforme aux sorties structurées, aux identifiants énumérés', () => {
    const schema = briefDraftSchema(facts);
    expect(structuredOutputProblems(schema)).toEqual([]);
    const vocabulary = briefVocabulary(facts);
    expect(vocabulary.factIds).not.toContain('cout');
    expect(vocabulary.evidenceIds).toEqual(expect.arrayContaining(['FB-0090', 'N-001', 'JAL-134']));
    expect(vocabulary.linkIds).toEqual(expect.arrayContaining(['vue:mouvements', 'item:JAL-134']));
    expect(schema.safeParse({ ...modelDraft(), points: [] }).success).toBe(false);
  });

  it('écrit des prompts stables, sans date réelle ni texte de client', () => {
    const a = briefMaterial(request);
    const b = briefMaterial({
      ...request,
      facts: computeBrief(fixtureState({ live: true })).facts,
    });
    expect(b.prompt).toBe(a.prompt);
    expect(b.factsKey).toBe(a.factsKey);
    expect(a.prompt).toContain('Brief du vendredi 27 novembre 2026');
    expect(`${a.instructions}${a.prompt}`).not.toMatch(/20\d\d-\d\d-\d\dT/);
    for (const f of input.feedbacks.filter((x) => x.live))
      expect(a.prompt).not.toContain(f.maskedText.slice(0, 60));
  });

  it('garde la rédaction du modèle quand elle passe les contrôles du premier coup', async () => {
    const t = createTestAi({ anthropic: answers(jsonResult(modelDraft())) });
    const { brief, meta } = await writeBrief(t.ai, request, options);
    expect(brief.source).toBe('ai');
    expect(brief.failure).toBeNull();
    expect(brief.verification.repairs).toEqual([]);
    expect(brief.verification.figures).toBeGreaterThan(10);
    expect(brief.points[0]?.title).toBe('Le Gantt v2 reste en tête');
    expect(brief.points.every((p) => p.link.href.startsWith('/'))).toBe(true);
    expect(meta?.task).toBe('daily_brief');
    expect(brief.ai?.callId).toBe(meta?.callId);
    expect(brief.factsKey).toBe(briefMaterial(request).factsKey);
  });

  it('renvoie au modèle les problèmes trouvés par le code, et garde la version corrigée', async () => {
    const wrong = modelDraft();
    (wrong.points[1] as BriefDraft['points'][number]).text = 'Le SSO bloque 999 999 €.';
    const t = createTestAi({ anthropic: answers(jsonResult(wrong), jsonResult(modelDraft())) });
    const { brief } = await writeBrief(t.ai, request, options);
    expect(brief.source).toBe('ai');
    expect(brief.verification.repairs.join(' ')).toContain('« 999 999 € »');
    expect(t.ledger.entries).toHaveLength(2);
  });

  it('passe au gabarit quand la rédaction échoue deux fois aux contrôles', async () => {
    const wrong = modelDraft();
    (wrong.decisions[0] as BriefDraft['decisions'][number]).stakes = 'JAL-999 coûte 12 345 €.';
    const t = createTestAi({ anthropic: answers(jsonResult(wrong)) });
    const { brief, meta } = await writeBrief(t.ai, request, options);
    expect(meta).toBeNull();
    expect(brief.source).toBe('template');
    expect(brief.failure).toContain('n’a pas passé les contrôles du code');
    expect(brief.points.length).toBeGreaterThanOrEqual(3);
  });

  it('passe au gabarit quand les crédits sont épuisés, et le dit', async () => {
    const t = createTestAi({ anthropic: answers(billingError()) });
    const { brief } = await writeBrief(t.ai, request, options);
    expect(brief.source).toBe('template');
    expect(brief.failure).toMatch(/crédit|402|épuisé/i);
  });

  it('passe au gabarit en rejeu quand aucune réponse n’est enregistrée pour ces faits', async () => {
    const t = createTestAi({ mode: 'replay', anthropic: answers(jsonResult(modelDraft())) });
    const { brief } = await writeBrief(t.ai, request, options);
    expect(brief.source).toBe('template');
    expect(brief.failure).toBe('Mode rejeu : aucune réponse enregistrée pour ces faits.');
  });

  it('rejoue en mode rejeu la réponse enregistrée pour les mêmes faits', async () => {
    const recorder = createTestAi({ mode: 'record', anthropic: answers(jsonResult(modelDraft())) });
    await writeBrief(recorder.ai, request, options);
    const player = createTestAi({ mode: 'replay', replayDir: recorder.cassettes.dir });
    const { brief, meta } = await writeBrief(player.ai, request, options);
    expect(brief.source).toBe('ai');
    expect(meta?.replayed).toBe(true);
    expect(meta?.costUsd).toBe(0);
  });

  it('écrit en français pourquoi le gabarit remplace le modèle', () => {
    expect(
      failureText(
        new AiError('timeout', 'Anthropic : pas de réponse dans le délai.', {
          task: 'daily_brief',
        }),
      ),
    ).toBe('Anthropic : pas de réponse dans le délai.');
    expect(failureText(new Error('boom'))).toBe('Erreur inattendue pendant la rédaction : boom.');
  });
});
