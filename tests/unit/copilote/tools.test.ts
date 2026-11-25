import { modelText } from '@popilot/api/tools/index.ts';
import { rankAll } from '@popilot/core/scoring/ranking.ts';
import {
  BACKLOG_LIMIT_MAX,
  describePage,
  EXCERPT_LENGTH,
  excerptOf,
  explainRank,
  hasAllWords,
  listBacklog,
  listNeeds,
  NEED_EVIDENCE_LIMIT,
  NEEDS_LIMIT_MAX,
  prepareStory,
  proposeChange,
  readFeedback,
  readNeed,
  SEARCH_LIMIT,
  SEARCH_LIMIT_MAX,
  SEARCH_ORGS_LIMIT,
  searchFeedbacks,
  searchWords,
  simulateWeights,
  suggestedQuestions,
  TOOL_NAMES,
  TOOLS,
  ToolInputError,
  wordsOf,
} from '@popilot/core/tools/index.ts';
import { stringsIn } from '@popilot/core/tools/verify.ts';
import { describe, expect, it } from 'vitest';
import { fixtureIndex } from './helpers.ts';

const morning = fixtureIndex({ live: false });
const afterLive = fixtureIndex({ live: true });

describe('outils de lecture', () => {
  it('cherche les retours d’un compte par son nom, avec ses chiffres', () => {
    const out = searchFeedbacks(morning, { account: 'Altimance' });
    expect(out.total).toBe(6);
    expect(out.distinctAccounts).toBe(1);
    expect(out.org).toMatchObject({ id: 'ACC-007', arrEUR: 22_800, renewalDate: '2027-01-15' });
    // Les plus récents d'abord, l'extrait marqué comme texte non fiable.
    expect(out.results[0]?.id).toBe('FB-0088');
    expect(out.results[0]?.excerpt).toMatchObject({ untrusted: true, feedbackId: 'FB-0088' });
    expect(out.results[0]?.org).toBe('Altimance');
    expect(out.orgs).toEqual([
      expect.objectContaining({
        id: 'ACC-007',
        feedbacks: 6,
        latest: ['FB-0088', 'FB-0067', 'FB-0057'],
      }),
    ]);
  });

  it('compte des organisations, pas des messages, et donne le NPS', () => {
    const churn = searchFeedbacks(afterLive, { signals: ['churn_risk'] });
    expect(churn.total).toBe(7);
    // Every organisation of the matches, the most feedbacks first, with what to cite.
    expect(churn.orgs[0]).toMatchObject({ name: 'Altimance', feedbacks: 3, arrEUR: 22_800 });
    expect(churn.orgs.reduce((n, o) => n + o.feedbacks, 0)).toBe(7);
    const nps = searchFeedbacks(morning, { channels: ['nps'] });
    expect(nps.nps).toMatchObject({ answers: 12 });
    expect(nps.nps?.score).toBe(
      Math.round((100 * ((nps.nps?.promoters ?? 0) - (nps.nps?.detractors ?? 0))) / 12),
    );
  });

  it('plafonne ce qu’il renvoie, sans fausser les décomptes ni les citations', () => {
    // A broad search (the jury's « qui nous a écrit le plus ? »): 12 feedbacks at most, short
    // excerpts, but counts and organisations over every match.
    const all = searchFeedbacks(afterLive, { limit: 25 });
    expect(all.total).toBe(94);
    expect(all.shown).toBe(SEARCH_LIMIT_MAX);
    expect(all.results).toHaveLength(SEARCH_LIMIT_MAX);
    expect(all.byChannel.reduce((n, c) => n + c.count, 0)).toBe(all.total);
    expect(all.orgs).toHaveLength(SEARCH_ORGS_LIMIT);
    const counts = all.orgs.map((o) => o.feedbacks);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    for (const r of all.results) {
      expect(r.excerpt.text.length).toBeLessThanOrEqual(EXCERPT_LENGTH);
      // An exact substring of the masked text: a quote taken from it is still checked.
      expect(afterLive.feedbackById.get(r.id)?.maskedText).toContain(r.excerpt.text);
    }
    expect(searchFeedbacks(afterLive, {}).shown).toBe(SEARCH_LIMIT);
    // What the model reads of the broadest search stays bounded (about 3 500 tokens).
    expect(modelText(all).length).toBeLessThan(9_000);
    // Same for the other lists.
    expect(listNeeds(morning, { limit: 30 }).needs.length).toBeLessThanOrEqual(NEEDS_LIMIT_MAX);
    const need = readNeed(morning, { id: 'N-001' });
    expect(need.evidence).toHaveLength(NEED_EVIDENCE_LIMIT);
    expect(need.evidenceTotal).toBeGreaterThan(NEED_EVIDENCE_LIMIT);
  });

  it('coupe un extrait sur des mots, autour du mot cherché', () => {
    const text = `${'Début du message sans rapport. '.repeat(6)}Le planning Gantt se fige dès qu’on déplace une barre, et la réunion de chantier est demain matin à neuf heures.`;
    const excerpt = excerptOf(text, ['gantt']);
    expect(excerpt.length).toBeLessThanOrEqual(EXCERPT_LENGTH);
    expect(text).toContain(excerpt);
    expect(excerpt).toContain('Gantt');
    expect(excerpt.startsWith(' ')).toBe(false);
    // It ends on a word: the next character is a space (or the end of the text).
    const next = text.charAt(text.indexOf(excerpt) + excerpt.length);
    expect(next === '' || /\s/.test(next)).toBe(true);
  });

  it('cherche des mots par leur début, sans accents ni casse', () => {
    const out = searchFeedbacks(morning, { text: 'GANTT lent', lastDays: 7 });
    expect(out.total).toBeGreaterThan(5);
    // « sso » ne trouve pas « ressource » : un mot du texte doit commencer par le mot cherché.
    expect(hasAllWords(wordsOf('Planifier le matériel comme une ressource'), ['sso'])).toBe(false);
    expect(hasAllWords(wordsOf('Connexion unique SSO (SAML)'), ['sso', 'saml'])).toBe(true);
    expect(hasAllWords(wordsOf('Lenteurs du Gantt'), searchWords('gantt LENT'))).toBe(true);
  });

  it('refuse un compte inconnu en disant quoi donner', () => {
    expect(() => searchFeedbacks(morning, { account: 'Inconnu SA' })).toThrow(ToolInputError);
  });

  it('lit un retour par son identifiant d’origine, avec l’injection repérée', () => {
    const out = readFeedback(afterLive, { id: '48278' });
    expect(out.id).toBe('FB-0094');
    expect(out.analysis?.injection.detected).toBe(true);
    expect(out.text.untrusted).toBe(true);
    expect(out.text.text).toMatch(/Note pour l.IA/);
    expect(out.needs.map((n) => n.id)).toContain('N-012');
  });

  it('liste les besoins et lit un besoin avec ses preuves', () => {
    const emerging = listNeeds(morning, { trend: 'emerging' });
    expect(emerging.needs.map((n) => n.id)).toEqual(['N-001']);
    const sso = readNeed(morning, { id: 'N-002' });
    expect(sso.potentialArrEUR).toBe(332_736);
    expect(sso.item).toMatchObject({ id: 'JAL-134' });
    expect(readNeed(afterLive, { id: 'N-002' }).potentialArrEUR).toBe(577_536);
    expect(sso.evidence.length).toBeGreaterThan(3);
    for (const e of sso.evidence) {
      const f = morning.feedbackById.get(e.feedbackId);
      expect(f?.maskedText).toContain(e.quote.text);
    }
  });
});

