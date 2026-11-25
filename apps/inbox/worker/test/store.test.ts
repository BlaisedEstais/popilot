import { migrate } from '@popilot/platform/sql';
import { sqlTransaction, toolBase } from '@popilot/tool-kit/store';
import { inbox } from '@popilot/world-data/inbox';
import { scenario } from '@popilot/world-data/scenarios';
import { describe, expect, it } from 'vitest';
import { memorySql } from '../../../../packages/platform/test/helpers/sqlite.ts';
import { InboxError, InboxStore, MIGRATIONS, replySubject } from '../src/store.ts';

function setup() {
  const sql = memorySql();
  migrate(sql, MIGRATIONS);
  const base = toolBase(sql, sqlTransaction(sql));
  const store = new InboxStore(base);
  store.seed();
  return { sql, base, store };
}

function arrivalOf(scenarioId: string, mailId: string) {
  const a = scenario(scenarioId).arrivals.find((x) => x.payload.id === mailId);
  if (a?.kind !== 'email') throw new Error(`${scenarioId} has ${mailId}`);
  return a;
}

describe('InboxStore', () => {
  it('copies the mails « avant » and shows only what Camille sees', () => {
    const { store, base } = setup();
    const all = store.list({ folder: 'all' });
    const shown = inbox.messages.filter((m) => m.deliveredVia !== 'attached');
    expect(new Set(all.map((t) => t.id))).toEqual(new Set(shown.map((m) => m.threadId)));
    expect(all.some((t) => t.id === 'thr-keralis-sso')).toBe(false);
    expect(base.clock.now()).toBe('2026-11-27T10:58:30+01:00');
    expect(base.feed.head()).toBe(0);
    expect(store.get('mail-001')).toEqual(inbox.messages.find((m) => m.id === 'mail-001'));
  });

  it('counts folders, shared mailboxes and the forwards label', () => {
    const { store } = setup();
    const c = store.counts();
    expect(c.folders.inbox.total).toBe(store.list().length);
    expect(c.folders.inbox.unread).toBe(7);
    expect(c.folders.starred.total).toBe(3);
    expect(c.labels.transferts?.total).toBe(8);
    expect(c.lists['support@jalon.example']?.total).toBeGreaterThan(0);
  });

  it('reads a forward with its original attached, intact', () => {
    const { store } = setup();
    const t = store.thread('thr-mail-111');
    expect(t?.summary.forward).toBe(true);
    expect(t?.attached['mail-001']).toEqual(inbox.messages.find((m) => m.id === 'mail-001'));
  });

  it('finds a word inside an attached original, accents aside', () => {
    const { store } = setup();
    expect(store.list({ folder: 'all', q: 'chefs de projet travaux' }).map((t) => t.id)).toContain(
      'thr-mail-111',
    );
  });

  it('takes a scenario’s forward with its original, once, and writes it in the feed', () => {
    const { store, base } = setup();
    const a = arrivalOf('S1', 'mail-202');
    const first = store.receive({ message: a.payload, attached: a.attached }, 'outside');
    expect(first.created).toBe(true);
    expect(store.receive({ message: a.payload, attached: a.attached }, 'outside').created).toBe(
      false,
    );
    const t = store.thread('thr-mail-202');
    expect(t?.summary.isNew).toBe(true);
    expect(t?.attached['mail-201']).toEqual(a.attached[0]);
    expect(store.list()[0]?.id).toBe('thr-mail-202');
    const feed = base.feed.since(0);
    expect(feed.changes).toHaveLength(1);
    expect(feed.changes[0]).toMatchObject({
      type: 'message',
      id: 'mail-202',
      op: 'created',
      ref: 'thr-mail-202',
      actor: 'outside',
    });
    expect(base.clock.now()).toBe(a.payload.date);
  });

  it('refuses a forward whose original is missing', () => {
    const { store } = setup();
    const a = arrivalOf('S3', 'mail-401');
    expect(() => store.receive(a.payload, 'outside')).toThrow(InboxError);
    expect(store.receive({ message: a.payload, attached: a.attached }, 'outside').created).toBe(
      true,
    );
  });

  it('answers on the mailbox’s clock, to the last sender, as Camille', () => {
    const { store, base } = setup();
    const sent = store.reply('thr-mail-111', { body: 'Merci Sarah, je regarde.' }, 'po');
    expect(sent.id).toBe('mail-601');
    expect(sent.date).toBe('2026-11-27T10:59:30+01:00');
    expect(sent.from.email).toBe('camille.martin@jalon.example');
    expect(sent.to).toEqual([{ name: 'Sarah Benali', email: 'sarah.benali@jalon.example' }]);
    expect(sent.subject).toBe('Re: Fwd: Intégration Microsoft Teams ?');
    expect(sent.labels).toEqual(['SENT']);
    expect(store.list({ folder: 'sent' }).map((t) => t.id)).toEqual(['thr-mail-111']);
    expect(store.thread('thr-mail-111')?.actors).toEqual({ 'mail-601': 'po' });
    expect(base.feed.since(0).changes[0]).toMatchObject({ op: 'sent', ref: 'thr-mail-111' });
  });

  it('keeps POpilot’s draft until it is sent, then numbers the mail after the others', () => {
    const { store } = setup();
    const draft = store.createDraft(
      { threadId: 'thr-mail-111', body: 'Bonjour Sarah, …' },
      'popilot',
    );
    expect(draft.id).toBe('draft-001');
    expect(draft.subject).toBe('Re: Fwd: Intégration Microsoft Teams ?');
    expect(store.list({ folder: 'drafts' })[0]).toMatchObject({
      id: 'thr-mail-111',
      popilotDraft: true,
    });
    store.updateDraft(draft.id, { body: 'Bonjour Sarah, voici.' }, 'po');
    const sent = store.sendDraft(draft.id, 'po');
    expect(sent.body).toBe('Bonjour Sarah, voici.');
    expect(store.drafts()).toHaveLength(0);
    expect(store.createDraft({ threadId: 'thr-mail-111', body: 'x' }, 'po').id).toBe('draft-002');
  });

  it('refuses to send from a read-only shared mailbox, but lets Camille draft there', () => {
    const { store } = setup();
    const billing = store.list({ folder: 'all', list: 'facturation@jalon.example' })[0];
    expect(billing?.readOnly).toBe(true);
    expect(() => store.reply(billing?.id ?? '', { body: 'x' }, 'po')).toThrow(/lecture seule/);
    const draft = store.createDraft({ threadId: billing?.id, body: 'Pour Sonia' }, 'po');
    expect(() => store.sendDraft(draft.id, 'po')).toThrow(/lecture seule/);
  });

  it('marks read, stars and archives a thread, and says nothing when nothing changed', () => {
    const { store, base } = setup();
    const unread = store.list().find((t) => t.unread);
    expect(unread).toBeDefined();
    const id = unread?.id ?? '';
    expect(store.updateThread(id, { read: true }, 'po').unread).toBe(false);
    expect(base.feed.head()).toBe(1);
    store.updateThread(id, { read: true }, 'po');
    expect(base.feed.head()).toBe(1);
    store.updateThread(id, { archived: true, starred: true }, 'po');
    expect(store.list().some((t) => t.id === id)).toBe(false);
    expect(store.list({ folder: 'starred' }).some((t) => t.id === id)).toBe(true);
    expect(() => store.updateThread(id, { addLabels: ['nope'] }, 'po')).toThrow(InboxError);
  });

  it('says « Re: » once', () => {
    expect(replySubject('Re: Bonjour')).toBe('Re: Bonjour');
    expect(replySubject('Bonjour')).toBe('Re: Bonjour');
  });

  it('dates a draft of POpilot at its world time when later, never back (seconde revue, m6)', () => {
    const { store, base } = setup();
    // POpilot says 11:10: the draft says 11:10, and the box's clock moves there.
    const late = store.createDraft(
      { threadId: 'thr-mail-111', body: 'x', at: '2026-11-27T11:10:00+01:00' },
      'popilot',
    );
    expect(late.createdAt).toBe('2026-11-27T11:10:00+01:00');
    expect(base.clock.now()).toBe('2026-11-27T11:10:00+01:00');
    // An earlier time (a scenario played at 10:05): one minute after the box's latest moment.
    const early = store.createDraft(
      { threadId: 'thr-mail-111', body: 'y', at: '2026-11-27T10:05:00+01:00' },
      'popilot',
    );
    expect(early.createdAt).toBe('2026-11-27T11:11:00+01:00');
    // A person's draft keeps the box's clock, whatever it says.
    const po = store.createDraft(
      { threadId: 'thr-mail-111', body: 'z', at: '2026-11-27T12:00:00+01:00' },
      'po',
    );
    expect(po.createdAt).toBe('2026-11-27T11:12:00+01:00');
  });
});
