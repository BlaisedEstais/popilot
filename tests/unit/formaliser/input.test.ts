import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  buildStoryInput,
  listStoryCandidates,
  needsOfItem,
  StoryInputError,
  type StoryVerbatim,
  selectKeyVerbatims,
} from '@popilot/core/stories/input.ts';
import { describe, expect, it } from 'vitest';
import { jeu, sampleStory, storyData } from './factory.ts';

describe('jeu factice du bloc Formaliser', () => {
  it('reprend tels quels les textes de data/demo, et chaque citation est exacte', () => {
    const { feedbacks, analyses } = jeu();
    const raw = [
      ...readdirSync('data/demo/sources/emails').map((f) =>
        readFileSync(path.join('data/demo/sources/emails', f), 'utf8').replaceAll('\r\n', '\n'),
      ),
      ...['tickets.csv', 'commentaires.json', 'nps.csv', 'notes-commerciales.json'].map((f) =>
        readFileSync(path.join('data/demo/sources', f), 'utf8').replaceAll('\r\n', '\n'),
      ),
    ].join('\n');
    // JSON escapes the quotes and line breaks of the comments and notes: compare paragraph by paragraph.
    const unescaped = raw.replaceAll('\\"', '"').replaceAll('""', '"');
    for (const f of feedbacks) {
      for (const paragraph of f.text.split('\n').filter((p) => p.trim().length > 20))
        expect(
          unescaped.includes(paragraph),
          `${f.sourceId} : « ${paragraph.slice(0, 40)}… »`,
        ).toBe(true);
      const analysis = analyses.find((a) => a.feedbackId === f.id);
      for (const r of analysis?.requests ?? [])
        expect(f.maskedText.includes(r.quote), r.id).toBe(true);
    }
    expect(feedbacks).toHaveLength(39);
  });
});

describe('ce que reçoit le rédacteur', () => {
  const data = storyData();

  it('rattache les besoins à un item du backlog, ou prend le besoin lui-même', () => {
    expect(needsOfItem('JAL-134', data.needs).map((n) => n.id)).toEqual(['N-902']);
    expect(needsOfItem('N-901', data.needs).map((n) => n.id)).toEqual(['N-901']);
    expect(needsOfItem('JAL-140', data.needs)).toEqual([]);
    expect(() => buildStoryInput(data, 'JAL-999')).toThrow(StoryInputError);
  });

  it('calcule les chiffres du besoin (régression Gantt v2 : 15 retours, 9 comptes, 2 Enterprise)', () => {
    const input = buildStoryInput(data, 'N-901');
    expect(input.kind).toBe('need');
    expect(input.backlogItem).toBeNull();
    expect(input.area?.id).toBe('gantt');
    expect(input.facts).toMatchObject({
      feedbackCount: 15,
      accountCount: 9,
      prospectCount: 0,
      accountsByPlan: [
        { plan: 'enterprise', count: 2 },
        { plan: 'business', count: 4 },
        { plan: 'pro', count: 3 },
      ],
    });
    expect(input.knownNumbers).toEqual(expect.arrayContaining(['2870', '15', '9', '650']));
  });

  it('SSO : un item du backlog, ses prospects et leur ARR potentiel', () => {
    const input = buildStoryInput(data, 'JAL-134');
    expect(input.kind).toBe('backlog');
    expect(input.backlogItem?.storyPoints).toBe(13);
    expect(input.facts).toMatchObject({
      accountCount: 2,
      prospectCount: 3,
      potentialArrEUR: 332_736,
    });
    // Les retours qui mettent une affaire en jeu viennent d’abord.
    expect(input.verbatims[0]?.signals).toContain('sales_blocker');
  });

  it('choisit un verbatim par compte d’abord, les affaires en jeu puis les plus gros comptes', () => {
    const v = (
      id: string,
      who: string,
      weight: number,
      date: string,
      extra: Partial<StoryVerbatim> = {},
    ): StoryVerbatim => ({
      feedbackId: id,
      quote: `citation ${id}`,
      statement: '',
      text: '',
      channel: 'ticket',
      receivedAt: date,
      accountId: who,
      prospectId: null,
      who,
      plan: 'pro',
      weightEUR: weight,
      signals: [],
      ...extra,
    });
    const loud = ['FB-0001', 'FB-0002', 'FB-0003', 'FB-0004'].map((id, i) =>
      v(id, 'ACC-022', 840, `2026-11-0${i + 1}T10:00:00+01:00`),
    );
    const picked = selectKeyVerbatims(
      [
        ...loud,
        v('FB-0010', 'ACC-001', 137_088, '2026-10-01T10:00:00+02:00'),
        v('FB-0011', 'ACC-050', 1_000, '2026-10-02T10:00:00+02:00', { signals: ['churn_risk'] }),
      ],
      4,
    );
    // Le client qui crie ne remplit pas les preuves : un verbatim par compte d’abord.
    expect(picked.map((p) => p.feedbackId)).toEqual(['FB-0011', 'FB-0010', 'FB-0004', 'FB-0003']);
  });

  it('liste les items à formaliser, les mieux étayés d’abord', () => {
    const story = sampleStory();
    const candidates = listStoryCandidates(data, [story]);
    expect(
      candidates.slice(0, 3).map((c) => [c.itemId, c.kind, c.accountCount, c.storyId]),
    ).toEqual([
      ['JAL-118', 'backlog', 13, null],
      ['N-901', 'need', 9, 'US-001'],
      ['JAL-134', 'backlog', 2, null],
    ]);
    // Les items livrés ne sont pas proposés ; les autres le sont, même sans retour client.
    expect(candidates.some((c) => c.itemId === 'JAL-104')).toBe(false);
    expect(candidates.find((c) => c.itemId === 'JAL-140')).toMatchObject({ feedbackCount: 0 });
  });
});