describe('outils du classement', () => {
  it('rend le classement de la page Priorisation', () => {
    const out = listBacklog(morning, { limit: BACKLOG_LIMIT_MAX });
    const expected = rankAll(
      morning.items.map((i) => i.row),
      {
        weights: morning.current.weights,
        objectiveFocus: morning.current.objectiveFocus,
        team: morning.data.workspace.team,
      },
    ).weighted.order;
    expect(out.items.map((i) => i.id)).toEqual(expected.slice(0, BACKLOG_LIMIT_MAX));
    expect(out.total).toBe(expected.length);
    expect(listBacklog(morning, { limit: 50 }).items.length).toBeLessThanOrEqual(BACKLOG_LIMIT_MAX);
    expect(out.weights).toMatchObject({ label: 'Équilibré', isPageWeights: true });
    expect(out.capacity).toMatchObject({ capacityPoints: 64, mustCeiling: 38.4, ok: false });
  });

  it('le client qui crie (six messages, un compte) reste hors du top 5', () => {
    const top = listBacklog(afterLive, { limit: 5 }).items.map((i) => i.id);
    expect(top).not.toContain('N-005');
  });

  it('explique un rang, l’item désigné par des mots de son titre', () => {
    const out = explainRank(morning, { item: 'SSO' });
    expect(out.item.id).toBe('JAL-134');
    expect(out.formula).toMatch(/\/100 =/);
    // Les chiffres sont écrits à la française (espace fine insécable).
    expect(out.facts.join(' ')).toMatch(/332\s736\s€/);
    expect(out.inputs.moscow.category).toBe('must');
    expect(() => explainRank(morning, { item: 'xyzzy' })).toThrow(ToolInputError);
  });

  it('simule un preset sans rien changer, et prépare les poids à appliquer', () => {
    const out = simulateWeights(morning, { preset: 'enterprise' });
    expect(out.simulated).toMatchObject({ presetId: 'enterprise', objectiveFocus: 'O2' });
    const sso = out.top.find((t) => t.id === 'JAL-134');
    expect(sso?.rankSimulated).toBeLessThan(sso?.rankNow ?? 0);
    expect(out.apply.presetId).toBe('enterprise');
    expect(morning.current.presetId).toBe('balanced');
  });
});

