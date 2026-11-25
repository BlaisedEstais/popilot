import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { structuredOutputProblems } from '@popilot/ai/schema-check.ts';
import { StoryPointsSchema } from '@popilot/core/common.ts';
import { FeedbackAnalysisDraftSchema, FeedbackSchema } from '@popilot/core/feedback.ts';
import { checkGroundTruthAgainstWorkspace, GroundTruthSchema } from '@popilot/core/ground-truth.ts';
import { RiceInputsSchema } from '@popilot/core/prioritization.ts';
import { WorkspaceSchema } from '@popilot/core/workspace.ts';
import { describe, expect, it } from 'vitest';

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));
const fixtureDir = path.resolve('tests/fixtures/demo');
const demoDir = path.resolve('data/demo');

const workspace = () =>
  structuredClone(readJson(path.join(fixtureDir, 'workspace.json'))) as Record<string, unknown> & {
    backlog: Array<Record<string, unknown>>;
    accounts: Array<Record<string, unknown>>;
  };
const groundTruth = () =>
  structuredClone(readJson(path.join(fixtureDir, 'verite-terrain.json'))) as Record<
    string,
    unknown
  > & {
    items: Array<Record<string, unknown>>;
  };

describe('le jeu factice respecte le contrat', () => {
  it('workspace.json et verite-terrain.json passent leurs schémas et sont cohérents', () => {
    const ws = WorkspaceSchema.parse(workspace());
    const gt = GroundTruthSchema.parse(groundTruth());
    expect(checkGroundTruthAgainstWorkspace(gt, ws)).toEqual([]);
  });
});

describe.skipIf(!existsSync(path.join(demoDir, 'workspace.json')))(
  'le jeu de démo (data/demo) respecte le contrat',
  () => {
    it('workspace.json et verite-terrain.json passent leurs schémas et sont cohérents', () => {
      const ws = WorkspaceSchema.parse(readJson(path.join(demoDir, 'workspace.json')));
      const gt = GroundTruthSchema.parse(readJson(path.join(demoDir, 'verite-terrain.json')));
      expect(checkGroundTruthAgainstWorkspace(gt, ws)).toEqual([]);
    });
  },
);

describe('un workspace invalide échoue', () => {
  const problems = (value: unknown) => {
    const parsed = WorkspaceSchema.safeParse(value);
    return parsed.success ? [] : parsed.error.issues.map((i) => i.message);
  };

  it('des points hors de la suite de Fibonacci', () => {
    const ws = workspace();
    (ws.backlog[2] as Record<string, unknown>).storyPoints = 4;
    expect(problems(ws).length).toBeGreaterThan(0);
  });

  it('un champ que le contrat ne connaît pas', () => {
    expect(problems({ ...workspace(), extra: true }).length).toBeGreaterThan(0);
  });

  it('une zone produit inconnue, un id en double, une référence non livrée', () => {
    const ws = workspace();
    (ws.backlog[0] as Record<string, unknown>).area = 'inconnue';
    ws.accounts.push({ ...(ws.accounts[0] as Record<string, unknown>) });
    (ws.backlog[1] as Record<string, unknown>).status = 'ready';
    const found = problems(ws).join(' | ');
    expect(found).toContain('zone inconnue : inconnue');
    expect(found).toContain('id en double : ACC-001');
    expect(found).toContain('JAL-102 : une story de référence est livrée (done) et estimée');
  });

  it('une date sans fuseau ou mal formée', () => {
    expect(problems({ ...workspace(), demoToday: '27/11/2026' }).length).toBeGreaterThan(0);
  });
});

describe('une vérité terrain invalide échoue', () => {
  it('un besoin inconnu, un item annoté deux fois', () => {
    const gt = groundTruth();
    (gt.items[0] as Record<string, unknown>).needIds = ['GT-99'];
    gt.items.push({ ...(gt.items[1] as Record<string, unknown>) });
    const parsed = GroundTruthSchema.safeParse(gt);
    expect(parsed.success).toBe(false);
    const messages = parsed.success ? '' : parsed.error.issues.map((i) => i.message).join(' | ');
    expect(messages).toContain('besoin inconnu : GT-99');
    expect(messages).toContain('item annoté deux fois : ticket:48213');
  });

  it('un compte qui n’existe pas dans le workspace', () => {
    const gt = groundTruth();
    (gt.items[0] as Record<string, unknown>).accountId = 'ACC-999';
    const issues = checkGroundTruthAgainstWorkspace(
      GroundTruthSchema.parse(gt),
      WorkspaceSchema.parse(workspace()),
    );
    expect(issues).toEqual([{ path: 'items[0].accountId', message: 'compte inconnu : ACC-999' }]);
  });
});

describe('schémas du domaine', () => {
  it('un feedback se distingue par son canal', () => {
    const feedback = FeedbackSchema.parse({
      id: 'FB-0001',
      channel: 'nps',
      sourceId: 'nps-0001',
      receivedAt: '2026-11-22T11:00:00+01:00',
      live: false,
      author: { name: null, email: 'anna@studio-lune.example', role: 'customer' },
      accountId: 'ACC-003',
      prospectId: null,
      accountMatch: 'explicit',
      text: 'Great tool',
      maskedText: 'Great tool',
      meta: { score: 7 },
    });
    expect(feedback.channel === 'nps' && feedback.meta.score).toBe(7);
    expect(FeedbackSchema.safeParse({ ...feedback, channel: 'email' }).success).toBe(false);
  });

  it('les points et la provenance des valeurs RICE', () => {
    expect(StoryPointsSchema.safeParse(8).success).toBe(true);
    expect(StoryPointsSchema.safeParse(4).success).toBe(false);
    const value = (v: number) => ({
      value: v,
      origin: 'computed',
      rationale: 'règle',
      evidence: [],
      proposed: null,
    });
    expect(
      RiceInputsSchema.safeParse({
        reach: value(4),
        reachUsers: 120,
        impact: value(2),
        confidence: value(0.8),
        effort: value(5),
      }).success,
    ).toBe(true);
    expect(
      RiceInputsSchema.safeParse({
        reach: value(4),
        reachUsers: 120,
        impact: value(1.5),
        confidence: value(0.8),
        effort: value(5),
      }).success,
    ).toBe(false);
  });

  it('le brouillon d’analyse convient aux sorties structurées des deux fournisseurs', () => {
    expect(structuredOutputProblems(FeedbackAnalysisDraftSchema)).toEqual([]);
  });
});
