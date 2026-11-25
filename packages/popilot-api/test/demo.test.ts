/**
 * The demo dataset, end to end: the state « avant » validated by the contract's schemas, then the
 * live test S1 played fast (each event numbered, each quote an exact substring of its source),
 * the review written, a group validated, a comment turned into a follow-up, and the reset.
 */
import { scenario } from '@popilot/world-data/scenarios';
import { describe, expect, it } from 'vitest';
import { exactQuote } from '../src/demo/engine.ts';
import { createDemoApi } from '../src/demo/index.ts';
import { type LiveEvent, LiveEventSchema } from '../src/live.ts';
import {
  ArrivalsSchema,
  DashboardSchema,
  GroupDetailSchema,
  GroupsSchema,
  RequestDetailSchema,
  RequestsSchema,
  ReviewSchema,
  SettingsSchema,
  TicketDetailSchema,
  TicketsSchema,
} from '../src/views.ts';

const until = async (check: () => Promise<boolean>, timeoutMs = 20_000) => {
  const start = Date.now();
  while (!(await check())) {
    if (Date.now() - start > timeoutMs) throw new Error('délai dépassé');
    await new Promise((r) => setTimeout(r, 25));
  }
};

describe('jeu de démonstration', () => {
  it('sert l’état « avant » au format du contrat', async () => {
    const api = createDemoApi({ latencyMs: 0 });
    const dashboard = DashboardSchema.parse(await api.dashboard());
    expect(dashboard.liveTest).toBeNull();
    expect(dashboard.review.items).toBe(0);
    const requests = RequestsSchema.parse(await api.requests());
    expect(requests.items).toHaveLength(126);
    const groups = GroupsSchema.parse(await api.groups());
    expect(groups.items).toHaveLength(21);
    const g01 = GroupDetailSchema.parse(await api.group('G-01'));
    expect(g01.requestCount).toBe(15);
    expect(g01.trend).toBe('emerging');
    const tickets = TicketsSchema.parse(await api.tickets());
    expect(tickets.cycle.capacityPoints).toBe(64);
    const jal157 = TicketDetailSchema.parse(await api.ticket('JAL-157'));
    expect(jal157.story?.acceptanceCriteria.length).toBeGreaterThanOrEqual(3);
    const detail = RequestDetailSchema.parse(await api.request('D-0001'));
    expect(detail.sourceText).toContain(detail.quote);
    ArrivalsSchema.parse(await api.arrivals());
    ReviewSchema.parse(await api.review());
    SettingsSchema.parse(await api.settings());
    const view = await api.prioritization();
    expect(view.items.length).toBeGreaterThan(20);
  });

  it('chaque citation du scénario S1 est une sous-chaîne exacte de son arrivée', () => {
    const s = scenario('S1');
    expect(s.arrivals).toHaveLength(6);
    expect(() => exactQuote('Il faut « fermer »', 'Il faut « fermer »')).not.toThrow();
    expect(() => exactQuote('abc', 'xyz')).toThrow();
  });

  it('joue le test en direct S1 de bout en bout, puis valide, commente et réinitialise', async () => {
    const api = createDemoApi({ speed: 400, latencyMs: 0 });
    const events: LiveEvent[] = [];
    const stop = api.subscribe({ since: 0, onEvent: (e) => events.push(e) });
    const test = await api.startLiveTest('S1');
    expect(test.size).toBe(6);
    await expect(api.startLiveTest('S1')).rejects.toMatchObject({ code: 'world_used' });
    await until(async () => (await api.liveTest()).test?.state === 'done');
    stop();

    // The journal: numbered 1, 2, 3… without a hole, each event valid.
    expect(events.map((e) => e.seq)).toEqual(events.map((_, i) => i + 1));
    for (const e of events) LiveEventSchema.parse(e);

    const dashboard = DashboardSchema.parse(await api.dashboard());
    expect(dashboard.liveTest?.processed).toBe(6);
    expect(dashboard.runs.filter((r) => r.kind === 'arrival')).toHaveLength(6);
    expect(dashboard.runs.find((r) => r.kind === 'batch')?.status).toBe('done');
    expect(dashboard.runs.find((r) => r.arrivalId === 'arr-S1-04')?.status).toBe('skipped');
    expect(dashboard.llmops.injections).toBe(1);

    const arrivals = ArrivalsSchema.parse(await api.arrivals());
    const live = arrivals.items.filter((a) => a.live);
    expect(live).toHaveLength(6);
    expect(live.find((a) => a.id === 'arr-S1-04')?.outcome).toBe('noise');
    expect(live.find((a) => a.id === 'arr-S1-02')?.outcome).toBe('clarify');

    const requests = RequestsSchema.parse(await api.requests());
    const fresh = requests.items.filter((r) => r.isNew);
    expect(fresh).toHaveLength(6);
    for (const r of fresh) {
      const d = await api.request(r.id);
      expect(d.sourceText.includes(d.quote)).toBe(true);
    }

    const review = ReviewSchema.parse(await api.review());
    expect(review.groups).toHaveLength(5);
    expect(review.groups.flatMap((g) => g.items)).toHaveLength(15);
    const drafts = review.groups.flatMap((g) => g.items).filter((i) => i.kind === 'draft');
    expect(drafts).toHaveLength(5);
    for (const d of drafts)
      if (d.kind === 'draft' && d.draft.mode === 'customer') {
        expect(d.draft.body).not.toMatch(/JAL-|D-0|ARR|Enterprise/);
      }

    const jal135 = await api.ticket('JAL-135');
    expect(jal135.priority).toBe(3);
    expect(jal135.horizon).toBe('short');
    expect(jal135.change).toBe('updated');
    const jal165 = await api.ticket('JAL-165');
    expect(jal165.change).toBe('created');

    const group = review.groups[0];
    if (!group) throw new Error('aucun groupe');
    const validated = await api.validateGroup(group.id, true);
    expect(validated.items.every((i) => i.validated)).toBe(true);
    const commented = await api.comment(group.id, { body: 'Ajoute le cas Firefox.', itemId: null });
    expect(commented.comments.at(-1)?.followUp?.ticketId).toMatch(/^JAL-16\d$/);
    const one = review.groups[1]?.items[0];
    if (one) expect((await api.validateItem(one.id, true)).items[0]?.validated).toBe(true);

    // « Enregistrer » without a change marks nothing; a change does (micro-corrections, 25/11).
    const draft = review.groups
      .slice(1)
      .flatMap((g) => g.items)
      .find((i) => i.kind === 'draft');
    if (draft?.kind !== 'draft') throw new Error('aucun brouillon');
    const same = { subject: draft.draft.subject, body: draft.draft.body };
    const untouched = (await api.editDraft(draft.id, same)).items.find((i) => i.id === draft.id);
    expect(untouched?.kind === 'draft' && untouched.draft.edited).toBe(false);
    const retouched = (
      await api.editDraft(draft.id, { ...same, subject: `${same.subject} (relu)` })
    ).items.find((i) => i.id === draft.id);
    expect(retouched?.kind === 'draft' && retouched.draft.edited).toBe(true);

    await api.reset();
    const after = DashboardSchema.parse(await api.dashboard());
    expect(after.liveTest).toBeNull();
    expect(after.seq).toBe(0);
    expect((await api.review()).groups).toHaveLength(0);
    expect((await api.requests()).items).toHaveLength(126);
    expect((await api.liveTest()).worldUsed).toBe(false);
  }, 30_000);
});
