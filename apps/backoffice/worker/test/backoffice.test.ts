import { migrate } from '@popilot/platform/sql';
import { backoffice } from '@popilot/world-data/backoffice';
import { scenario } from '@popilot/world-data/scenarios';
import { describe, expect, it } from 'vitest';
import { memorySql } from '../../../../packages/platform/test/helpers/sqlite.ts';
import { MIGRATIONS, NoteError, NotesStore } from '../src/notes.ts';
import {
  accountDetail,
  findAccount,
  listAccounts,
  listLogs,
  listNotes,
  stats,
} from '../src/views.ts';

function store() {
  const sql = memorySql();
  migrate(sql, MIGRATIONS);
  return new NotesStore(sql, backoffice);
}

describe('finding the account behind a request', () => {
  it('by a known contact’s e-mail, then by the e-mail’s domain, then by name', () => {
    const contact = findAccount(backoffice, { email: 'Nathalie.Brun@ardanel.example' });
    expect(contact.match).toBe('contact');
    expect(contact.account?.id).toBe('ACC-001');
    expect(contact.contact?.role).toBe('Directrice des opérations');
    expect(contact.account?.accountManager?.name).toBe('Sarah Benali');

    const domain = findAccount(backoffice, { email: 'quelquun@ardanel.example' });
    expect(domain.match).toBe('domain');
    expect(domain.contact).toBeNull();

    const name = findAccount(backoffice, { name: 'nereis' });
    expect(name.match).toBe('name');
    expect(name.account?.name).toBe('Néréis Ingénierie');
  });

  it('finds a prospect, and says when nothing matches', () => {
    const prospect = findAccount(backoffice, { domain: 'mutuelle-varenne.example' });
    expect(prospect.prospect?.id).toBe('PRO-01');
    expect(prospect.account).toBeNull();
    const none = findAccount(backoffice, { email: 'franck@microblog.example' });
    expect(none).toEqual({ match: null, account: null, prospect: null, contact: null });
  });
});

describe('the accounts', () => {
  it('list by ARR, filter by plan, follow-up and text', () => {
    const all = listAccounts(backoffice);
    expect(all).toHaveLength(backoffice.accounts.length);
    expect(all[0]?.arrEUR).toBeGreaterThanOrEqual(all[1]?.arrEUR ?? 0);
    expect(
      listAccounts(backoffice, { plan: 'enterprise' }).every((a) => a.plan === 'enterprise'),
    ).toBe(true);
    expect(listAccounts(backoffice, { followUp: 'am' })).toHaveLength(13);
    expect(listAccounts(backoffice, { q: 'lyon gantt' }).map((a) => a.id)).toContain('ACC-001');
  });

  it('read in full: usage, settings and their history, logs, projects', () => {
    const d = accountDetail(backoffice, 'ACC-003', backoffice.notes);
    expect(d?.settings?.accountId).toBe('ACC-003');
    expect(d?.settingsHistory.some((c) => c.id === 'CFG-001')).toBe(true);
    expect(d?.notes.some((n) => n.id === 'note-02')).toBe(true);
    expect(accountDetail(backoffice, 'ACC-999', [])).toBeNull();
    expect(listLogs(backoffice, { related: '48107' })[0]?.accountName).toBeTruthy();
  });

  it('sum the base', () => {
    const s = stats(backoffice);
    expect(s.accounts + s.deleted).toBe(backoffice.accounts.length);
    expect(s.byPlan.reduce((x, p) => x + p.arrEUR, 0)).toBe(s.arrEUR);
    expect(s.followUp.am).toBe(13);
    expect(s.renewals.every((a) => a.renewalInDays >= 0 && a.renewalInDays <= 90)).toBe(true);
  });
});

describe('the CRM notes of a world', () => {
  it('take the scenario’s note as it is, once, and feed the change feed', () => {
    const s = store();
    const arrival = scenario('S3').arrivals.find((a) => a.tool === 'backoffice');
    if (arrival?.kind !== 'note') throw new Error('S3 note');
    const first = s.add(arrival.payload, 'outside');
    expect(first.created).toBe(true);
    expect(first.change).toMatchObject({
      type: 'note',
      id: 'note-12',
      op: 'created',
      actor: 'outside',
      at: arrival.payload.at,
    });
    expect(first.note).toEqual(arrival.payload);
    const again = s.add(arrival.payload);
    expect(again.created).toBe(false);
    expect(s.changes(0).changes).toHaveLength(1);
    expect(listNotes(backoffice, s.all(), { prospectId: 'PRO-05' })[0]?.id).toBe('note-12');
  });

  it('give a hand-written note its id, its author’s name and role, and the demo’s date', () => {
    const s = store();
    const { note, change } = s.add({
      authorId: 'EMP-03',
      accountId: 'ACC-004',
      text: 'Point avec Néréis.',
    });
    expect(note.id).toBe('note-50');
    expect(note.authorName).toBe('Sarah Benali');
    expect(note.authorRole).toBe('csm');
    expect(note.at).toBe('2026-11-27T10:59:30+01:00');
    expect(change?.summary).toBe('Note de Sarah Benali (Néréis Ingénierie)');
    expect(s.add({ authorId: 'EMP-05', prospectId: 'PRO-01', text: 'Relance.' }).note.id).toBe(
      'note-51',
    );
  });

  it('refuse what is wrong, in French', () => {
    const s = store();
    expect(() => s.add({ authorId: 'EMP-11', accountId: 'ACC-001', text: 'x' })).toThrow(
      /n’écrit pas/,
    );
    expect(() => s.add({ authorId: 'EMP-03', accountId: 'ACC-999', text: 'x' })).toThrow(NoteError);
    expect(() =>
      s.add({ id: 'note-01', authorId: 'EMP-05', prospectId: 'PRO-01', text: 'autre' }),
    ).toThrow(/existe déjà/);
  });
});
