import { migrate } from '@popilot/platform/sql';
import { sqlTransaction, toolBase } from '@popilot/tool-kit/store';
import { feedback } from '@popilot/world-data/feedback';
import { scenario } from '@popilot/world-data/scenarios';
import { describe, expect, it } from 'vitest';
import { memorySql } from '../../../../packages/platform/test/helpers/sqlite.ts';
import { FeedbackError, FeedbackStore, MIGRATIONS, weekOf } from '../src/store.ts';

function setup() {
  const sql = memorySql();
  migrate(sql, MIGRATIONS);
  const base = toolBase(sql, sqlTransaction(sql));
  const store = new FeedbackStore(base);
  store.seed();
  return { sql, base, store };
}

const arrivals = [...scenario('S1').arrivals, ...scenario('S2').arrivals].filter(
  (a) => a.tool === 'feedback',
);
const comment = arrivals.find((a) => a.kind === 'comment');
const nps = arrivals.find((a) => a.kind === 'nps');
const form = arrivals.find((a) => a.kind === 'form');
const mention = arrivals.find((a) => a.kind === 'mention');
if (comment?.kind !== 'comment' || nps?.kind !== 'nps' || form?.kind !== 'form')
  throw new Error('S1 and S2 have a comment, an NPS answer and a form answer');
if (mention?.kind !== 'mention') throw new Error('S2 has a mention');

const AVANT =
  feedback.comments.length +
  feedback.npsResponses.length +
  feedback.formResponses.length +
  feedback.mentions.length;

