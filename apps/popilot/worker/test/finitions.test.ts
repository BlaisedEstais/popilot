/**
 * The finishing touches after the jury's second review (25/11/2026), played with the oracle at 0 $:
 * a neutralized hidden instruction is no stake (N2), « à regarder » says why and is one rule for the
 * badge and the order, a date said in a message counts as a deadline; the dates of the texts the
 * French way (n7); a ticket already being developed is not « au programme » of a cycle that starts
 * on Monday (n9); « Reprendre » takes the refusal's note back (n2); the cockpit's counters (m1).
 */

import { INITIAL_AI_STATE } from '@popilot/ai/provider-state.ts';
import { createProviderModels } from '@popilot/ai/providers.ts';
import { flagKind, ReviewSchema } from '@popilot/popilot-api';
import { popilot } from '@popilot/world-data/popilot';
import { describe, expect, it, vi } from 'vitest';
import { AssetCassettes, createWorkerAi } from '../src/ai/worker-ai.ts';
import { ticketFact } from '../src/orchestration/batch.ts';
import { frenchDates, frenchDatesDeep } from '../src/orchestration/product.ts';
import type { ReviewRecord } from '../src/orchestration/records.ts';
import {
  datesInFact,
  REFUSAL_TAKEN_BACK,
  rejectItem,
  validateItem,
} from '../src/orchestration/review.ts';
import { pipelineEvent, reviewView } from '../src/orchestration/views.ts';
import { repoFiles } from './helpers.ts';
import { oracleAi } from './oracle-ai.ts';
import { testWorld } from './orchestration-harness.ts';

// A scenario played under Node takes 2 to 5 s, more on the shared Mac under load (25/11: 5,2 s).
vi.setConfig({ testTimeout: 60_000 });

/** The recorded answers, as the Worker replays them (`orchestration-replay.test.ts`). */
function replayAi() {
  return createWorkerAi({
    mode: 'replay',
    cassettes: new AssetCassettes(repoFiles()),
    ledger: { append: async () => undefined, readAll: async () => [], monthUsd: async () => 0 },
    state: {
      get: async () => INITIAL_AI_STATE,
      anthropicPausedUntil: async () => null,
      pauseAnthropic: async () => undefined,
      resumeAnthropic: async () => undefined,
    },
    providers: createProviderModels({}),
    spend: {
      reserve: async () => ({ ok: false, message: 'Aucun appel réel dans ce test.' }),
      settle: async () => undefined,
      cancel: async () => undefined,
    },
    openaiMonthlyCapUsd: 0,
    log: () => undefined,
  });
}

describe('« À valider » : une consigne neutralisée n’est pas un enjeu (N2)', () => {
  for (const id of ['S1', 'S3'] as const)
    it(`${id} : seul ce que le PO doit trancher est « à regarder », et la carte dit pourquoi`, async () => {
      const w = testWorld(oracleAi());
      await w.play(id);
      const review = ReviewSchema.parse(reviewView(w.o));
      expect(review.groups.length).toBeGreaterThan(1);
      for (const g of review.groups) {
        const look = g.items.filter((i) => flagKind(i.flag) === 'look');
        // One rule: the badge (elements to look at) and the order (stake.lookAt).
        expect(g.stake?.lookAt).toBe(look.length > 0);
        if (g.stake?.lookAt) expect(g.stake.reason).toMatch(/^À regarder : \S/);
        else expect(g.stake?.reason ?? '').not.toContain('À regarder');
      }
      // A hidden instruction is there, neutralized, and raises nothing.
      const injected = review.groups.filter((g) =>
        g.items.some((i) => flagKind(i.flag) === 'security'),
      );
      expect(injected.length).toBeGreaterThan(0);
      for (const g of injected)
        if (!g.items.some((i) => flagKind(i.flag) === 'look')) {
          expect(g.stake?.lookAt).toBe(false);
          // Below every group whose customers or prospects weigh more.
          const weight = (x: typeof g) => (x.stake?.arrEur ?? 0) + (x.stake?.prospectArrEur ?? 0);
          const rank = review.groups.indexOf(g);
          for (const other of review.groups.slice(rank + 1))
            if (!other.stake?.lookAt) expect(weight(other)).toBeLessThanOrEqual(weight(g));
        }
      w.sql.close();
    });

  it('S1 : la petite demande de Mobiloo (0 €) passe après les clients Enterprise', async () => {
    const w = testWorld(oracleAi());
    await w.play('S1');
    const review = ReviewSchema.parse(reviewView(w.o));
    const titles = review.groups.map((g) => g.title);
    const recurring = titles.findIndex((t) => t.startsWith('Tâches récurrentes'));
    const gantt = titles.findIndex((t) => t.toLowerCase().includes('gantt'));
    expect(recurring).toBeGreaterThan(-1);
    expect(gantt).toBeGreaterThan(-1);
    expect(recurring).toBeGreaterThan(gantt);
    w.sql.close();
  });
});

