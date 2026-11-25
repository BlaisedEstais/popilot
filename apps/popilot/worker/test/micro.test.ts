/**
 * Les micro-corrections du 25/11 (chantier « micro », `docs/journal/2026-11-25-v2-micro.md`), côté
 * Worker : « Enregistrer » sans rien changer ne marque pas le brouillon « Retouché par vous » ; le
 * texte « Ce qui arrive » écrit bien « 1 920 € » (une espace ordinaire : c'est l'écran qui la
 * rendait presque invisible, corrigé dans `unbreakable` et `formatEur`). S1 joué avec l'oracle,
 * aucun appel au modèle.
 */

import { describe, expect, it, vi } from 'vitest';
import type { ReviewRecord } from '../src/orchestration/records.ts';
import { editDraft } from '../src/orchestration/review.ts';
import { oracleAi } from './oracle-ai.ts';
import { testWorld } from './orchestration-harness.ts';

vi.setConfig({ testTimeout: 120_000 });

describe('S1 : « Ce qui arrive » et « Enregistrer »', () => {
  it('écrit « 1 920 € » et ne marque un brouillon retouché qu’après un changement', async () => {
    const w = testWorld(oracleAi());
    await w.play('S1');
    const groups = w.o.store.list<ReviewRecord>('v2.review');
    const explanations = groups.map((g) => g.explanation).join('\n');
    expect(explanations).toContain('Ateliers Berthelot (Pro, 1 920 €');
    expect(explanations).not.toMatch(/\d{4,}\s€/);

    const draft = groups
      .flatMap((g) => g.items)
      .find((i) => i.kind === 'draft' && !i.draft.auto && !i.validated);
    if (draft?.kind !== 'draft') throw new Error('aucun brouillon à valider');
    const find = () =>
      w.o.store
        .list<ReviewRecord>('v2.review')
        .flatMap((g) => g.items)
        .find((i) => i.id === draft.id);
    const before = w.o.store.list<ReviewRecord>('v2.review').find((g) => g.items.includes(draft));

    // The same text saved: nothing changes, not even the group's « mis à jour ».
    editDraft(w.o, draft.id, draft.draft.subject, draft.draft.body);
    const same = find();
    expect(same?.kind === 'draft' && same.draft.edited).toBe(false);
    const after = w.o.store.list<ReviewRecord>('v2.review').find((g) => g.id === before?.id);
    expect(after?.updatedAt).toBe(before?.updatedAt);

    // A real change marks it; saving the same text again keeps the mark.
    editDraft(w.o, draft.id, `${draft.draft.subject} (relu)`, draft.draft.body);
    const changed = find();
    expect(changed?.kind === 'draft' && changed.draft.edited).toBe(true);
    if (changed?.kind !== 'draft') throw new Error('brouillon perdu');
    editDraft(w.o, draft.id, changed.draft.subject, changed.draft.body);
    const kept = find();
    expect(kept?.kind === 'draft' && kept.draft.edited).toBe(true);
    w.sql.close();
  });
});
