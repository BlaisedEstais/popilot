/**
 * The V2 world keeps the V1 dataset (data/demo) intact: same accounts, prospects and backlog, the same
 * 159 feedbacks word for word in their tools, the same ground truth behind the groups and requests of
 * POpilot, and the six V1 live arrivals in scenario S3.
 */
import { describe, expect, it } from 'vitest';
import { backoffice } from '../src/backoffice.ts';
import { feedback } from '../src/feedback.ts';
import { inbox } from '../src/inbox.ts';
import { popilot } from '../src/popilot.ts';
import { scenario } from '../src/scenarios.ts';
import { support } from '../src/support.ts';
import { truth } from '../src/truth.ts';
import {
  listEmls,
  parseAddress,
  parseAddressList,
  readCsv,
  readEml,
  readJson,
  rfc5322ToIso,
  type V1Truth,
} from './helpers/v1.ts';

interface V1Workspace {
  accounts: Record<string, unknown>[];
  prospects: Record<string, unknown>[];
  backlog: {
    id: string;
    title: string;
    area: string;
    type: string;
    status: string;
    storyPoints: number | null;
    isReference: boolean;
  }[];
}
const ws = readJson<V1Workspace>('workspace.json');
const v1 = readJson<V1Truth>('verite-terrain.json');

describe('mêmes comptes, prospects et backlog que la V1', () => {
  it('comptes', () => {
    const keys = [
      'id',
      'name',
      'domain',
      'plan',
      'seats',
      'arrEUR',
      'industry',
      'customerSince',
      'renewalDate',
      'csmNote',
    ] as const;
    const v2 = backoffice.accounts.map((a) =>
      Object.fromEntries(keys.map((k) => [k, (a as Record<string, unknown>)[k]])),
    );
    const v1Accounts = ws.accounts.map((a) => Object.fromEntries(keys.map((k) => [k, a[k]])));
    expect(v2).toEqual(v1Accounts);
  });

  it('prospects', () => {
    const keys = ['id', 'name', 'plan', 'seats', 'potentialArrEUR', 'stage'] as const;
    expect(
      backoffice.prospects.map((p) =>
        Object.fromEntries(keys.map((k) => [k, (p as Record<string, unknown>)[k]])),
      ),
    ).toEqual(ws.prospects.map((p) => Object.fromEntries(keys.map((k) => [k, p[k]]))));
  });

  it('backlog : chaque item de la V1 est un ticket de POpilot, avec ses points', () => {
    // Two changes, both written in the tickets: JAL-145 got its story (ready), JAL-118 was merged into JAL-164.
    const expectedStatus: Record<string, string> = { 'JAL-145': 'ready', 'JAL-118': 'merged' };
    for (const b of ws.backlog) {
      const t = popilot.tickets.find((x) => x.id === b.id);
      expect(t, b.id).toBeDefined();
      expect(t?.title).toBe(b.title);
      expect(t?.area).toBe(b.area);
      expect(t?.type).toBe(b.type);
      expect(t?.isReference).toBe(b.isReference);
      expect(t?.status).toBe(expectedStatus[b.id] ?? b.status);
      if (b.storyPoints !== null) expect(t?.storyPoints, b.id).toBe(b.storyPoints);
    }
  });
});

describe('les 159 retours de la V1, mot pour mot, dans leurs outils', () => {
  it('55 tickets : le premier message est la description, le statut celui de la V1', () => {
    const rows = readCsv('sources/tickets.csv');
    expect(rows).toHaveLength(55);
    for (const r of rows) {
      const t = support.tickets.find((x) => x.id === r.id);
      expect(t, r.id).toBeDefined();
      if (!t) continue;
      expect(t.inFeedbackWindow).toBe(true);
      expect(t.createdAt).toBe(r.created_at);
      expect(t.subject).toBe(r.subject);
      expect(t.messages[0]?.body).toBe(r.description);
      expect(t.requester).toEqual({ name: r.requester_name, email: r.requester_email });
      expect(t.organization.name).toBe(r.organization);
      expect(t.priority).toBe(r.priority);
      expect(t.status).toBe(r.status);
      expect(t.tags).toEqual((r.tags ?? '').split(' '));
      expect(t.via).toBe(r.via);
    }
  });

  it('35 mails : en-têtes et corps identiques aux fichiers .eml', () => {
    const files = listEmls('sources/emails');
    expect(files).toHaveLength(35);
    for (const file of files) {
      const eml = readEml(`sources/emails/${file}`);
      const m = inbox.messages.find((x) => x.id === file.replace('.eml', ''));
      expect(m, file).toBeDefined();
      if (!m) continue;
      expect(m.messageId).toBe(eml.headers['Message-ID']);
      expect(m.subject).toBe(eml.headers.Subject);
      expect(m.date).toBe(rfc5322ToIso(eml.headers.Date ?? ''));
      expect(m.from).toEqual(parseAddress(eml.headers.From ?? ''));
      expect(m.to).toEqual(parseAddressList(eml.headers.To));
      expect(m.cc).toEqual(parseAddressList(eml.headers.Cc));
      expect(m.inReplyTo).toBe(eml.headers['In-Reply-To'] ?? null);
      expect(m.autoSubmitted).toBe(eml.headers['Auto-Submitted'] ?? null);
      expect(m.body).toBe(eml.body);
    }
  });

  it('34 commentaires in-app', () => {
    const v1Comments = readJson<
      {
        id: string;
        created_at: string;
        user_name: string;
        user_email: string;
        account_id: string;
        page: string;
        text: string;
        rating?: number;
      }[]
    >('sources/commentaires.json');
    expect(
      feedback.comments.map((c) => [
        c.id,
        c.createdAt,
        c.user.name,
        c.user.email,
        c.accountId,
        c.page,
        c.text,
        c.rating,
      ]),
    ).toEqual(
      v1Comments.map((c) => [
        c.id,
        c.created_at,
        c.user_name,
        c.user_email,
        c.account_id,
        c.page,
        c.text,
        c.rating ?? null,
      ]),
    );
  });

  it('24 réponses NPS', () => {
    const rows = readCsv('sources/nps.csv');
    expect(
      feedback.npsResponses.map((n) => [
        n.id,
        n.submittedAt,
        n.accountId,
        n.userEmail,
        n.score,
        n.comment,
      ]),
    ).toEqual(
      rows.map((r) => [
        r.id,
        r.submitted_at,
        r.account_id,
        r.user_email,
        Number(r.score),
        r.comment,
      ]),
    );
  });

  it('11 notes commerciales', () => {
    const notes = readJson<
      {
        id: string;
        date: string;
        author: string;
        author_role: string;
        account_id?: string;
        prospect_id?: string;
        text: string;
      }[]
    >('sources/notes-commerciales.json');
    expect(
      backoffice.notes.map((n) => [
        n.id,
        n.at,
        n.authorName,
        n.authorRole,
        n.accountId,
        n.prospectId,
        n.text,
      ]),
    ).toEqual(
      notes.map((n) => [
        n.id,
        n.date,
        n.author,
        n.author_role,
        n.account_id ?? null,
        n.prospect_id ?? null,
        n.text,
      ]),
    );
  });
});

