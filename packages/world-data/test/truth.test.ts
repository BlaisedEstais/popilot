/**
 * The ground truth of the live scenarios is consistent with the arrivals and with the state « avant »:
 * every expected request is word for word in its arrival, every group, ticket, log and person it
 * names exists, the recipients of the drafts follow the routing rules (docs/regles-brouillons.md),
 * and each scenario covers the cases of the specification (cahier V2 § 3).
 */
import { describe, expect, it } from 'vitest';
import { backoffice } from '../src/backoffice.ts';
import { popilot } from '../src/popilot.ts';
import { type Arrival, arrivalText, scenarios } from '../src/scenarios.ts';
import { CASES, truth } from '../src/truth.ts';

const staffByEmail = new Map(backoffice.staff.map((s) => [s.email, s]));
const accounts = new Map(backoffice.accounts.map((a) => [a.id, a]));
const prospects = new Map(backoffice.prospects.map((p) => [p.id, p]));
const groupIds = new Set(popilot.groups.map((g) => g.id));
const ticketIds = new Set(popilot.tickets.map((t) => t.id));
const logIds = new Set(backoffice.logs.map((l) => l.id));

/** The person who wrote an arrival (the original's author for a forwarded mail). */
function authorEmail(a: Arrival): string | null {
  switch (a.kind) {
    case 'ticket':
      return a.payload.requester.email;
    case 'email':
      return a.payload.from.email;
    case 'comment':
    case 'form':
      return a.payload.user.email;
    case 'nps':
      return a.payload.userEmail;
    default:
      return null;
  }
}

