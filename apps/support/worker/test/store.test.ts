import { migrate } from '@popilot/platform/sql';
import { sqlTransaction, toolBase } from '@popilot/tool-kit/store';
import { scenario } from '@popilot/world-data/scenarios';
import { support } from '@popilot/world-data/support';
import { describe, expect, it } from 'vitest';
import { memorySql } from '../../../../packages/platform/test/helpers/sqlite.ts';
import { MIGRATIONS, SupportError, SupportStore } from '../src/store.ts';

function setup() {
  const sql = memorySql();
  migrate(sql, MIGRATIONS);
  const base = toolBase(sql, sqlTransaction(sql));
  const store = new SupportStore(base);
  store.seed();
  return { sql, base, store };
}

const arrival = scenario('S1').arrivals.find((a) => a.tool === 'support');
if (arrival?.kind !== 'ticket') throw new Error('S1 has a ticket');

describe('SupportStore', () => {
  it('copies the tickets « avant » in one go, the clock at 9:00, when Camille validated everything', () => {
    const { store, base } = setup();
    expect(store.list({ view: 'tous' })).toHaveLength(support.tickets.length);
    expect(base.clock.now()).toBe('2026-11-27T10:58:30+01:00');
    expect(base.feed.head()).toBe(0);
    expect(store.get('48137')).toEqual(support.tickets.find((t) => t.id === '48137'));
  });

  it('counts its views like the queue shows them', () => {
    const { store } = setup();
    const { views, satisfaction } = store.counts();
    expect(views.tous).toBe(56);
    expect(views['a-traiter']).toBe(26);
    expect(views.resolus).toBe(30);
    expect(views.nouveaux).toBe(2);
    expect(satisfaction.good + satisfaction.bad).toBe(10);
  });

  it('finds tickets by words, accents aside', () => {
    const { store } = setup();
    const found = store.list({ view: 'tous', q: 'dependance debut' });
    expect(found.map((t) => t.id)).toContain('48137');
  });

  it('takes a scenario’s ticket as it is, once, and writes it in the feed', () => {
    const { store, base } = setup();
    const first = store.create(arrival.payload, 'outside');
    expect(first.created).toBe(true);
    expect(store.get('48279')).toEqual(arrival.payload);
    const again = store.create(arrival.payload, 'outside');
    expect(again.created).toBe(false);
    const feed = base.feed.since(0);
    expect(feed.changes).toHaveLength(1);
    expect(feed.changes[0]).toMatchObject({
      type: 'ticket',
      id: '48279',
      op: 'created',
      actor: 'outside',
      at: '2026-11-27T11:00:00+01:00',
    });
    expect(store.list({ view: 'nouveaux' })[0]?.id).toBe('48279');
    expect(store.list({ view: 'nouveaux' })[0]?.isNew).toBe(true);
  });

  it('answers on the help desk’s clock, never the real time, and moves the status', () => {
    const { store, base } = setup();
    store.create(arrival.payload, 'outside');
    const { ticket, message } = store.addMessage(
      '48279',
      { body: 'Bonjour Pauline, nous regardons.' },
      'po',
    );
    expect(message.at).toBe('2026-11-27T11:01:00+01:00');
    expect(message.author).toEqual({ kind: 'agent', agentId: 'AGT-90', name: 'Camille Martin' });
    expect(ticket.status).toBe('pending');
    const note = store.addMessage('48279', { body: 'Voir JAL-157.', public: false }, 'popilot');
    expect(note.message.channel).toBe('internal');
    expect(note.message.at).toBe('2026-11-27T11:02:00+01:00');
    expect(store.actors('48279')).toEqual({ '48279-2': 'po', '48279-3': 'popilot' });
    expect(base.feed.since(1).changes.map((c) => c.op)).toEqual(['reply', 'note']);
  });

  it('dates a reply of POpilot at its world time when later, never back (seconde revue, m6)', () => {
    const { store, base } = setup();
    store.create(arrival.payload, 'outside');
    const reply = store.addMessage(
      '48279',
      { body: 'Bonjour Pauline.', at: '2026-11-27T11:10:00+01:00' },
      'popilot',
    );
    expect(reply.message.at).toBe('2026-11-27T11:10:00+01:00');
    expect(base.clock.now()).toBe('2026-11-27T11:10:00+01:00');
    const note = store.addMessage(
      '48279',
      { body: 'Voir JAL-157.', public: false, at: '2026-11-27T10:05:00+01:00' },
      'popilot',
    );
    expect(note.message.at).toBe('2026-11-27T11:11:00+01:00');
    // Only POpilot brings its time: a person's reply is on the help desk's clock.
    const po = store.addMessage('48279', { body: 'x', at: '2026-11-27T12:00:00+01:00' }, 'po');
    expect(po.message.at).toBe('2026-11-27T11:12:00+01:00');
  });

  it('refuses a customer’s answer that does not come from outside, and a reply on a closed ticket', () => {
    const { store } = setup();
    expect(() => store.addMessage('48137', { body: 'x', from: 'customer' }, 'po')).toThrow(
      SupportError,
    );
    const closed = support.tickets.find((t) => t.status === 'closed');
    expect(closed).toBeDefined();
    expect(() => store.addMessage(closed?.id ?? '', { body: 'x' }, 'po')).toThrow(/clos/);
  });

  it('makes its own ids above the scenarios’ and validates what it writes', () => {
    const { store } = setup();
    const { ticket } = store.create(
      {
        subject: 'Test',
        body: 'Un ticket créé à la main.',
        requester: { name: 'Léa Roux', email: 'lea@example.com' },
        organization: { name: 'Néréis Ingénierie', accountId: 'ACC-004' },
      } as never,
      'po',
    );
    expect(Number(ticket.id)).toBeGreaterThan(48_283);
    expect(ticket.status).toBe('new');
  });

  it('changes status and priority in one line of the feed, and says nothing when nothing changed', () => {
    const { store, base } = setup();
    const t = store.update('48137', { status: 'open', priority: 'high' }, 'mcp');
    expect(t.status).toBe('open');
    expect(t.solvedAt).toBeNull();
    expect(base.feed.head()).toBe(1);
    store.update('48137', { status: 'open' }, 'mcp');
    expect(base.feed.head()).toBe(1);
  });

  it('rolls everything back when a write fails halfway', () => {
    const { store, base, sql } = setup();
    const before = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM tickets').one().n;
    expect(() =>
      store.create({ ...arrival.payload, id: '48290', subject: '' } as never, 'outside'),
    ).toThrow();
    expect(sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM tickets').one().n).toBe(before);
    expect(base.feed.head()).toBe(0);
  });
});