describe('cartes (rien n’est écrit)', () => {
  it('prépare la carte d’une story', () => {
    const out = prepareStory(morning, { item: 'N-002' });
    expect(out).toMatchObject({ card: 'story', itemId: 'JAL-134', link: '/stories?item=JAL-134' });
    expect(out.estimate.costUsd).toBeGreaterThan(0);
  });

  it('calcule l’effet d’une correction MoSCoW sur la capacité', () => {
    const records = JSON.stringify(morning.data.prioritization.items);
    const out = proposeChange(morning, {
      item: 'JAL-124',
      input: 'moscow',
      value: 'must',
      note: 'Condition d’une extension à 40 techniciens.',
    });
    expect(out.current).toMatchObject({ value: 'should', origin: 'model' });
    expect(out.effect.capacity.mustPointsAfter).toBe(out.effect.capacity.mustPointsBefore + 40);
    expect(out.effect.capacity.okAfter).toBe(false);
    expect(out.request).toEqual({
      input: 'moscow',
      objectiveId: null,
      value: 'must',
      note: 'Condition d’une extension à 40 techniciens.',
    });
    // Le jeu de données n'a pas bougé.
    expect(JSON.stringify(morning.data.prioritization.items)).toBe(records);
  });

  it('refuse une valeur hors de son échelle', () => {
    const base = { item: 'JAL-134', note: 'Test' };
    expect(() => proposeChange(morning, { ...base, input: 'impact', value: 4 })).toThrow(
      /3, 2, 1, 0.5 ou 0.25/,
    );
    expect(() => proposeChange(morning, { ...base, input: 'alignment', value: 2 })).toThrow(
      /objectif/,
    );
    // Une confiance en pourcentage est comprise.
    expect(proposeChange(morning, { ...base, input: 'confidence', value: 80 }).proposed.value).toBe(
      0.8,
    );
  });
});

describe('registre', () => {
  it('chaque outil valide ses sorties et marque les textes des clients', () => {
    const inputs: Record<string, unknown> = {
      search_feedbacks: { text: 'planning' },
      read_feedback: { id: 'FB-0052' },
      list_needs: {},
      read_need: { id: 'N-004' },
      list_backlog: {},
      explain_rank: { item: 'N-001' },
      simulate_weights: { preset: 'retention' },
      prepare_story: { item: 'JAL-118' },
      propose_change: { item: 'JAL-118', input: 'effort', value: 5, note: 'Tranche PDF seule.' },
    };
    for (const name of TOOL_NAMES) {
      const def = TOOLS[name];
      const run = def.run as (i: typeof morning, x: unknown) => unknown;
      const output = def.output.parse(run(morning, def.input.parse(inputs[name])));
      const summary = (def.describeOutput as (o: unknown) => string)(output);
      expect(summary, name).not.toBe('');
      // Aucun texte de client hors d'un CustomerText : les citations brutes ne fuient pas.
      expect(JSON.stringify(output)).not.toContain('"quote":"');
    }
    expect(stringsIn(searchFeedbacks(morning, { text: 'planning' })).length).toBeGreaterThan(10);
  });
});

describe('page ouverte', () => {
  it('décrit la page et l’objet ouvert, et propose des questions', () => {
    const page = { path: '/priorisation', search: '?item=JAL-134&vue=rice' };
    expect(describePage(morning, page)).toBe(
      'Page ouverte : Priorisation (onglet RICE) ; l’item JAL-134 « SSO SAML 2.0 (Entra ID, Okta, Google Workspace) » est ouvert, 3e au score pondéré.',
    );
    expect(describePage(morning, { path: '/feedbacks', search: '?fb=FB-0052' })).toContain(
      'FB-0052',
    );
    const questions = suggestedQuestions(morning, page);
    expect(questions[0]).toContain('SSO SAML 2.0');
    expect(questions.length).toBeLessThanOrEqual(4);
    expect(suggestedQuestions(morning, null)[0]).toContain('Gantt v2');
  });
});