describe('FeedbackStore', () => {
  it('copies the four kinds « avant », with their status, the clock at 9:00', () => {
    const { store, base } = setup();
    expect(store.all()).toHaveLength(AVANT);
    expect(base.clock.now()).toBe('2026-11-27T10:58:30+01:00');
    expect(base.feed.head()).toBe(0);
    const c = store.get('c-1001');
    expect(c?.record).toEqual(feedback.comments.find((x) => x.id === 'c-1001'));
    expect(c?.status).toBe('read');
    expect(store.get('nps-0201')?.status).toBe('read');
    expect(store.list({ status: 'new' }).every((s) => s.kind === 'comment')).toBe(true);
    expect(store.list({ status: 'new' })).toHaveLength(
      feedback.comments.filter((x) => x.status === 'new').length,
    );
  });

  it('gives each feedback a summary: account and plan (CRM sync), score and tone', () => {
    const { store } = setup();
    const c = store.get('c-1001')?.summary;
    expect(c?.account).toEqual({
      id: 'ACC-024',
      name: expect.any(String),
      plan: expect.any(String),
    });
    expect(c?.score).toEqual({ value: 2, scale: 5 });
    expect(c?.tone).toBe('negative');
    const n = store.get('nps-0201')?.summary;
    expect(n?.tone).toBe('negative');
    expect(n?.where).toBe('Enquête NPS de septembre');
    const m = store.get('men-001')?.summary;
    expect(m?.account).toBeNull();
    expect(m?.where).toBe('Réseau professionnel');
    expect(
      store.list({ kind: 'nps', tone: 'positive' }).every((s) => (s.score?.value ?? 0) >= 9),
    ).toBe(true);
  });

  it('finds feedback by words, accents aside, and by account', () => {
    const { store } = setup();
    expect(store.list({ q: 'reseau sous sol' }).map((s) => s.id)).toContain('c-1001');
    expect(store.list({ accountId: 'ACC-024' }).every((s) => s.account?.id === 'ACC-024')).toBe(
      true,
    );
  });

  it('takes the scenarios’ records as they are, once each, and writes them in the feed', () => {
    const { store, base } = setup();
    expect(store.addComment(comment.payload, 'outside').created).toBe(true);
    expect(store.addComment(comment.payload, 'outside').created).toBe(false);
    expect(store.addNpsResponse(nps.payload, 'outside').created).toBe(true);
    expect(store.addFormResponse(form.payload, 'outside').created).toBe(true);
    expect(store.addMention(mention.payload, 'outside').created).toBe(true);
    expect(store.get(comment.payload.id)?.record).toEqual(comment.payload);
    expect(store.get(nps.payload.id)?.status).toBe('new');
    const feed = base.feed.since(0);
    expect(feed.changes.map((c) => [c.type, c.op, c.actor])).toEqual([
      ['comment', 'created', 'outside'],
      ['nps', 'created', 'outside'],
      ['form', 'created', 'outside'],
      ['mention', 'created', 'outside'],
    ]);
    expect(feed.changes[0]?.at).toBe(comment.payload.createdAt);
    expect(store.list({ status: 'new' }).some((s) => s.id === mention.payload.id && s.isNew)).toBe(
      true,
    );
  });

  it('takes a comment of Jalon’s widget: its own id above the scenarios’, the tool’s clock', () => {
    const { store } = setup();
    const { record } = store.addComment(
      {
        text: 'Le zoom Mois fige le Gantt.',
        rating: 2,
        page: '/projets/4402/gantt',
        projectId: '4402',
        user: { name: 'Léa Roux', email: 'lea@example.com' },
        accountId: 'ACC-004',
      },
      'po',
    );
    expect(record.id).toBe('c-5001');
    expect(record.createdAt).toBe('2026-11-27T10:59:30+01:00');
    expect(record.platform).toBe('web');
    expect(record.status).toBe('new');
    // Left with the widget: a user of Jalon wrote it, whoever typed it in the demo.
    expect(store.base.feed.since(0).changes[0]?.actor).toBe('outside');
    expect(
      store.addComment(
        {
          text: 'Encore.',
          page: '/accueil',
          user: { name: null, email: 'x@example.com' },
          accountId: 'ACC-004',
        },
        'po',
      ).record.id,
    ).toBe('c-5002');
  });

  it('replies by the channel of the kind, marks the feedback read, never at the real time', () => {
    const { store, base } = setup();
    store.addMention(mention.payload, 'outside');
    const r = store.reply(mention.payload.id, { body: 'Merci, nous regardons.' }, 'popilot');
    expect(r).toMatchObject({ id: 'r-0001', channel: 'public', actor: 'popilot' });
    expect(Date.parse(r.at)).toBeGreaterThan(Date.parse(mention.payload.publishedAt));
    expect(store.get(mention.payload.id)?.status).toBe('read');
    expect(store.get(mention.payload.id)?.summary.replyCount).toBe(1);
    const n = store.reply('nps-0201', { body: 'Bonjour' }, 'po');
    expect(n).toMatchObject({ id: 'r-0002', channel: 'email', to: 'kevin@moreau-elec.example' });
    expect(base.feed.since(1).changes.map((c) => c.op)).toEqual(['reply', 'reply']);
    expect(() => store.reply('c-9999', { body: 'x' }, 'po')).toThrow(FeedbackError);
  });

  it('dates a reply of POpilot at its world time when later (seconde revue, m6)', () => {
    const { store } = setup();
    const r = store.reply(
      'nps-0201',
      { body: 'Bonjour', at: '2026-11-27T11:10:00+01:00' },
      'popilot',
    );
    expect(r.at).toBe('2026-11-27T11:10:00+01:00');
    const again = store.reply(
      'nps-0201',
      { body: 'Re', at: '2026-11-27T10:00:00+01:00' },
      'popilot',
    );
    expect(again.at).toBe('2026-11-27T11:11:00+01:00');
  });

  it('archives, keeps a comment’s record and its status equal, and says nothing twice', () => {
    const { store, base } = setup();
    store.setStatus('c-1001', 'archived', 'po');
    expect(store.get('c-1001')?.status).toBe('archived');
    expect(store.get('c-1001')?.record).toMatchObject({ status: 'archived' });
    expect(store.list({ status: 'active' }).some((s) => s.id === 'c-1001')).toBe(false);
    store.setStatus('c-1001', 'archived', 'po');
    expect(base.feed.head()).toBe(1);
  });

  it('sums the overview: NPS campaigns, weeks, negatives', () => {
    const { store } = setup();
    store.addNpsResponse(nps.payload, 'outside');
    const o = store.overview();
    expect(o.total).toBe(AVANT + 1);
    expect(o.byKind.nps.total).toBe(feedback.npsResponses.length + 1);
    const november = o.campaigns.find((c) => c.id === 'NPS-2026-11');
    expect(november?.answered).toBe(188);
    expect(o.campaigns[0]?.id).toBe('NPS-2026-11');
    expect(o.weeks[0]).toBe(weekOf(feedback.comments[0]?.createdAt ?? ''));
    expect(o.weeks.at(-1)).toBe('2026-11-23');
    const counted = Object.values(o.perWeek)
      .flat()
      .reduce((a, b) => a + b, 0);
    expect(counted).toBe(o.total);
    expect(o.recentNegative.every((s) => s.tone === 'negative')).toBe(true);
  });

  it('refuses an unknown campaign or form, and rolls back a failed write', () => {
    const { store, base, sql } = setup();
    expect(() =>
      store.addNpsResponse({ ...nps.payload, campaignId: 'NPS-2030-01' }, 'outside'),
    ).toThrow(/inconnue/);
    expect(() => store.addFormResponse({ ...form.payload, formId: 'FRM-NOPE' }, 'outside')).toThrow(
      /inconnu/,
    );
    expect(sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM items').one().n).toBe(AVANT);
    expect(base.feed.head()).toBe(0);
  });
});