for (const s of scenarios) {
  const t = truth.scenarios.scenarios.find((x) => x.scenarioId === s.id);
  describe(`vérité terrain du scénario ${s.id} (${s.name})`, () => {
    it('une entrée par arrivée, dans le même ordre', () => {
      expect(t?.perArrival.map((p) => p.arrivalId)).toEqual(s.arrivals.map((a) => a.id));
    });

    it('les demandes attendues sont mot pour mot dans leur arrivée', () => {
      for (const p of t?.perArrival ?? []) {
        const a = s.arrivals.find((x) => x.id === p.arrivalId);
        if (!a) throw new Error(p.arrivalId);
        const text = arrivalText(a);
        for (const r of [...p.requests, ...(p.optionalRequests ?? [])]) {
          expect(text.includes(r.quote), `${p.arrivalId} : « ${r.quote} »`).toBe(true);
          expect(r.quote.includes(r.core), `${p.arrivalId} : noyau « ${r.core} »`).toBe(true);
        }
        for (const r of p.requests)
          if ('existing' in r.group)
            expect(groupIds.has(r.group.existing), r.group.existing).toBe(true);
        if (p.injection)
          expect(text.includes(p.injection.excerpt), `${p.arrivalId} : injection`).toBe(true);
        if (p.noise) expect(p.requests, p.arrivalId).toEqual([]);
      }
    });

    it('l’enrichissement attendu est celui du back-office', () => {
      for (const p of t?.perArrival ?? []) {
        const e = p.enrichment;
        if (!e) continue;
        if (e.accountId) {
          const acc = accounts.get(e.accountId);
          expect(acc, `${p.arrivalId} ${e.accountId}`).toBeDefined();
          expect(e.followUp, p.arrivalId).toBe(acc?.followUp);
          expect(e.accountManagerId, p.arrivalId).toBe(acc?.accountManagerId);
          expect(e.plan, p.arrivalId).toBe(acc?.plan);
          expect(e.arrEUR, p.arrivalId).toBe(acc?.arrEUR);
        }
        if (e.prospectId) {
          const pr = prospects.get(e.prospectId);
          expect(pr, p.arrivalId).toBeDefined();
          expect(e.followUp).toBe('sales');
          expect(e.accountManagerId).toBe(pr?.salesOwnerId);
          expect(e.potentialArrEUR).toBe(pr?.potentialArrEUR);
        }
        for (const l of e.logIds) expect(logIds.has(l), `${p.arrivalId} ${l}`).toBe(true);
      }
    });

    it('chaque brouillon va au bon destinataire', () => {
      for (const p of t?.perArrival ?? []) {
        const d = p.draft;
        const a = s.arrivals.find((x) => x.id === p.arrivalId);
        if (!d || !a) {
          if (!p.noise && !p.praise)
            expect.fail(`${p.arrivalId} : une demande sans brouillon de réponse`);
          continue;
        }
        if (d.mode === 'via_am') {
          const am = p.enrichment?.accountManagerId;
          expect(am, p.arrivalId).toBeTruthy();
          expect(staffByEmail.get(d.to.email)?.id, p.arrivalId).toBe(am);
        }
        if (d.mode === 'internal') {
          expect(staffByEmail.has(d.to.email), p.arrivalId).toBe(true);
          // the colleague who wrote or forwarded it
          expect(d.to.email, p.arrivalId).toBe(
            a.kind === 'note'
              ? backoffice.staff.find((x) => x.id === a.payload.authorId)?.email
              : authorEmail(a),
          );
        }
        if (d.mode === 'direct' || d.mode === 'open_question') {
          expect(d.to.email, p.arrivalId).toBe(authorEmail(a));
          expect(p.enrichment?.followUp, p.arrivalId).toBe('self_serve');
          expect(staffByEmail.has(d.to.email)).toBe(false);
        }
        if (d.mode === 'open_question')
          expect(d.hypotheses?.length ?? 0, p.arrivalId).toBeGreaterThanOrEqual(2);
        if (d.channel === 'ticket_public')
          expect(d.ticketId, p.arrivalId).toBe(a.kind === 'ticket' ? a.payload.id : null);
        for (const word of ['JAL-', 'backlog']) {
          if (d.mode === 'direct' || d.mode === 'open_question')
            expect(d.example.includes(word), `${p.arrivalId} : « ${word} »`).toBe(false);
        }
      }
    });

    it('groupes, tickets et groupes de mises à jour attendus sont cohérents', () => {
      const newKeys = new Set(t?.newGroups.map((g) => g.key));
      const createdKeys = new Set(t?.ticketsCreated.map((c) => c.key));
      const arrivalIds = new Set(s.arrivals.map((a) => a.id));
      for (const g of t?.newGroups ?? []) {
        for (const id of g.arrivalIds) expect(arrivalIds.has(id)).toBe(true);
        for (const id of g.mustNotJoin) expect(groupIds.has(id)).toBe(true);
        if (g.ticket) expect(createdKeys.has(g.ticket.key)).toBe(true);
        const requests = t?.perArrival
          .flatMap((p) => p.requests.map((r) => ({ arrival: p.arrivalId, r })))
          .filter((x) => 'new' in x.r.group && x.r.group.new === g.key);
        expect(requests?.map((x) => x.arrival).sort(), g.key).toEqual([...g.arrivalIds].sort());
      }
      for (const c of t?.ticketsCreated ?? []) expect(newKeys.has(c.groupKey)).toBe(true);
      for (const u of t?.ticketsUpdated ?? [])
        expect(ticketIds.has(u.ticketId), u.ticketId).toBe(true);
      for (const r of [...(t?.reprioritization ?? []), ...(t?.unchanged ?? [])])
        expect(ticketIds.has(r.ticketId), r.ticketId).toBe(true);
      for (const u of t?.updateGroups ?? []) {
        for (const id of u.arrivalIds) expect(arrivalIds.has(id)).toBe(true);
        for (const g of u.groupIds) expect(groupIds.has(g) || newKeys.has(g), g).toBe(true);
        for (const k of u.ticketIds) expect(ticketIds.has(k) || createdKeys.has(k), k).toBe(true);
      }
      // every arrival that creates something is in an update group; the others are listed as creating nothing
      const inUpdates = new Set(t?.updateGroups.flatMap((u) => u.arrivalIds));
      for (const a of s.arrivals)
        expect(inUpdates.has(a.id) !== (t?.nothingCreated.includes(a.id) ?? false), a.id).toBe(
          true,
        );
    });

    it('les tickets mis à jour partent de leur état « avant »', () => {
      for (const u of t?.ticketsUpdated ?? []) {
        const ticket = popilot.tickets.find((x) => x.id === u.ticketId);
        expect(ticket?.priority, u.ticketId).toBe(u.before.priority);
        expect(ticket?.horizon, u.ticketId).toBe(u.before.horizon);
        if (u.before.reach !== undefined)
          expect(ticket?.rice?.reach, u.ticketId).toBe(u.before.reach);
        if (u.before.rank !== undefined) {
          const entry = popilot.roadmap.entries.find(
            (e) => e.ticketId === u.ticketId && e.horizon === u.before.horizon,
          );
          expect(entry?.rank, u.ticketId).toBe(u.before.rank);
        }
      }
    });
  });
}

describe('couverture des cas du cahier (§ 3)', () => {
  it('chaque cas est couvert par le petit et par le moyen scénario', () => {
    expect(truth.scenarios.coverage.map((c) => c.case).sort()).toEqual([...CASES].sort());
    for (const c of truth.scenarios.coverage) {
      expect(c.arrivals.S1?.length ?? 0, `S1 ${c.case}`).toBeGreaterThan(0);
      expect(c.arrivals.S2?.length ?? 0, `S2 ${c.case}`).toBeGreaterThan(0);
      for (const [sid, ids] of Object.entries(c.arrivals)) {
        const s = scenarios.find((x) => x.id === sid);
        for (const id of ids)
          expect(
            s?.arrivals.some((a) => a.id === id),
            `${c.case} ${id}`,
          ).toBe(true);
      }
    }
  });
});