describe('« À valider » sur les réponses enregistrées de la démo (N2)', () => {
  const order = async (id: 'S1' | 'S3') => {
    const w = testWorld(replayAi());
    await w.play(id);
    const groups = ReviewSchema.parse(reviewView(w.o)).groups;
    w.sql.close();
    return groups;
  };
  it('S1 : Mobiloo (Free, consigne neutralisée) après le Gantt de Néréis et le SSO', async () => {
    const groups = await order('S1');
    const at = (re: RegExp) => groups.findIndex((g) => re.test(g.title));
    expect(at(/^Tâches récurrentes/)).toBeGreaterThan(at(/^Gantt/));
    expect(at(/^Tâches récurrentes/)).toBeGreaterThan(at(/^Connexion unique SSO/));
    expect(groups[0]?.stake?.reason).toMatch(/^À regarder : la priorité de JAL-135 change/);
    const gantt = groups.find((g) => /^Gantt/.test(g.title));
    expect(gantt?.stake?.dueLabel).toContain('lundi');
  });
  it('S3 : Horizon Syndic (Pro, consigne neutralisée) après Navéo et Ardanel', async () => {
    const groups = await order('S3');
    const at = (re: RegExp) => groups.findIndex((g) => re.test(g.title));
    expect(at(/^Modèles de projet/)).toBeGreaterThan(at(/^Connexion unique SSO/));
    expect(at(/^Modèles de projet/)).toBeGreaterThan(at(/^Gantt/));
    expect(groups.find((g) => /^Modèles de projet/.test(g.title))?.stake?.lookAt).toBe(false);
  });
});

describe('les dates dites dans un message (N2 : « revue avec le client lundi »)', () => {
  const at = '2026-11-27T11:02:00+01:00'; // a Friday
  it('lit un jour de la semaine, une date en mots ou en chiffres', () => {
    expect(datesInFact('Revue de planning avec le client lundi.', at)).toEqual(['2026-11-30']);
    expect(
      datesInFact(
        'Engagement écrit sur une date de correction attendu d’ici lundi 30 novembre',
        at,
      ),
    ).toEqual(['2026-11-30', '2026-11-30']);
    expect(datesInFact('Tests DORA du 8 au 15 janvier', at)).toEqual(['2027-01-15']);
    expect(datesInFact('Comité de sélection le 15/01', at)).toEqual(['2027-01-15']);
    expect(datesInFact('Compte rendu à envoyer demain', at)).toEqual(['2026-11-28']);
    expect(datesInFact('1 420 tâches dans le planning', at)).toEqual([]);
  });
  it('une date passée est celle de l’an prochain (hors de la fenêtre de 120 jours)', () => {
    expect(datesInFact('Régression introduite le 17/11', at)).toEqual(['2027-11-17']);
  });
});