describe('la vérité terrain de la V1 derrière l’état « avant » de POpilot', () => {
  const groupOfNeed = new Map(truth.avant.groupNeeds.map((g) => [g.needId, g.groupId]));

  it('un groupe par besoin de la V1 (sauf GT-20, qui n’apparaît qu’en direct)', () => {
    expect([...groupOfNeed.keys()].sort()).toEqual(
      v1.needs.map((n) => n.id).filter((id) => id !== 'GT-20'),
    );
    for (const n of v1.needs) {
      const g = groupOfNeed.get(n.id);
      if (!g) continue;
      const group = popilot.groups.find((x) => x.id === g);
      expect(group, g).toBeDefined();
      // the backlog item of the need is the group's ticket (JAL-118 was merged into JAL-164)
      if (n.backlogId) {
        const expected = n.backlogId === 'JAL-118' ? 'JAL-164' : n.backlogId;
        expect(group?.ticketIds, n.id).toContain(expected);
      }
    }
  });

  it('une demande par couple (retour, besoin) de la V1, et pas d’autre', () => {
    const pairs = v1.items
      .filter((i) => !i.live)
      .flatMap((i) => i.needIds.map((n) => `${i.sourceId}|${n}`));
    const additions = truth.avant.additions.flatMap((a) =>
      a.needIds.map((n) => `${a.sourceId}|${n}`),
    );
    const mapped = truth.avant.requests.map((r) => `${r.sourceId}|${r.needId}`);
    expect(mapped.sort()).toEqual([...pairs, ...additions].sort());
    for (const m of truth.avant.requests) {
      const r = popilot.requests.find((x) => x.id === m.requestId);
      expect(r?.groupId, m.requestId).toBe(groupOfNeed.get(m.needId));
      expect(m.sourceId.replace('.eml', '')).toBe(r?.source.id);
    }
  });

  it('le compte et le prospect de chaque demande sont ceux de la vérité terrain', () => {
    const items = new Map(v1.items.map((i) => [i.sourceId, i]));
    const additions = new Map(truth.avant.additions.map((a) => [a.sourceId, a]));
    for (const m of truth.avant.requests) {
      const r = popilot.requests.find((x) => x.id === m.requestId);
      const item = items.get(m.sourceId);
      const expectedAccount = item
        ? item.accountId
        : (additions.get(m.sourceId)?.accountId ?? null);
      expect(r?.accountId, m.requestId).toBe(expectedAccount);
      if (item) expect(r?.prospectId, m.requestId).toBe(item.prospectId);
    }
  });
});

describe('le scénario S3 rejoue les six arrivées en direct de la V1', () => {
  it('mêmes textes', () => {
    const s3 = scenario('S3');
    const eml = readEml('live/emails/mail-036.eml');
    const mailArrival = s3.arrivals[0];
    expect(mailArrival?.kind).toBe('email');
    if (mailArrival?.kind === 'email') expect(mailArrival.attached[0]?.body).toBe(eml.body);
    const tickets = readCsv('live/tickets.csv');
    for (const r of tickets) {
      const a = s3.arrivals.find((x) => x.kind === 'ticket' && x.payload.id === r.id);
      expect(a?.kind === 'ticket' ? a.payload.messages[0]?.body : undefined, r.id).toBe(
        r.description,
      );
    }
    const note = readJson<{ id: string; text: string }[]>('live/notes-commerciales.json')[0];
    const noteArrival = s3.arrivals.find((x) => x.kind === 'note');
    expect(noteArrival?.kind === 'note' ? noteArrival.payload.text : undefined).toBe(note?.text);
  });
});