describe('les dates des textes rédigés, à la française (n7)', () => {
  it('réécrit 2026-11-26 et 2026.11.26, jamais une valeur de date', () => {
    expect(frenchDates('la mise en production du 2026-11-26 a cassé l’export')).toBe(
      'la mise en production du 26/11/2026 a cassé l’export',
    );
    expect(frenchDates('renouvellement le 2027-06-30.')).toBe('renouvellement le 30/06/2027.');
    expect(frenchDates('la mise en production (2026.11.26) de mercredi')).toBe(
      'la mise en production (26/11/2026) de mercredi',
    );
    expect(frenchDates('2027-06-30')).toBe('2027-06-30');
    expect(frenchDates('2026-11-27T10:58:30+01:00')).toBe('2026-11-27T10:58:30+01:00');
    expect(frenchDates('version 2.0.1 du 24/11, ticket #48280')).toBe(
      'version 2.0.1 du 24/11, ticket #48280',
    );
  });
  it('parcourt une vue entière et laisse ses champs de date', () => {
    expect(
      frenchDatesDeep({
        at: '2026-11-27T11:00:00+01:00',
        renewal: '2027-06-30',
        items: [{ body: 'Renouvellement le 2027-06-30' }],
        n: 3,
        none: null,
      }),
    ).toEqual({
      at: '2026-11-27T11:00:00+01:00',
      renewal: '2027-06-30',
      items: [{ body: 'Renouvellement le 30/06/2027' }],
      n: 3,
      none: null,
    });
  });
  it('S1 : aucun texte d’« À valider » ne garde une date ISO', async () => {
    const w = testWorld(oracleAi());
    await w.play('S1');
    const texts = JSON.stringify(reviewView(w.o).groups.map((g) => [g.explanation, g.items]));
    expect(texts).not.toMatch(/[^\dT:"]20\d\d-\d\d-\d\d[^\dT"]/);
    w.sql.close();
  });
});

describe('ce que les brouillons savent d’un ticket (n9)', () => {
  const ticket = (id: string) => {
    const t = popilot.tickets.find((x) => x.id === id);
    if (!t) throw new Error(id);
    return t;
  };
  it('JAL-157 est commencé : il se poursuit dans le cycle d’hiver, il n’y est pas « au programme »', () => {
    const fact = ticketFact(ticket('JAL-157'));
    expect(fact).toContain('développement déjà commencé');
    expect(fact).toContain('qui commence lundi');
    expect(fact).toContain('V1 « Ouvrir et faire défiler vite les gros plannings » en cours');
    expect(fact).not.toContain('au programme du cycle en cours');
  });
  it('un ticket prêt garde « au programme », « le développement n’a pas commencé »', () => {
    const ready = popilot.tickets.find((t) => t.status === 'ready' && t.horizon === 'short');
    if (!ready) return;
    const fact = ticketFact(ready);
    expect(fact).toContain('le développement n’a pas commencé');
    expect(fact).toContain('au programme du cycle en cours');
  });
});

describe('« Reprendre » après un refus (n2)', () => {
  it('garde le pourquoi du PO, mais sa note ne dit plus que le refus tient', async () => {
    const w = testWorld(oracleAi());
    await w.play('S1');
    const item = w.o.store
      .list<ReviewRecord>('v2.review')
      .flatMap((g) => g.items)
      .find((i) => i.kind === 'ticket' && i.ticketId === 'JAL-147');
    if (!item) throw new Error('JAL-147');
    rejectItem(w.o, item.id, true, 'Pas cette fois.');
    const noted = () =>
      w.o.store
        .list<ReviewRecord>('v2.review')
        .flatMap((g) => g.comments)
        .find((c) => c.itemId === item.id);
    expect(noted()?.followUp?.label).toMatch(/^Refus noté/);
    rejectItem(w.o, item.id, false, null);
    expect(noted()?.body).toBe('Pas cette fois.');
    expect(noted()?.followUp?.label).toBe(REFUSAL_TAKEN_BACK);
    // The same when validating a refused element takes the refusal back.
    rejectItem(w.o, item.id, true, 'Toujours pas.');
    await validateItem(w.o, item.id, true);
    const notes = w.o.store
      .list<ReviewRecord>('v2.review')
      .flatMap((g) => g.comments)
      .filter((c) => c.itemId === item.id);
    expect(notes.every((c) => c.followUp?.label === REFUSAL_TAKEN_BACK)).toBe(true);
    w.sql.close();
  });
});

describe('le cockpit (m1)', () => {
  it('ne dit pas « 0 créé » : seulement ce qui s’est passé', async () => {
    const w = testWorld(oracleAi());
    await w.play('S3');
    const tickets = pipelineEvent(w.o).pipeline.find((p) => p.id === 'tickets');
    expect(tickets?.note ?? '').not.toMatch(/^0 /);
    expect(tickets?.note ?? '').not.toContain(' 0 ');
    w.sql.close();
  });
});
